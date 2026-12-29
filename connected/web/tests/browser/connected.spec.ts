import { expect, test } from '@playwright/test'
import { digest, oldRelease, order, rollbackRelease } from '../fixtures/records'
import { mockConnected, noHorizontalOverflow, signIn } from './helpers'

test('test-only sign-in preserves acceptance-required evidence and never invents model executions', async ({ page }) => {
  await mockConnected(page)
  await signIn(page)
  await expect(page.locator('.test-only-banner')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Connected runtime evidence' })).toContainText('Acceptance required')
  await expect(page.getByRole('region', { name: 'Connected runtime evidence' })).toContainText('Not configured')
  await expect(page.locator('.runtime-facts')).toContainText('synthetic')
  await expect(page.getByRole('button', { name: /Connected · v2.1.0/ })).toBeVisible()
  await page.getByRole('link', { name: 'Recorded executions', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No model executions recorded' })).toBeVisible()
  await expect(page.getByText('No synthetic trace has been substituted.', { exact: false })).toBeVisible()
})

for (const [theme, viewport] of [
  ['light', { width: 1440, height: 900 }],
  ['dark', { width: 390, height: 844 }],
] as const) {
  test(`rollback uses the latest activation time and deployment run, not the original artifact run (${theme})`, async ({ page }) => {
    await mockConnected(page)
    await page.setViewportSize(viewport)
    await signIn(page)
    if (theme === 'dark') await page.getByRole('button', { name: 'Switch to dark theme' }).click()
    const badge = page.getByRole('button', { name: /Connected · v2.1.0/ })
    await badge.focus()
    await page.keyboard.press('Enter')
    const dialog = page.getByRole('dialog')
    const current = dialog.getByRole('region', { name: 'Current deployment' })
    await expect(dialog.locator('.release-entry[data-current="true"]')).toHaveCount(1)
    await expect(dialog.locator('.release-entry[data-current="true"]')).toContainText(`Run ${rollbackRelease.id}`)
    await expect(dialog.locator('.release-entry').filter({ hasText: 'v2.2.0' })).not.toHaveAttribute('data-current', 'true')
    await expect(current).toContainText('Test-only artifact')
    await expect(current).toContainText(oldRelease.build_id)
    await expect(current).toContainText('3 Dec 2026, 08:30 UTC')
    await expect(current).toContainText('3 Dec 2026, 08:35 UTC')
    await expect(current).not.toContainText('1 Dec 2026, 10:00 UTC')
    await expect(current.locator(`time[datetime="${rollbackRelease.deployed_at}"]`)).toHaveCount(1)
    const activation = current.getByRole('link', { name: `Verified deployment ${rollbackRelease.id}` })
    await expect(activation).toHaveAttribute('href', `https://github.com/bikrade/AURORA/actions/runs/${rollbackRelease.run_id}`)
    await expect(current.locator(`a[href="https://github.com/bikrade/AURORA/actions/runs/${oldRelease.run_id}"]`)).toHaveCount(0)
    await activation.focus()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `test-results/screenshots/rollback-current-${theme}-${viewport.width}x${viewport.height}.png` })
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await expect(badge).toBeFocused()
  })
}

test('L3 event, exact binding approval and separate receipt use only the permitted commands', async ({ page }) => {
  const state = await mockConnected(page, true)
  await signIn(page)
  await page.getByRole('button', { name: 'Submit supplier disruption' }).click()
  await expect(page).toHaveURL(/\/incidents\//)
  expect(state.posts[0].body.autonomy_level).toBe('L3')
  expect(state.posts[0].body.event_id).toMatch(/^[a-f0-9-]{36}$/)
  await page.getByRole('link', { name: 'Approval centre', exact: true }).click()
  await page.getByRole('button', { name: 'Approve', exact: true }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText('Malaysia Alternate Supply')
  await expect(dialog).toContainText('$42,000.00')
  await expect(dialog).toContainText('1,200')
  await expect(dialog).toContainText(digest)
  let releaseDecision: () => void = () => {}
  state.decisionGate = new Promise<void>((resolve) => { releaseDecision = resolve })
  const confirm = dialog.getByRole('button', { name: 'Confirm approval' })
  await confirm.click()
  await expect(dialog.getByRole('button', { name: 'Awaiting server response…' })).toBeDisabled()
  await expect.poll(() => state.posts.filter((entry) => entry.path.includes('/decision')).length).toBe(1)
  releaseDecision()
  await expect(dialog).not.toBeVisible()
  expect(state.posts[1].body).toEqual({ decision: 'APPROVED', digest })
  await page.getByRole('link', { name: 'View incident and evidence' }).click()
  await page.getByRole('button', { name: 'Confirm goods received' }).click()
  await expect(dialog).toContainText(order.id)
  await expect(dialog).toContainText('$42,000.00')
  await dialog.getByRole('button', { name: 'Confirm receipt', exact: true }).click()
  await expect(dialog).not.toBeVisible()
  await expect(page.locator('.order-record')).toContainText('Received')
  await expect(page.locator('#main-content')).toBeFocused()
  expect(state.posts.map((entry) => entry.path)).toEqual([
    '/api/connected/scenarios/retail/supplier-disruption',
    `/api/approvals/${state.approval.id}/decision`,
    `/api/incidents/${state.current.id}/goods-received`,
  ])
  expect(state.posts[2].body).toEqual({})
  await noHorizontalOverflow(page)
  await page.screenshot({ path: 'test-results/screenshots/incident-light-1440x900.png', fullPage: true })
})

test('another industry starts through its own route and shows recorded Azure evidence', async ({ page }) => {
  const state = await mockConnected(page, true)
  await signIn(page)
  await page.getByRole('radio', { name: /^Banking/ }).check({ force: true })
  await expect(page.getByRole('heading', { name: 'Banking command centre' })).toBeVisible()
  await page.getByRole('checkbox', { name: /Inject a tool failure/ }).check()
  await page.getByRole('button', { name: 'Submit payment cutoff at risk' }).click()
  await expect(page).toHaveURL(/\/incidents\//)
  expect(state.posts[0].path).toBe('/api/connected/scenarios/banking/supplier-disruption')
  expect(state.posts[0].body).toMatchObject({ inject_failure: true, reset_baseline: true })
  const azure = page.getByRole('region', { name: 'Azure service evidence' })
  await expect(azure).toContainText('1 published · 1 consumed')
  await expect(azure).toContainText('Response ID resp-test-1')
  await noHorizontalOverflow(page)
})

test('rejection is confirmed against the original digest and does not place an order', async ({ page }) => {
  const state = await mockConnected(page)
  await signIn(page)
  await page.getByRole('link', { name: 'Approval centre', exact: true }).click()
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toContainText(digest)
  await expect(dialog).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Reject', exact: true })).toBeFocused()
  expect(state.posts).toHaveLength(0)
  await page.getByRole('button', { name: 'Reject', exact: true }).click()
  await dialog.getByRole('button', { name: 'Confirm rejection' }).click()
  await expect(dialog).not.toBeVisible()
  expect(state.posts).toHaveLength(1)
  expect(state.posts[0].body).toEqual({ decision: 'REJECTED', digest })
  expect(state.order).toBeNull()
})

for (const level of ['L1', 'L2', 'L4'] as const) {
  test(`${level} is sent explicitly; the UI follows the server without an optimistic purchase`, async ({ page }) => {
    const state = await mockConnected(page, true)
    await signIn(page)
    await page.getByRole('radio', { name: new RegExp(`${level} ·`) }).check()
    await page.getByRole('button', { name: 'Submit supplier disruption' }).click()
    await expect(page).toHaveURL(/\/incidents\//)
    expect(state.posts).toHaveLength(1)
    expect(state.posts[0].body.autonomy_level).toBe(level)
    await expect(page.getByText('No purchase order is recorded.', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Confirm goods received' })).toHaveCount(0)
    expect(state.order).toBeNull()
  })
}

test('lost mutation response retains the event across reload, blocks replay and reconciles by GET only', async ({ page }) => {
  const state = await mockConnected(page, true)
  state.loseStartResponse = true
  await signIn(page)
  await page.getByRole('button', { name: 'Submit supplier disruption' }).click()
  await expect(page.getByRole('heading', { name: 'Command outcome uncertain — reconcile before continuing' })).toBeVisible()
  const event = String(state.posts[0].body.event_id)
  await expect(page.locator('.reconciliation')).toContainText(event)
  await expect(page.getByRole('button', { name: 'Submit supplier disruption' })).toBeDisabled()
  await page.reload()
  await page.getByRole('button', { name: 'Sign in with Microsoft', exact: true }).click()
  await expect(page.locator('.reconciliation')).toContainText(event)
  await page.getByRole('button', { name: 'Recheck records only' }).click()
  await expect(page.getByRole('link', { name: 'Open matching server incident' })).toBeVisible()
  expect(state.posts).toHaveLength(1)
  const simulation = page.getByRole('link', { name: 'Open independent Simulation' })
  await expect(simulation).not.toHaveAttribute('href', new RegExp(event))
  await expect(simulation).toHaveAttribute('href', 'https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io')
})

test('authentication dependency failure does not substitute a fake sign-in or open Simulation', async ({ page }) => {
  const state = await mockConnected(page)
  await page.addInitScript(() => sessionStorage.setItem('aurora.test.auth-failure', 'true'))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sign in with Microsoft', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Sign in with Microsoft', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('no local identity was substituted')
  await expect(page.getByRole('heading', { name: 'Runtime evidence' })).toHaveCount(0)
  expect(state.posts).toHaveLength(0)
  await expect(page).toHaveURL('http://127.0.0.1:4312/')
})

test('API identity refusal makes authenticated operations unavailable', async ({ page }) => {
  const state = await mockConnected(page)
  state.failIdentity = true
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Microsoft', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('browser roles cannot grant access')
  await expect(page.getByRole('button', { name: 'Submit supplier disruption' })).toHaveCount(0)
  expect(state.posts).toHaveLength(0)
})

test('dependency read failure remains explicit and stops automatic polling without fallback', async ({ page }) => {
  const state = await mockConnected(page)
  state.failIncidents = true
  await page.clock.install()
  await signIn(page)
  await expect(page.getByRole('alert')).toContainText('HTTP 503')
  const reads = state.incidentReads
  await page.clock.runFor(60000)
  expect(state.incidentReads).toBe(reads)
  expect(state.posts).toHaveLength(0)
  await expect(page).toHaveURL('http://127.0.0.1:4312/')
})

test('successful automatic reads stop at twelve without replaying any command', async ({ page }) => {
  const state = await mockConnected(page)
  await page.clock.install()
  await signIn(page)
  await expect.poll(() => state.incidentReads).toBe(1)
  await expect.poll(async () => {
    await page.clock.runFor(5000)
    return state.incidentReads
  }, { timeout: 10000, intervals: [100] }).toBe(12)
  await page.clock.runFor(60000)
  expect(state.incidentReads).toBe(12)
  expect(state.posts).toHaveLength(0)
})

for (const [theme, viewport] of [
  ['light', { width: 1440, height: 900 }],
  ['dark', { width: 390, height: 844 }],
] as const) {
  test(`authenticated ${theme} workspace, approvals and mobile dialog screenshots`, async ({ page }) => {
    await mockConnected(page)
    await page.setViewportSize(viewport)
    await signIn(page)
    if (theme === 'dark') await page.getByRole('button', { name: 'Switch to dark theme' }).click()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `test-results/screenshots/workspace-${theme}-${viewport.width}x${viewport.height}.png`, fullPage: true })
    await page.getByRole('link', { name: 'Approval centre', exact: true }).click()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `test-results/screenshots/approvals-${theme}-${viewport.width}x${viewport.height}.png`, fullPage: true })
    await page.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await noHorizontalOverflow(page)
    await page.screenshot({ path: `test-results/screenshots/confirmation-${theme}-${viewport.width}x${viewport.height}.png` })
  })
}
