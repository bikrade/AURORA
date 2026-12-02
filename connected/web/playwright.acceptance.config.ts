import { defineConfig, devices } from '@playwright/test'
import { readCloudActivation } from './tests/cloud/receipt'

if (process.env.AURORA_MANUAL_RETAIL_ACCEPTANCE !== '1' || process.env.CI || process.env.GITHUB_ACTIONS) {
  throw new Error('Retail acceptance requires an explicitly enabled, human-operated browser, never CI.')
}

const { origin } = readCloudActivation()

export default defineConfig({
  testDir: './tests/acceptance',
  outputDir: './test-results/acceptance',
  timeout: 3_600_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: origin,
    headless: false,
    screenshot: 'off',
    trace: 'off',
    video: 'off',
  },
})
