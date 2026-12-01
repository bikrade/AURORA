import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { diagrams, diagramNumber } from '../src/features/architecture/diagrams'

function originalAsset(index: number) {
  const filename = `${diagramNumber(index)}-${diagrams[index].id}.svg`
  return readFile(new URL(`../src/features/architecture/assets/diagrams/${filename}`, import.meta.url), 'utf8')
}

async function blockServices(page: Page, baseURL?: string) {
  if (!baseURL) throw new Error('Expected the offline base URL.')
  const origin = new URL(baseURL).origin
  const requests: string[] = []
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin && !url.pathname.startsWith('/api/')) return route.continue()
    requests.push(url.href)
    return route.abort()
  })
  return requests
}

test('opens the gallery from the picker without a demo and supports tabs, deep links, and browser history', async ({ page, baseURL }, testInfo) => {
  const requests = await blockServices(page, baseURL)
  await page.goto('/')
  await expect(page.getByText('Choose the industry you want to show. Each demo has three scenarios and four levels of agent autonomy.', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Explore the Microsoft Technology Architecture' }).click()
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  await expect(page.getByText('No demo connection required')).toBeVisible()
  await expect(page.locator('.arch-gallery-card')).toHaveCount(10)
  await page.screenshot({ path: testInfo.outputPath('gallery.png'), fullPage: true, animations: 'disabled' })
  await page.getByRole('link', { name: 'View Current Implementation' }).click()
  await expect(page.getByRole('heading', { name: 'System Architecture' })).toBeVisible()
  await expect(page.getByText('No verified Azure deployment', { exact: false })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('current-implementation.png'), fullPage: true })
  await page.goBack()
  await page.getByRole('link', { name: '06 — Agent 365' }).click()
  await expect(page).toHaveURL('/architecture/agent-365')
  await expect(page.getByRole('heading', { name: 'Microsoft Agent 365 — Enterprise Agent Control Plane' })).toBeVisible()
  await expect(page.getByText('AURORA · Illustrative governed agent inventory', { exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  await page.goForward()
  await expect(page).toHaveURL('/architecture/agent-365')
  await page.goto('/demo/banking/architecture/agent-365')
  await expect(page.getByRole('rowheader', { name: 'Banking Operations Agent' })).toBeVisible()
  expect(requests).toEqual([])
})

test('presents the architecture with accessible service details, guided highlights and downloads', async ({ page, baseURL }, testInfo) => {
  const requests = await blockServices(page, baseURL)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/architecture')
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await page.getByRole('link', { name: 'Start EBC Presentation' }).click()
  await expect(page.getByRole('heading', { name: 'The Microsoft Agentic Enterprise' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Presentation progress' })).toHaveAttribute('value', '1')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'AURORA — Solution Architecture' })).toBeVisible()
  await page.getByRole('link', { name: 'Next diagram' }).click()
  await expect(page.getByRole('heading', { name: 'Beyond the Model — The Agent Harness' })).toBeVisible()
  await page.keyboard.press('End')
  await expect(page.getByRole('heading', { name: 'Built with AI. Powered by AI. Governed by Microsoft.' })).toBeVisible()
  await page.keyboard.press('Home')
  const diagram = page.locator('[data-architecture-scene]')
  await expect(diagram.locator('[role="button"]:not([aria-pressed])')).toHaveCount(36)
  const governLayer = diagram.getByRole('button', { name: 'GOVERN — ENTERPRISE AGENT CONTROL PLANE' })
  await governLayer.press('Space')
  await expect(governLayer).toHaveAttribute('aria-pressed', 'true')
  await expect(diagram.locator('[data-arch-key="agent365"] > rect')).toHaveAttribute('data-arch-focus', '')
  await expect(diagram.locator('[data-arch-key="copilot"]')).toHaveAttribute('data-arch-muted', '')
  await governLayer.press('Enter')
  await expect(governLayer).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Capability walkthrough' }).click()
  await expect(page.getByRole('region', { name: 'Conceptual walkthrough' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Walkthrough step' }).selectOption({ label: 'GOVERN' })
  await expect(diagram.locator('[data-arch-key="agent365"] > rect')).toHaveAttribute('data-arch-focus', '')
  await expect(diagram.locator('[data-arch-key="copilot"]')).toHaveAttribute('data-arch-muted', '')
  await page.getByRole('button', { name: 'Next step' }).click()
  await expect(diagram.locator('[data-arch-key="foundryAgent"] > rect')).toHaveAttribute('data-arch-focus', '')
  await page.getByRole('checkbox', { name: 'Show AURORA Implementation Status' }).check()
  await expect(page.getByRole('button', { name: 'Foundry Agent Service Managed agent runtime Planned integration', exact: true })).toBeVisible()
  const service = diagram.getByRole('button', { name: 'Foundry Agent Service: Managed agent runtime' })
  await service.press('Enter')
  const drawer = page.getByRole('dialog', { name: 'Foundry Agent Service' })
  await expect(drawer.getByText('Planned integration')).toBeVisible()
  await expect(drawer.getByRole('link', { name: 'Official documentation' })).toHaveAttribute('href', 'https://learn.microsoft.com/en-us/azure/foundry/agents/overview')
  await page.screenshot({ path: testInfo.outputPath('service-drawer-light.png') })
  await page.keyboard.press('Escape')
  await expect(drawer).toBeHidden()
  await expect(service).toBeFocused()
  await page.getByRole('button', { name: 'Capability walkthrough' }).click()
  await expect(diagram.locator('[data-arch-key="foundryAgent"] > rect')).not.toHaveAttribute('data-arch-focus', '')
  await service.click()
  await expect(drawer).toBeVisible()
  await expect(diagram.locator('[data-arch-key="foundryAgent"] > rect')).toHaveAttribute('data-arch-focus', '')
  await page.getByRole('button', { name: 'Close service details' }).click()
  const viewport = page.locator('.arch-svg-transform')
  const transform = await viewport.evaluate((element) => getComputedStyle(element).transform)
  await page.keyboard.press('+')
  await expect.poll(() => viewport.evaluate((element) => getComputedStyle(element).transform)).not.toBe(transform)
  await page.getByRole('button', { name: 'Fit to view' }).click()
  await expect.poll(() => viewport.evaluate((element) => getComputedStyle(element).transform)).toBe(transform)
  const pane = await page.locator('.arch-viewport').boundingBox()
  if (!pane) throw new Error('Expected rendered graph bounds for pan controls.')
  await page.mouse.move(pane.x + 14, pane.y + 32)
  await page.mouse.down()
  await page.mouse.move(pane.x + 74, pane.y + 81, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => viewport.evaluate((element) => getComputedStyle(element).transform)).not.toBe(transform)
  await page.keyboard.press('0')
  await expect.poll(() => viewport.evaluate((element) => getComputedStyle(element).transform)).toBe(transform)
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -180)
  await page.keyboard.up('Control')
  await expect.poll(() => viewport.evaluate((element) => getComputedStyle(element).transform)).not.toBe(transform)
  await page.keyboard.press('0')
  await expect(diagram).toHaveAttribute('viewBox', '0 0 800 950')
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('fullscreen-presentation.png') })
  await page.getByRole('button', { name: 'Exit full screen' }).click()
  expect(await sourceMatches(page, 0), 'zoom, pan, walkthrough and drawer do not rewrite the artwork').toBe(true)
  await page.setViewportSize({ width: 2560, height: 1440 })
  await expect(page.getByRole('progressbar', { name: 'Presentation progress' })).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('presentation-2560.png') })
  await page.getByText('Export diagram', { exact: true }).click()
  const svgDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export SVG' }).click()
  const svg = await svgDownload
  expect(svg.suggestedFilename()).toBe('microsoft-ecosystem.svg')
  const xml = await readFile(await svg.path(), 'utf8')
  expect(xml).toBe(await originalAsset(0))
  const pngDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export PNG' }).click()
  const png = await pngDownload
  expect(png.suggestedFilename()).toBe('microsoft-ecosystem.png')
  const bitmap = await readFile(await png.path())
  expect(bitmap.subarray(1, 4).toString()).toBe('PNG')
  expect(bitmap.readUInt32BE(16)).toBe(1600)
  expect(bitmap.readUInt32BE(20)).toBe(1900)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  expect(requests).toEqual([])
})

test('opens a flat SVG security band and exposes its service details without adding a graph', async ({ page }) => {
  await page.goto('/architecture/zero-trust-security')
  const layer = page.getByRole('button', { name: '03 AI Runtime Protection' })
  await layer.press('Enter')
  await expect(layer).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('region', { name: 'Conceptual walkthrough' })).toContainText('untrusted content')
  await page.getByRole('button', { name: /^Prompt Shields/ }).click()
  await expect(page.getByRole('dialog', { name: 'Prompt Shields' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(await sourceMatches(page, 7)).toBe(true)
})

test('returns from a completed industry run without changing its state or selected level', async ({ page, baseURL }, testInfo) => {
  const requests = await blockServices(page, baseURL)
  await page.goto('/')
  await page.getByRole('radio', { name: 'AURORA Banking' }).check()
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await page.getByRole('link', { name: 'Architecture Gallery', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  await page.getByRole('link', { name: 'Executive Overview' }).click()
  await page.getByRole('link', { name: 'Choose a Scenario' }).click()
  await page.getByRole('radio', { name: 'L1 · Observe' }).check()
  await page.clock.install()
  await page.getByRole('button', { name: 'Run Simulation: Payment Cutoff at Risk' }).click()
  await expect(page.getByRole('heading', { name: 'Processing outage threatens the payment cutoff' })).toBeVisible()
  const incidentUrl = page.url()
  await page.clock.runFor(5000)
  await expect(page.getByRole('heading', { name: 'Behind the intelligence' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('completed-incident-entry.png'), fullPage: true })
  await page.getByRole('link', { name: 'Explore Architecture' }).click()
  await page.getByRole('link', { name: '09 — Autonomous Execution' }).click()
  const evidence = page.getByRole('region', { name: 'Business execution outcomes' })
  await expect(evidence.getByText('Recorded browser simulation')).toBeVisible()
  await expect(evidence.getByText('L1 · Observe')).toBeVisible()
  await expect(page.locator('rect[data-arch-key="execute"]')).toHaveAttribute('data-arch-muted', '')
  await page.getByRole('button', { name: 'Walkthrough', exact: true }).click()
  await page.getByRole('combobox', { name: 'Walkthrough step' }).selectOption({ label: 'Execute and verify' })
  await expect(page.locator('rect[data-arch-key="execute"]')).toHaveAttribute('data-arch-muted', '')
  await page.getByRole('link', { name: 'Return to incident' }).click()
  await expect(page).toHaveURL(incidentUrl)
  await expect(page.getByRole('heading', { name: 'Capacity risk uncovered' })).toBeVisible()
  await page.getByRole('link', { name: 'Scenario Simulator', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'L1 · Observe' })).toBeChecked()
  expect(requests).toEqual([])
})

async function sourceMatches(page: Page, index: number) {
  return page.locator('[data-architecture-scene]').evaluate((scene, original) => {
    if (!(scene instanceof SVGSVGElement)) throw new Error('Expected the architecture SVG.')
    const matrix = scene.getScreenCTM()
    if (!matrix || matrix.a <= 0 || Math.abs(matrix.a - matrix.d) > 0.001) throw new Error('The rendered diagram changed its aspect ratio.')
    const metadata = new Set(['role', 'tabindex', 'aria-label', 'aria-pressed', 'data-architecture-scene'])
    function fingerprint(element: Element): unknown {
      return [element.localName, [...element.attributes].filter(({ name }) => !metadata.has(name) && !name.startsWith('data-arch-'))
        .map(({ name, value }) => [name, value]).sort(([a], [b]) => a.localeCompare(b)),
      [...element.childNodes].map((node) => node instanceof Element ? fingerprint(node) : node.textContent)]
    }
    const authored = new DOMParser().parseFromString(original, 'image/svg+xml').documentElement
    return JSON.stringify(fingerprint(authored)) === JSON.stringify(fingerprint(scene))
  }, await originalAsset(index))
}

for (const theme of ['dark', 'light']) {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 800 }]) {
    test(`renders ${theme} SVG compositions at ${viewport.width} × ${viewport.height}`, async ({ page, baseURL }, testInfo) => {
      await blockServices(page, baseURL)
      await page.setViewportSize(viewport)
      await page.goto('/architecture')
      if (theme === 'light') {
        await page.getByRole('button', { name: 'Switch to light theme' }).click()
        await expect(page.locator('.arch-featured')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
      }
      await expect(page.locator('.arch-gallery-card')).toHaveCount(10)
      await page.screenshot({ path: testInfo.outputPath('gallery.png'), fullPage: true })
      await page.getByRole('link', { name: '01 — The Microsoft Agentic Enterprise' }).click()
      for (const [index, diagram] of diagrams.entries()) {
        await expect(page).toHaveURL(`/architecture/${diagram.id}`)
        await expect(page.getByRole('heading', { name: diagram.title, exact: true })).toBeVisible()
        const canvas = page.locator('[data-architecture-scene]')
        await expect(canvas.locator('[role="button"]').first()).toBeVisible()
        await page.mouse.move(0, 0)
        expect(await sourceMatches(page, index), `${diagram.id} authored SVG attributes`).toBe(true)
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
        const shot = `${diagramNumber(index)}-${diagram.id}-${theme}.png`
        await page.screenshot({ path: testInfo.outputPath(shot), fullPage: true, animations: 'disabled' })
        if (viewport.width === 1440) {
          await expect.soft(canvas).toHaveScreenshot(shot, { animations: 'disabled', threshold: 0.3, maxDiffPixelRatio: 0.012 })
        }
        if (index < diagrams.length - 1) await page.getByRole('link', { name: 'Next diagram' }).click()
      }
    })
  }
}

for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test(`fits gallery navigation and service drawer at ${viewport.width}px`, async ({ page, baseURL }, testInfo) => {
    await blockServices(page, baseURL)
    await page.setViewportSize(viewport)
    await page.goto('/architecture')
    await page.getByRole('link', { name: '04 — Fabric & OneLake' }).click()
    await page.getByText('Browse diagram services', { exact: true }).click()
    await page.getByRole('button', { name: /^OneLake Unified logical data lake/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
    await page.screenshot({ path: testInfo.outputPath('mobile-tablet-drawer.png') })
  })
}
