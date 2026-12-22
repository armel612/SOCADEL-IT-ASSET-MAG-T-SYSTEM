import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, Matches } from 'class-validator';
import type { Request } from 'express';
import { Roles } from '../auth/access.guard';
import { hashPassword, normalizeUsername, temporaryPassword } from '../auth/password';
import type { Account, Role } from '../generated/prisma/client';
import { PrismaService } from '../prisma.service';

const ROLES: Role[] = ['ADMIN', 'TECHNICIAN'];

class CreateAccountDto {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeUsername(value) : value))
  @Matches(/^[a-z0-9._-]{3,50}$/, {
    message: 'Identifiant : 3 à 50 caractères (lettres sans accent, chiffres, point, tiret).',
  })
  username: string;

  @IsIn(ROLES, { message: 'Rôle inconnu.' })
  role: Role;
}

class UpdateAccountDto {
  @IsOptional()
  @IsIn(ROLES, { message: 'Rôle inconnu.' })
  role?: Role;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

const view = (a: Account) => ({
  id: a.id,
  username: a.username,
  role: a.role,
  active: a.active,
  mustChangePassword: a.mustChangePassword,
});

// Les comptes ne sont jamais supprimés (l'historique les cite) : on les désactive.
@Roles('ADMIN')
@Controller('accounts')
class AccountsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list() {
    const accounts = await this.prisma.account.findMany({ orderBy: { username: 'asc' } });
    return accounts.map(view);
  }

  @Post()
  async create(@Body() body: CreateAccountDto) {
    if (await this.prisma.account.findUnique({ where: { username: body.username } })) {
      throw new ConflictException('Cet identifiant existe déjà.');
    }
    const password = temporaryPassword();
    const account = await this.prisma.account.create({
      data: { ...body, passwordHash: await hashPassword(password) },
    });
    // Affiché une seule fois à l'administrateur.
    return { account: view(account), temporaryPassword: password };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateAccountDto,
    @Req() request: Request,
  ) {
    await this.otherAccount(id, request);
    const account = await this.prisma.account.update({
      where: { id },
      data: { role: body.role, active: body.active },
    });
    return view(account);
  }

  @Post(':id/reset-password')
  @HttpCode(200)
  async resetPassword(@Param('id', ParseIntPipe) id: number, @Req() request: Request) {
    await this.otherAccount(id, request);
    const password = temporaryPassword();
    const account = await this.prisma.account.update({
      where: { id },
      data: {
        passwordHash: await hashPassword(password),
        mustChangePassword: true,
        credentialsVersion: { increment: 1 },
      },
    });
    return { account: view(account), temporaryPassword: password };
  }

  /** Un administrateur ne modifie pas son propre compte : il reste donc toujours un admin. */
  private async otherAccount(id: number, request: Request) {
    if (id === request.account!.id) {
      throw new BadRequestException('Vous ne pouvez pas modifier votre propre compte ici.');
    }
    if (!(await this.prisma.account.findUnique({ where: { id } }))) {
      throw new NotFoundException('Compte introuvable.');
    }
  }
}

@Module({ controllers: [AccountsController] })
export class AccountsModule {}
