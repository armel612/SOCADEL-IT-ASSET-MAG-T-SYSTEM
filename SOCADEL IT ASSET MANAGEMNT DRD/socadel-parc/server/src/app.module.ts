import { Controller, Get, Module } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module';
import { Public } from './auth/access.guard';
import { AuthModule } from './auth/auth.module';
import { PeopleModule } from './people/people.module';
import { PrismaModule, PrismaService } from './prisma.service';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }
}

@Module({
  imports: [PrismaModule, AuthModule, AccountsModule, PeopleModule],
  controllers: [HealthController],
})
export class AppModule {}
