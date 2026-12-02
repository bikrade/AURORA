import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './test-results/browser',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: [
    { command: 'npm run preview -- --port 4311', url: 'http://127.0.0.1:4311', reuseExistingServer: false },
    { command: 'npm run preview:e2e -- --port 4312', url: 'http://127.0.0.1:4312', reuseExistingServer: false },
  ],
  projects: [
    { name: 'production-unconfigured', testMatch: 'landing.spec.ts', use: { baseURL: 'http://127.0.0.1:4311' } },
    { name: 'test-only-authenticated', testMatch: 'connected.spec.ts', use: { baseURL: 'http://127.0.0.1:4312' } },
  ],
})
