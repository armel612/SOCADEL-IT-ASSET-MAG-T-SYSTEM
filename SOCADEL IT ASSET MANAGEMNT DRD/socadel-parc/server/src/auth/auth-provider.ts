import { Injectable, OnModuleInit } from '@nestjs/common';
import type { Account } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';
import { hashPassword, normalizeUsername, temporaryPassword, verifyPassword } from './password';

/**
 * Point unique de vérification d'identité.
 * Pour brancher l'Active Directory plus tard : écrire une autre classe
 * et la déclarer à la place de LocalAuthProvider dans auth.module.ts.
 */
export abstract class AuthProvider {
  abstract verify(username: string, password: string): Promise<Account | null>;
}

@Injectable()
export class LocalAuthProvider extends AuthProvider implements OnModuleInit {
  private dummyHash: string;

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async onModuleInit() {
    this.dummyHash = await hashPassword(temporaryPassword());
  }

  async verify(username: string, password: string) {
    const account = await this.prisma.account.findUnique({
      where: { username: normalizeUsername(username) },
    });
    // On vérifie toujours un hachage : la durée ne révèle pas si le compte existe.
    const ok = await verifyPassword(account?.passwordHash ?? this.dummyHash, password);
    return ok && account?.active ? account : null;
  }
}
