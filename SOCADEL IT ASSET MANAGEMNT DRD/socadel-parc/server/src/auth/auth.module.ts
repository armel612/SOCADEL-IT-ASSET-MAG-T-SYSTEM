import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './access.guard';
import { AuthProvider, LocalAuthProvider } from './auth-provider';
import { AuthController } from './auth.controller';
import { LoginThrottle } from './login-throttle';
import { SessionProvider } from './session';

@Module({
  controllers: [AuthController],
  providers: [
    LoginThrottle,
    SessionProvider,
    { provide: AuthProvider, useClass: LocalAuthProvider },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class AuthModule {}
