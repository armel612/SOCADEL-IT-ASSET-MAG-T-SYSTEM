// Variables d'environnement des tests. La base de test est effacée à chaque lancement.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://parc:parc@localhost:5432/parc_test';
process.env.SESSION_SECRET = 'secret-reserve-aux-tests-0123456789abcdef';
process.env.COOKIE_SECURE = 'false';
