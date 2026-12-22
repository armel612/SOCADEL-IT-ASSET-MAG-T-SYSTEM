// TOUS les droits d'accès sont contrôlés ici. Fichier à faire relire.
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import type { Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';

const IS_PUBLIC = 'isPublic';
const ROLES = 'roles';
const BEFORE_PASSWORD_CHANGE = 'beforePasswordChange';

/** Route accessible sans connexion. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Route réservée à certains rôles. Sans ce décorateur : tout compte connecté. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** Route permise tant que le mot de passe provisoire n'a pas été changé. */
export const BeforePasswordChange = () => SetMetadata(BEFORE_PASSWORD_CHANGE, true);

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function sameToken(sent: string, expected: string) {
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<Request>();
    const flag = <T>(key: string) =>
      this.reflector.getAllAndOverride<T>(key, [context.getHandler(), context.getClass()]);

    // 1. CSRF : toute requête qui modifie doit présenter le jeton de la session.
    if (!SAFE_METHODS.has(request.method)) {
      const sent = request.get('x-csrf-token');
      const expected = request.session.csrfToken;
      if (!sent || !expected || !sameToken(sent, expected)) {
        throw new ForbiddenException({
          code: 'CSRF',
          message: 'Session expirée. Rechargez la page puis réessayez.',
        });
      }
    }

    if (flag<boolean>(IS_PUBLIC)) return true;

    // 2. Session valide, compte toujours actif et mot de passe inchangé depuis la connexion.
    const { accountId, credentialsVersion } = request.session;
    const account = accountId
      ? await this.prisma.account.findUnique({ where: { id: accountId } })
      : null;
    if (!account?.active || account.credentialsVersion !== credentialsVersion) {
      throw new UnauthorizedException('Connectez-vous pour continuer.');
    }
    request.account = account;

    // 3. Mot de passe provisoire : rien d'autre avant de l'avoir changé.
    if (account.mustChangePassword && !flag<boolean>(BEFORE_PASSWORD_CHANGE)) {
      throw new ForbiddenException({
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'Changez votre mot de passe pour continuer.',
      });
    }

    // 4. Rôle.
    const roles = flag<Role[] | undefined>(ROLES);
    if (roles && !roles.includes(account.role)) {
      throw new ForbiddenException('Action réservée à un administrateur.');
    }
    return true;
  }
}
