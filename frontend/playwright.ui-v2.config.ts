import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'ui-v2.spec.ts', workers: 1, timeout: 90000,
  reporter: [['list'], ['json', { outputFile: '../docs/evidence/ui-v2/playwright-results.json' }]],
  use: { baseURL: 'http://127.0.0.1:5174', viewport: { width: 390, height: 844 }, locale: 'es-PA', isMobile: true, hasTouch: true, deviceScaleFactor: 1, trace: 'off', screenshot: 'off', video: 'off' },
});
