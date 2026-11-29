import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { pwaBuild } from './pwa-build.ts';

export default defineConfig({
  plugins: [react(), pwaBuild()],
  server: {
    proxy: {
      '/api/auth/passkeys': { target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:5080', changeOrigin: false },
      '/health': process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:5080',
      '/api': process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:5080',
    },
  },
  test: { environment: 'jsdom', setupFiles: './src/test-setup.ts', include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
