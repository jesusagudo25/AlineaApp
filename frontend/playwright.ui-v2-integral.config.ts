import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'ui-v2-integral.spec.ts', workers: 2, timeout: 180000,
  reporter: [['list'], ['json', { outputFile: '../docs/evidence/ui-v2-integral/playwright-results.json' }]],
  use: { baseURL: 'http://127.0.0.1:5176', locale: 'es-PA', trace: 'off', screenshot: 'off', video: 'off' },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  ],
});
