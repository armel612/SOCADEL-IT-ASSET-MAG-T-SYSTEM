export interface AppConfig {
  databaseUrl: string;
  sessionSecret: string;
  port: number;
  /** Cookie réservé à HTTPS. À ne désactiver qu'en développement local. */
  cookieSecure: boolean;
  /** Vrai derrière Caddy, pour lire l'adresse réelle du client. */
  trustProxy: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL est obligatoire.');

  const sessionSecret = env.SESSION_SECRET ?? '';
  if (sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET est obligatoire (32 caractères au minimum).');
  }

  return {
    databaseUrl,
    sessionSecret,
    port: Number(env.PORT ?? 3000),
    cookieSecure: env.COOKIE_SECURE !== 'false',
    trustProxy: env.TRUST_PROXY === 'true',
  };
}
