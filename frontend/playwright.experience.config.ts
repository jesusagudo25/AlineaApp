import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'experience.spec.ts', workers: 2, timeout: 120000,
  reporter: [['list'], ['json', { outputFile: '../docs/evidence/phase02e/e2e-results.json' }]],
  use: { baseURL: 'http://127.0.0.1:5174', locale: 'es-PA', screenshot: 'off', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, defaultBrowserType: 'chromium' } },
  ],
});
