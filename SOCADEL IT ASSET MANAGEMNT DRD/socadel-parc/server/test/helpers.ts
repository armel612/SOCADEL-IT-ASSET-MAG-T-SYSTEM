import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { hashPassword } from '../src/auth/password';
import { createApp } from '../src/create-app';
import type { Role } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma.service';

export const PASSWORD = 'Mot-de-passe-test-1';

export async function startApp() {
  const app = await createApp({ logger: false });
  await app.init();
  return { app, prisma: app.get(PrismaService) };
}

export async function createAccount(
  prisma: PrismaService,
  username: string,
  role: Role = 'TECHNICIAN',
  mustChangePassword = false,
) {
  return prisma.account.create({
    data: { username, role, mustChangePassword, passwordHash: await hashPassword(PASSWORD) },
  });
}

/** Un « navigateur » : garde les cookies et envoie le jeton CSRF. */
export async function browser(app: INestApplication) {
  const agent = request.agent(app.getHttpServer());
  let token: string = (await agent.get('/api/auth/csrf')).body.csrfToken;

  return {
    agent,
    get: (url: string) => agent.get(url),
    post: (url: string) => agent.post(url).set('x-csrf-token', token),
    patch: (url: string) => agent.patch(url).set('x-csrf-token', token),
    async login(username: string, password = PASSWORD) {
      const response = await agent
        .post('/api/auth/login')
        .set('x-csrf-token', token)
        .send({ username, password });
      if (response.body.csrfToken) token = response.body.csrfToken;
      return response;
    },
    async changePassword(currentPassword: string, newPassword: string) {
      const response = await agent
        .post('/api/auth/password')
        .set('x-csrf-token', token)
        .send({ currentPassword, newPassword });
      if (response.body.csrfToken) token = response.body.csrfToken;
      return response;
    },
  };
}
