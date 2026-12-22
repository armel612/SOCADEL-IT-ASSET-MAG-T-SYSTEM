import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma.service';
import { browser, createAccount, PASSWORD, startApp } from './helpers';

describe('Connexion et droits d’accès', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
    await createAccount(prisma, 'admin.test', 'ADMIN');
    await createAccount(prisma, 'tech.test');
  });
  afterAll(() => app.close());

  it('refuse une requête sans jeton CSRF', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'tech.test', password: PASSWORD });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe('CSRF');
  });

  it('donne le même message pour un mauvais mot de passe et un compte inconnu', async () => {
    const client = await browser(app);
    const wrong = await client.login('tech.test', 'faux');
    const unknown = await client.login('personne', 'faux');
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('ouvre une session avec un cookie protégé, puis la ferme', async () => {
    const client = await browser(app);
    const login = await client.login('TECH.test ');
    expect(login.status).toBe(200);
    const cookie = String(login.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');

    expect((await client.get('/api/auth/me')).body.username).toBe('tech.test');
    expect((await client.post('/api/auth/logout')).status).toBe(204);
    expect((await client.get('/api/auth/me')).status).toBe(401);
  });

  it('exige une connexion', async () => {
    const response = await request(app.getHttpServer()).get('/api/people');
    expect(response.status).toBe(401);
  });

  it('impose de changer le mot de passe provisoire et ferme les autres sessions', async () => {
    await createAccount(prisma, 'nouveau', 'TECHNICIAN', true);
    const phone = await browser(app);
    const computer = await browser(app);
    await phone.login('nouveau');
    await computer.login('nouveau');

    const blocked = await phone.get('/api/people');
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

    expect((await phone.changePassword(PASSWORD, 'court')).status).toBe(400);
    expect((await phone.changePassword('faux', 'Une-phrase-assez-longue')).status).toBe(400);
    expect((await phone.changePassword(PASSWORD, 'Une-phrase-assez-longue')).status).toBe(200);

    expect((await phone.get('/api/people')).status).toBe(200);
    expect((await computer.get('/api/auth/me')).status).toBe(401);
    expect((await (await browser(app)).login('nouveau')).status).toBe(401);
  });

  it('bloque après cinq échecs, même avec le bon mot de passe', async () => {
    await createAccount(prisma, 'cible');
    const client = await browser(app);
    for (let i = 0; i < 5; i++) expect((await client.login('cible', 'faux')).status).toBe(401);
    expect((await client.login('cible')).status).toBe(429);
  });

  it('réserve les comptes à l’administrateur', async () => {
    const tech = await browser(app);
    await tech.login('tech.test');
    expect((await tech.get('/api/accounts')).status).toBe(403);
    expect((await tech.post('/api/accounts').send({ username: 'intrus', role: 'ADMIN' })).status)
      .toBe(403);
    expect((await tech.post('/api/people/import')).status).toBe(403);
  });

  it('crée un compte, le réinitialise et le désactive', async () => {
    const admin = await browser(app);
    await admin.login('admin.test');

    const created = await admin
      .post('/api/accounts')
      .send({ username: ' Marie.N ', role: 'TECHNICIAN' });
    expect(created.status).toBe(201);
    expect(created.body.account.username).toBe('marie.n');
    expect(created.body.account.passwordHash).toBeUndefined();
    const id = created.body.account.id;

    const marie = await browser(app);
    expect((await marie.login('marie.n', created.body.temporaryPassword)).status).toBe(200);

    const reset = await admin.post(`/api/accounts/${id}/reset-password`);
    expect(reset.status).toBe(200);
    expect((await marie.get('/api/auth/me')).status).toBe(401);
    expect((await marie.login('marie.n', reset.body.temporaryPassword)).status).toBe(200);

    expect((await admin.patch(`/api/accounts/${id}`).send({ active: false })).status).toBe(200);
    expect((await marie.get('/api/auth/me')).status).toBe(401);
    expect((await marie.login('marie.n', reset.body.temporaryPassword)).status).toBe(401);
  });

  it('empêche un administrateur de se désactiver lui-même', async () => {
    const admin = await browser(app);
    const me = (await admin.login('admin.test')).body.user;
    const response = await admin.patch(`/api/accounts/${me.id}`).send({ active: false });
    expect(response.status).toBe(400);
  });
});
