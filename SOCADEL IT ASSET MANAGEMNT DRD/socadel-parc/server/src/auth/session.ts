import { Injectable, OnModuleDestroy } from '@nestjs/common';
import connectPgSimple from 'connect-pg-simple';
import { RequestHandler } from 'express';
import session from 'express-session';
import { Pool } from 'pg';
import { loadConfig } from '../config';
import type { Account } from '../generated/prisma/client';

declare module 'express-session' {
  interface SessionData {
    accountId?: number;
    credentialsVersion?: number;
    csrfToken?: string;
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Compte connecté, renseigné par AccessGuard. */
      account?: Account;
    }
  }
}

export const SESSION_COOKIE = 'parc.sid';
const EIGHT_HOURS = 8 * 60 * 60 * 1000;

/** Sessions gardées dans PostgreSQL : elles survivent à un redémarrage du serveur. */
@Injectable()
export class SessionProvider implements OnModuleDestroy {
  readonly middleware: RequestHandler;
  private readonly pool: Pool;
  private readonly store: connectPgSimple.PGStore;

  constructor() {
    const config = loadConfig();
    this.pool = new Pool({ connectionString: config.databaseUrl });
    const PgStore = connectPgSimple(session);
    this.store = new PgStore({ pool: this.pool, tableName: 'session' });
    this.middleware = session({
      name: SESSION_COOKIE,
      secret: config.sessionSecret,
      store: this.store,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        sameSite: 'strict',
        secure: config.cookieSecure,
        maxAge: EIGHT_HOURS,
      },
    });
  }

  async onModuleDestroy() {
    await this.store.close();
    await this.pool.end();
  }
}
