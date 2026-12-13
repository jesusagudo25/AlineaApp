import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'operations.spec.ts', workers: 1, timeout: 120000,
  reporter: [['list'], ['json', { outputFile: '../docs/evidence/phase032b/integrated-results.json' }]],
  use: { baseURL: 'http://127.0.0.1:5178', screenshot: 'off', trace: 'off' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 }, defaultBrowserType: 'chromium' } },
  ],
});
