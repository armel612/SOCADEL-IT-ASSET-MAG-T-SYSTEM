import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // En développement, /api est relayé vers le serveur NestJS.
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
