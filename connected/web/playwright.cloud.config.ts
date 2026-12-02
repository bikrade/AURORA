import { readFileSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'

const receipt = process.env.AURORA_CLOUD_ACTIVATION_FILE
if (!receipt) throw new Error('A real Connected activation receipt is required.')
const { origin } = JSON.parse(readFileSync(receipt, 'utf8')) as { origin?: unknown }
if (typeof origin !== 'string' || !/^https:\/\/ca-aurora-connected-web\.[a-z0-9-]+\.swedencentral\.azurecontainerapps\.io$/.test(origin)) {
  throw new Error('Cloud smoke tests only accept the isolated Sweden Central Connected origin.')
}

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
