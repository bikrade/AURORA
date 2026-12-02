import { defineConfig, devices } from '@playwright/test'
import { readCloudActivation } from './tests/cloud/receipt'

const { origin } = readCloudActivation()

export default defineConfig({
  testDir: './tests/cloud',
  outputDir: './test-results/cloud',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: origin, trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop-light', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-dark', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } } },
  ],
})
