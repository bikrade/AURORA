import { defineConfig, devices } from '@playwright/test'

const port = 4174
const staticHost = process.env.AURORA_STATIC_TEST_URL

function staticOrigin(value: string) {
  const url = new URL(value)
  const loopback = url.protocol === 'http:' && url.hostname === '127.0.0.1'
  if ((!loopback && url.protocol !== 'https:') || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('AURORA_STATIC_TEST_URL must be an HTTPS origin or an HTTP origin on 127.0.0.1.')
  }
  return url.origin
}

const baseURL = staticHost === undefined ? `http://127.0.0.1:${port}` : staticOrigin(staticHost)

export default defineConfig({
  testDir: './tests-offline',
  outputDir: './test-results/offline',
  snapshotPathTemplate: '{testDir}/visual-baselines/{arg}{ext}',
  fullyParallel: false,
  workers: 1,
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: staticHost === undefined
    ? { command: `npm run preview -- --host 127.0.0.1 --port ${port} --strictPort`, url: baseURL, reuseExistingServer: false }
    : undefined,
  projects: [{ name: 'browser-only', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
})
