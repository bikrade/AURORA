import { expect, test, type Page } from '@playwright/test'

async function connectToRehearsal(page: Page) {
  await page.getByRole('link', { name: 'Check Readiness & Connect' }).click()
  await page.getByRole('button', { name: 'Launch local Retail rehearsal' }).click()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('radio', { name: 'AURORA Engineering' }).check()
  await connectToRehearsal(page)
})

test('human-driven policy rehearsal resolves with one purchase and one receipt', async ({ page }) => {
  await expect(page.getByText('This rehearsal is human-led and does not run live agents.', { exact: false })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Business baseline' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Agent autonomy level' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Reset Demo', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Scenario Simulator', exact: true }).click()
  await expect(page.getByRole('button', { name: /^Run Simulation:/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Create Local Incident' }).click()
  await expect(page.getByRole('heading', { name: 'Vietnam supplier disruption' })).toBeVisible()
  await expect(page.getByText('Connected operational workflow.')).toBeVisible()
  const supplier = page.getByRole('row').filter({ hasText: 'Straits Supply Partners' })
  await supplier.getByRole('button', { name: 'Propose', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await page.getByRole('link', { name: 'Review Approval' }).click()
  await page.getByRole('button', { name: 'Approve', exact: true }).first().click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await expect(page.getByText('Decision recorded.', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: 'View Incident & Evidence' }).first().click()
  await page.getByRole('button', { name: 'Execute Purchase' }).click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await expect(page.getByRole('button', { name: 'Simulate Goods Received' })).toBeVisible()
  await page.getByRole('button', { name: 'Simulate Goods Received' }).click()
  await page.getByRole('button', { name: 'Confirm Action' }).click()
  await expect(page.getByRole('heading', { name: 'Recovery summary' })).toBeVisible()
  const detail = await page.request.get(`/api${new URL(page.url()).pathname}`)
  expect((await detail.json()).status).toBe('RESOLVED')
  await page.getByRole('link', { name: 'Microsoft Technology Lens', exact: true }).click()
  await expect(page.getByText('Recorded local evidence', { exact: true })).toBeVisible()
  await expect(page.getByText('The local policy engine recorded a decision', { exact: false })).toBeVisible()
  await expect(page.getByText('No model, hosted agent, Fabric retrieval or cloud trace', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: 'Business View', exact: true }).click()
  await page.getByRole('link', { name: 'Show this outcome in the EBC briefing' }).click()
  await expect(page.getByRole('heading', { name: 'Watch intelligence at work' })).toBeVisible()
  await expect(page.getByText('The rehearsal does not call live agents.', { exact: false })).toBeVisible()
  await page.getByRole('link', { name: 'Return to this incident' }).click()
  await expect(page.getByRole('heading', { name: 'Recovery summary' })).toBeVisible()
})

test('explorer search, pagination, themes and presentation mode', async ({ page }) => {
  await page.getByRole('link', { name: 'Enterprise Data', exact: true }).click()
  await expect(page.getByText('500 records')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page).toHaveURL(/page=2/)
  await page.getByRole('textbox', { name: 'Search enterprise records' }).fill('Smart')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Aurora Smart Air Purifier' })).toBeVisible()
  await expect(page.getByText('1 records')).toBeVisible()
  await expect(page.locator('.app-shell')).toHaveClass(/theme-light/)
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(page.locator('.app-shell')).not.toHaveClass(/theme-light/)
  await page.getByRole('button', { name: 'Enter presentation mode' }).click()
  await expect(page.getByRole('complementary')).not.toBeVisible()
  await page.getByRole('button', { name: 'Exit presentation mode' }).click()
  await expect(page.getByRole('complementary')).toBeVisible()
})

test('server failures are visible and retryable', async ({ page }) => {
  await page.route('**/api/overview', (route) => route.fulfill({ status: 503, json: { detail: 'Database unavailable. Retry after recovery.' } }))
  await page.goto('/')
  await connectToRehearsal(page)
  await expect(page.getByRole('heading', { name: 'Unable to load enterprise data' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()
})

test('readiness displays actual local checks separately from unconfigured cloud services', async ({ page }, testInfo) => {
  await page.getByRole('link', { name: 'Connected Readiness', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Supplier Disruption' })).toBeVisible()
  await page.getByText('View technical details', { exact: true }).click()
  await expect(page.getByText('Foundry model', { exact: true }).locator('../..')).toContainText('Not configured')
  await expect(page.getByText('Operational data', { exact: true }).locator('../..')).toContainText('Ready')
  await expect(page.getByRole('button', { name: 'Switch to Simulation' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('connected-readiness.png'), fullPage: true })
  await page.goto('/enterprise?page=2')
  await connectToRehearsal(page)
  await expect(page).toHaveURL(/\/enterprise\?page=2$/)
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`major pages render without viewport overflow at ${viewport.width}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport)
    for (const route of ['/', '/agents', '/incidents', '/approvals', '/enterprise', '/simulator', '/observability', '/architecture']) {
      await page.goto(route === '/architecture' ? '/' : route)
      await connectToRehearsal(page)
      if (route === '/architecture') {
        if (viewport.width === 390) await page.getByRole('button', { name: 'Open navigation' }).click()
        await page.getByRole('link', { name: 'Architecture Gallery', exact: true }).click()
      }
      await expect(page.locator('main h1')).toBeVisible()
      await page.locator('.loading-state').waitFor({ state: 'hidden' })
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
      expect(overflow, `Horizontal overflow at ${route}`).toBe(false)
      await page.screenshot({ path: testInfo.outputPath(`${route === '/' ? 'overview' : route.slice(1)}-${viewport.width}.png`), fullPage: true })
    }
  })
}
