import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import type { Account } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { BeforePasswordChange, Public } from './access.guard';
import { AuthProvider } from './auth-provider';
import { LoginThrottle } from './login-throttle';
import { hashPassword, normalizeUsername, PASSWORD_MIN_LENGTH } from './password';
import { SESSION_COOKIE } from './session';

class LoginDto {
  @IsString()
  @MinLength(1, { message: 'Saisissez votre identifiant.' })
  @MaxLength(100)
  username: string;

  @IsString()
  @MinLength(1, { message: 'Saisissez votre mot de passe.' })
  @MaxLength(200)
  password: string;
}

class ChangePasswordDto {
  @IsString()
  @MaxLength(200)
  currentPassword: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `Le nouveau mot de passe doit avoir au moins ${PASSWORD_MIN_LENGTH} caractères.`,
  })
  @MaxLength(200)
  newPassword: string;
}

const publicAccount = (a: Account) => ({
  id: a.id,
  username: a.username,
  role: a.role,
  mustChangePassword: a.mustChangePassword,
});

const newToken = () => randomBytes(32).toString('hex');

/** Nouvel identifiant de session à chaque connexion (contre la fixation de session). */
async function openSession(request: Request, account: Account) {
  await new Promise<void>((resolve, reject) =>
    request.session.regenerate((error) => (error ? reject(error) : resolve())),
  );
  request.session.accountId = account.id;
  request.session.credentialsVersion = account.credentialsVersion;
  request.session.csrfToken = newToken();
  return { user: publicAccount(account), csrfToken: request.session.csrfToken };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly provider: AuthProvider,
    private readonly throttle: LoginThrottle,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Get('csrf')
  csrf(@Req() request: Request) {
    request.session.csrfToken ??= newToken();
    return { csrfToken: request.session.csrfToken };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto, @Req() request: Request) {
    const ip = request.ip ?? '';
    const username = normalizeUsername(body.username);
    this.throttle.consume(ip, username);

    const account = await this.provider.verify(username, body.password);
    if (!account) throw new UnauthorizedException('Identifiant ou mot de passe incorrect.');

    this.throttle.succeeded(ip, username);
    return openSession(request, account);
  }

  @BeforePasswordChange()
  @Get('me')
  me(@Req() request: Request) {
    return publicAccount(request.account!);
  }

  @BeforePasswordChange()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await new Promise<void>((resolve, reject) =>
      request.session.destroy((error) => (error ? reject(error) : resolve())),
    );
    response.clearCookie(SESSION_COOKIE);
  }

  @BeforePasswordChange()
  @Post('password')
  @HttpCode(200)
  async changePassword(@Body() body: ChangePasswordDto, @Req() request: Request) {
    const current = request.account!;
    const ip = request.ip ?? '';
    this.throttle.consume(ip, current.username);

    if (!(await this.provider.verify(current.username, body.currentPassword))) {
      throw new BadRequestException('Mot de passe actuel incorrect.');
    }
    this.throttle.succeeded(ip, current.username);

    if (body.newPassword === body.currentPassword) {
      throw new BadRequestException('Choisissez un mot de passe différent de l’actuel.');
    }
    if (body.newPassword.toLowerCase().includes(current.username)) {
      throw new BadRequestException('Le mot de passe ne doit pas contenir votre identifiant.');
    }

    const account = await this.prisma.account.update({
      where: { id: current.id },
      data: {
        passwordHash: await hashPassword(body.newPassword),
        mustChangePassword: false,
        credentialsVersion: { increment: 1 },
      },
    });
    return openSession(request, account);
  }
}
