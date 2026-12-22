const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Client } = require('pg');

module.exports = async () => {
  require('./env');
  const url = process.env.DATABASE_URL;
  // Garde-fou : ne jamais effacer une base réelle.
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('Les tests exigent une base dont le nom finit par « _test ».');
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  const folder = join(__dirname, '..', 'prisma', 'migrations');
  for (const name of readdirSync(folder).sort()) {
    if (name.endsWith('.toml')) continue;
    await client.query(readFileSync(join(folder, name, 'migration.sql'), 'utf8'));
  }
  await client.end();
};
