import { expect, test } from '@playwright/test'

test('full simulated demo works with every backend request blocked', async ({ page }, testInfo) => {
  const blockedRequests: string[] = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === 'http://127.0.0.1:5173' && !url.pathname.startsWith('/api/')) return route.continue()
    blockedRequests.push(url.href)
    return route.abort()
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Your demo. Your data. Your choice.' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('startup.png'), fullPage: true })
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await expect(page.getByText('All business data, agent activity and outcomes are simulated.')).toBeVisible()
  await page.getByRole('link', { name: 'Open Simulator' }).click()
  await page.getByRole('button', { name: 'Run Simulated Scenario' }).click()
  await expect(page.getByRole('link', { name: 'Review Approval' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByText('Simulated Finance Agent', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('incident-awaiting-approval.png'), fullPage: true })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Launch Simulation' })).toBeVisible()
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await expect(page.getByRole('link', { name: 'Review Approval' })).toBeVisible()
  await page.getByRole('link', { name: 'Review Approval' }).click()
  await page.screenshot({ path: testInfo.outputPath('approval-review.png'), fullPage: true })
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await page.getByRole('link', { name: 'View Incident & Evidence' }).click()
  await page.getByRole('button', { name: 'Execute Purchase' }).click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await page.getByRole('button', { name: 'Simulate Goods Received' }).click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await expect(page.getByRole('heading', { name: 'Recovery summary' })).toBeVisible()
  await expect(page.getByText('SIMULATED: 1100 units received', { exact: false }).first()).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('recovery.png'), fullPage: true })
  expect(blockedRequests).toEqual([])
})

test('connected outage offers explicit failover without requiring a backend', async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, json: { detail: 'Demo backend is unavailable.' } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Connect to Backend' }).click()
  await expect(page.getByText('Connected services are unavailable')).toBeVisible()
  await page.getByRole('button', { name: 'Switch to Simulation' }).click()
  await expect(page.getByRole('heading', { name: 'Your enterprise, in focus.' })).toBeVisible()
  await expect(page.getByText('All business data, agent activity and outcomes are simulated.')).toBeVisible()
  await expect(page.getByText('Connected services are unavailable')).not.toBeVisible()
})

test('injected simulated tool failure is visible and reset is isolated', async ({ page }) => {
  await page.goto('/simulator')
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await page.getByLabel('Inject Simulated Tool Failure').check()
  await expect(page.getByLabel('Inject Simulated Tool Failure')).toBeChecked()
  await page.getByRole('button', { name: 'Run Simulated Scenario' }).click()
  await expect(page.getByText('Injected simulated inventory tool failure.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Execute Purchase' })).not.toBeVisible()
  await page.getByRole('button', { name: 'Change Source', exact: true }).click()
  await page.getByRole('button', { name: 'Reset Saved Simulation' }).click()
  await page.getByRole('button', { name: 'Confirm Reset' }).click()
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await page.goto('/simulator')
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await expect(page.getByLabel('Inject Simulated Tool Failure')).not.toBeChecked()
})

test('a static deployment without an API offers the same explicit failover', async ({ page }) => {
  await page.route('**/api/**', (route) => route.fulfill({ status: 404, json: { detail: 'Not Found' } }))
  await page.goto('/')
  await page.getByRole('button', { name: 'Connect to Backend' }).click()
  await expect(page.getByText('Connected services are unavailable')).toBeVisible()
  await page.getByRole('button', { name: 'Switch to Simulation' }).click()
  await expect(page.getByRole('heading', { name: 'Your enterprise, in focus.' })).toBeVisible()
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`offline pages render without viewport overflow at ${viewport.width}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport)
    for (const route of ['/', '/agents', '/incidents', '/approvals', '/enterprise', '/simulator', '/observability', '/architecture']) {
      await page.goto(route)
      await page.getByRole('button', { name: 'Launch Simulation' }).click()
      await expect(page.locator('main h1')).toBeVisible()
      await page.locator('.loading-state').waitFor({ state: 'hidden' })
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), `Overflow at ${route}`).toBe(false)
      await page.screenshot({ path: testInfo.outputPath(`${route === '/' ? 'overview' : route.slice(1)}-${viewport.width}.png`), fullPage: true })
    }
  })
}
