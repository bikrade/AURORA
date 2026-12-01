import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests-offline',
  outputDir: './test-results/offline',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview -- --host 127.0.0.1 --port 5173 --strictPort', url: 'http://127.0.0.1:5173', reuseExistingServer: false },
  projects: [{ name: 'browser-only', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
})
