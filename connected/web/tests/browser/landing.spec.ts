import { expect, test } from '@playwright/test'
import type { BuildMetadata } from '../../src/contracts/build'
import { oldRelease, releaseHistory } from '../fixtures/records'
import { noHorizontalOverflow } from './helpers'

const ciArtifact = process.env.GITHUB_ACTIONS === 'true'

test('production preview honestly exposes its immutable artifact and unavailable sign-in', async ({ page, request }) => {
  const apiCalls: string[] = []
  page.on('request', (entry) => { if (new URL(entry.url()).pathname.startsWith('/api/')) apiCalls.push(entry.url()) })
  const build = await (await request.get('/build.json')).json() as BuildMetadata
  expect(build.version).toBe('2.1.0')
  if (ciArtifact) {
    expect(build.verification).toBe('github-actions')
    expect(build.commit).toBe(process.env.GITHUB_SHA)
    expect(build.build_id).toBe(`gha-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`)
  } else {
    expect(build.verification).toMatch(/local|unverified/)
    expect(build.build_id).toMatch(/^local-/)
  }
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sign in with Microsoft', exact: true })).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('Sign-in unavailable')
  await expect(page.getByRole('button', { name: /Connected · v2.1.0/ })).toBeVisible()
  expect(apiCalls).toEqual([])
  const simulation = page.getByRole('link', { name: 'Open independent Simulation' })
  await expect(simulation).toHaveAttribute('href', 'https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io')
  await expect(simulation).toHaveAttribute('referrerpolicy', 'no-referrer')
})

test('release panel opens with the keyboard, traps focus, closes with Escape and restores the badge', async ({ page }) => {
  await page.route('**/api/connected/releases?**', (route) => route.fulfill({ status: 503, json: { detail: 'History offline' } }))
  await page.goto('/')
  const badge = page.getByRole('button', { name: /Connected · v2.1.0/ })
  await badge.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Release information' })
  await expect(dialog).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close release information' })).toBeFocused()
  for (let index = 0; index < 8; index++) {
    await page.keyboard.press(index % 2 ? 'Shift+Tab' : 'Tab')
    expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(badge).toBeFocused()
})

test('history outage preserves artifact version and offers a same-origin retry without credentials', async ({ page, request }) => {
  const build = await (await request.get('/build.json')).json() as BuildMetadata
  let attempts = 0
  await page.route('**/api/connected/releases?**', (route) => {
    attempts++
    const url = new URL(route.request().url())
    expect(url.searchParams.get('build_id')).toBe(build.build_id)
    expect(url.searchParams.get('revision')).toBe('unavailable')
    expect(route.request().headers().authorization).toBeUndefined()
    expect(route.request().headers().cookie).toBeUndefined()
    return route.fulfill(attempts === 1 ? { status: 503, json: {} } : { json: releaseHistory })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /Connected · v2.1.0/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Current deployment' })).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('artifact version above has not changed')
  await expect(dialog.locator('.artifact-version')).toContainText('v2.1.0')
  await expect(dialog).toContainText(ciArtifact ? 'Deployment not verified' : 'Local / unverified')
  await dialog.getByRole('button', { name: 'Retry reads' }).click()
  await expect(dialog.getByRole('heading', { name: 'v2.2.0', exact: true })).toBeVisible()
  await expect(dialog.locator('.artifact-version')).toContainText('v2.1.0')
  await expect(dialog.locator('[data-current="true"]')).toHaveCount(0)
  expect(attempts).toBe(2)
})

test('release notes are plain text and all provenance links are constructed to the fixed repository', async ({ page }) => {
  const note = '<img src=x onerror=alert(1)> [release](javascript:alert(1)) https://evil.invalid'
  await page.route('**/api/connected/releases?**', (route) => route.fulfill({ json: { ...releaseHistory, current: null, releases: [{ ...oldRelease, summary: note }] } }))
  await page.goto('/')
  await page.getByRole('button', { name: /Connected · v2.1.0/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.release-note')).toHaveText(note)
  await expect(dialog.locator('img')).toHaveCount(0)
  const links = await dialog.getByRole('link').evaluateAll((nodes) => nodes.map((node) => (node as HTMLAnchorElement).href))
  expect(links).toEqual([
    'https://github.com/bikrade/AURORA/actions/runs/9001',
    `https://github.com/bikrade/AURORA/commit/${'a'.repeat(40)}`,
  ])
})

test('invalid history inputs cannot create arbitrary links', async ({ page }) => {
  await page.route('**/api/connected/releases?**', (route) => route.fulfill({ json: { ...releaseHistory, current: null, releases: [{ ...oldRelease, run_id: 'https://evil.invalid' }] } }))
  await page.goto('/')
  await page.getByRole('button', { name: /Connected · v2.1.0/ }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('unavailable or invalid')
  await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(0)
})

test('MSAL redirect bridge is a separate production entry and never boots the app or API', async ({ page }) => {
  const calls: string[] = []
  page.on('request', (request) => { if (/\/api\/|\/runtime.json/.test(request.url())) calls.push(request.url()) })
  await page.goto('/redirect.html')
  await expect(page.getByRole('status')).toContainText('Microsoft sign-in')
  await expect(page.getByRole('button', { name: /Connected ·/ })).toHaveCount(0)
  expect(calls).toEqual([])
})

for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`landing ${viewport.width}x${viewport.height} ${theme} screenshot and overflow`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/')
      await expect(page.getByRole('button', { name: 'Sign in with Microsoft', exact: true })).toBeDisabled()
      if (theme === 'dark') await page.getByRole('button', { name: 'Switch to dark theme' }).click()
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
      await noHorizontalOverflow(page)
      await page.screenshot({ path: `test-results/screenshots/landing-${theme}-${viewport.width}x${viewport.height}.png`, fullPage: true })
      if (viewport.width === 390) {
        await page.route('**/api/connected/releases?**', (route) => route.fulfill({ json: releaseHistory }))
        await page.getByRole('button', { name: /Connected · v2.1.0/ }).click()
        await expect(page.getByRole('dialog').getByRole('heading', { name: 'Version history' })).toBeVisible()
        await expect(page.getByRole('dialog').locator('.release-entry').first()).toBeVisible()
        await noHorizontalOverflow(page)
        await page.screenshot({ path: `test-results/screenshots/releases-${theme}-390x844.png` })
      }
    })
  }
}

test('320px mobile keeps the release badge and controls within the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: /Connected · v2.1.0/ })).toBeVisible()
  await noHorizontalOverflow(page)
})
