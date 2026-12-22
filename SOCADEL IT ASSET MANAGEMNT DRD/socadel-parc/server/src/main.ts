import { loadConfig } from './config';
import { createApp } from './create-app';

async function main() {
  const app = await createApp();
  await app.listen(loadConfig().port, '0.0.0.0');
}

void main();
