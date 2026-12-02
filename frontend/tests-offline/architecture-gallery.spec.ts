import { readdir, readFile } from 'node:fs/promises'
import { expect, test, type Page, type TestInfo } from '@playwright/test'
import { diagrams, platformOverviewId } from '../src/features/architecture/diagrams'
import { lightSvg } from '../src/features/architecture/svg-palette'

const assetDirectory = new URL('../src/features/architecture/assets/diagrams/', import.meta.url)

async function authoredAsset(diagramId: string, light = false) {
  const filename = diagramId === platformOverviewId ? `${diagramId}-${light ? 'light' : 'dark'}.svg`
    : (await readdir(assetDirectory)).find((name) => name.endsWith(`-${diagramId}.svg`))
  if (!filename) throw new Error(`Missing authored SVG for ${diagramId}.`)
  return { filename, source: await readFile(new URL(filename, assetDirectory), 'utf8') }
}

function pngBackground(page: Page, bitmap: Buffer) {
  return page.evaluate(async (source) => {
    const image = new Image()
    image.src = source
    await image.decode()
    const drawing = document.createElement('canvas').getContext('2d')
    if (!drawing) throw new Error('Expected a canvas to inspect the exported PNG.')
    drawing.drawImage(image, 0, 0)
    return [...drawing.getImageData(0, 0, 1, 1).data]
  }, `data:image/png;base64,${bitmap.toString('base64')}`)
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
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible()
  await expect(page.getByText('Choose the industry you want to show. Each demo has three scenarios and four levels of agent autonomy.', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Discover the Microsoft Ecosystem' }).click()
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  await expect(page.getByText('No demo connection required')).toBeVisible()
  await expect(page.locator('.arch-gallery-card')).toHaveCount(11)
  const featured = page.locator('.arch-featured')
  await expect(featured).toHaveAttribute('href', `/architecture/${platformOverviewId}`)
  await expect(featured).toContainText('Platform Overview')
  await expect(featured).toContainText('The Microsoft Agentic Enterprise Experience')
  await expect(featured).toContainText('Explore Platform Architecture')
  await page.screenshot({ path: testInfo.outputPath('gallery.png'), fullPage: true, animations: 'disabled' })
  await page.getByRole('link', { name: 'View Current Implementation' }).click()
  await expect(page.getByRole('heading', { name: 'System Architecture' })).toBeVisible()
  await expect(page.getByText('No verified Connected Azure deployment', { exact: false })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('current-implementation.png'), fullPage: true })
  await page.goBack()
  await page.getByRole('link', { name: '07 — Agent 365' }).click()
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
  await page.getByRole('link', { name: 'Start EBC Presentation' }).click()
  await expect(page.getByRole('heading', { name: 'AURORA 2.0', exact: true })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Presentation progress' })).toHaveAttribute('value', '1')
  await expect(page.getByRole('progressbar', { name: 'Presentation progress' })).toHaveAttribute('max', '11')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'The Microsoft Agentic Enterprise' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('heading', { name: 'AURORA — Solution Architecture' })).toBeVisible()
  await page.getByRole('link', { name: 'Next diagram' }).click()
  await expect(page.getByRole('heading', { name: 'Beyond the Model — The Agent Harness' })).toBeVisible()
  await page.keyboard.press('End')
  await expect(page.getByRole('heading', { name: 'Built with AI. Powered by AI. Governed by Microsoft.' })).toBeVisible()
  await page.keyboard.press('Home')
  await expect(page.getByRole('heading', { name: 'AURORA 2.0', exact: true })).toBeVisible()
  await page.keyboard.press('ArrowRight')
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
  await expect(diagram).toHaveAttribute('viewBox', '0 0 880 850')
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('fullscreen-presentation.png') })
  await page.getByRole('button', { name: 'Exit full screen' }).click()
  expect(await sourceMatches(page, 'microsoft-ecosystem', true), 'zoom, pan, walkthrough and drawer preserve the themed SVG').toBe(true)
  await page.setViewportSize({ width: 2560, height: 1440 })
  await expect(page.getByRole('progressbar', { name: 'Presentation progress' })).toBeInViewport()
  await page.screenshot({ path: testInfo.outputPath('presentation-2560.png') })
  await page.getByText('Export diagram', { exact: true }).click()
  const svgDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export SVG' }).click()
  const svg = await svgDownload
  expect(svg.suggestedFilename()).toBe('microsoft-ecosystem.svg')
  const xml = await readFile(await svg.path(), 'utf8')
  expect(xml).toBe(lightSvg((await authoredAsset('microsoft-ecosystem')).source))
  const pngDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export PNG' }).click()
  const png = await pngDownload
  expect(png.suggestedFilename()).toBe('microsoft-ecosystem.png')
  const bitmap = await readFile(await png.path())
  expect(bitmap.subarray(1, 4).toString()).toBe('PNG')
  expect(bitmap.readUInt32BE(16)).toBe(1760)
  expect(bitmap.readUInt32BE(20)).toBe(1700)
  expect(await pngBackground(page, bitmap)).toEqual([255, 255, 255, 255])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  expect(requests).toEqual([])
})

test('switches the exact platform theme in full screen without losing view, selection or walkthrough', async ({ page, baseURL }, testInfo) => {
  const requests = await blockServices(page, baseURL)
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.goto('/architecture/presentation')
  const scene = page.locator('[data-architecture-scene]')
  await expect(scene).toHaveAttribute('viewBox', '0 0 800 795')
  await expect(page.getByText('Microsoft Reference Architecture', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Full screen' }).click()
  await expect(page.getByRole('button', { name: 'Exit full screen' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('platform-presentation-light.png'), animations: 'disabled' })

  const transform = page.locator('.arch-svg-transform')
  const original = await transform.evaluate((element) => getComputedStyle(element).transform)
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await expect(transform).not.toHaveCSS('transform', original)
  const zoomed = await transform.evaluate((element) => getComputedStyle(element).transform)
  const pane = await page.locator('.arch-viewport').boundingBox()
  if (!pane) throw new Error('Expected canvas bounds to exercise pan.')
  await page.mouse.move(pane.x + pane.width / 2, pane.y + 110)
  await page.mouse.down()
  await page.mouse.move(pane.x + pane.width / 2 + 38, pane.y + 137, { steps: 4 })
  await page.mouse.up()
  await expect(transform).not.toHaveCSS('transform', zoomed)
  const panned = await transform.evaluate((element) => getComputedStyle(element).transform)
  await page.getByRole('button', { name: 'Platform walkthrough' }).click()
  const stages = page.getByRole('combobox', { name: 'Walkthrough step' })
  await expect(stages.getByRole('option')).toHaveCount(11)
  await stages.selectOption({ label: 'Agent Framework Harness' })
  await expect(scene.locator('#agent-harness > rect')).toHaveAttribute('data-arch-focus', '')
  await expect(scene.locator('#connected-mode')).not.toHaveAttribute('data-arch-muted', '')
  await expect(scene.locator('#connected-mode > rect')).toHaveAttribute('data-arch-muted', '')
  const agentId = scene.getByRole('button', { name: 'Microsoft Entra Agent ID: Identity · Least privilege · Access', exact: true })
  await agentId.press('Enter')
  const drawer = page.getByRole('dialog', { name: 'Microsoft Entra Agent ID' })
  await expect(drawer.getByText('Planned integration')).toBeVisible()
  await drawer.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(scene.locator(':scope > rect').first()).toHaveCSS('fill', 'rgb(8, 15, 30)')
  await expect(drawer).toBeVisible()
  await expect(transform).toHaveCSS('transform', panned)
  await drawer.getByRole('button', { name: 'Close service details' }).click()
  await expect(agentId).toBeFocused()
  await expect(stages).toHaveValue('4')
  await expect(page.getByRole('progressbar', { name: 'Presentation progress' })).toHaveAttribute('value', '1')
  await expect(page).toHaveURL('/architecture/presentation')
  await stages.selectOption({ label: 'Enterprise security and continuous assurance' })
  await expect(scene.locator('#enterprise-security > rect')).toHaveAttribute('data-arch-focus', '')
  await page.getByRole('button', { name: 'Finish walkthrough' }).click()
  await expect(scene.locator('[data-arch-muted], [data-arch-focus]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(transform).toHaveCSS('transform', original)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: testInfo.outputPath('platform-presentation-dark.png'), animations: 'disabled' })
  await page.getByRole('button', { name: 'Exit full screen' }).click()

  await page.getByText('Export diagram', { exact: true }).click()
  for (const light of [false, true]) {
    if (light) await page.getByRole('button', { name: 'Switch to light theme' }).click()
    const svgDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export SVG' }).click()
    const svg = await svgDownload
    expect(svg.suggestedFilename()).toBe(`${platformOverviewId}.svg`)
    expect(await readFile(await svg.path(), 'utf8')).toBe((await authoredAsset(platformOverviewId, light)).source)
    const pngDownload = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export PNG' }).click()
    const png = await pngDownload
    const bitmap = await readFile(await png.path())
    expect(png.suggestedFilename()).toBe(`${platformOverviewId}.png`)
    expect(bitmap.readUInt32BE(16)).toBe(1600)
    expect(bitmap.readUInt32BE(20)).toBe(1590)
    expect(await pngBackground(page, bitmap)).toEqual(light ? [247, 249, 252, 255] : [8, 15, 30, 255])
  }
  expect(requests).toEqual([])
})

test('switches the artwork with the workspace theme without resetting the viewport', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await page.getByRole('link', { name: 'Architecture Gallery', exact: true }).click()
  await page.getByRole('link', { name: '06 — Microsoft IQ' }).click()
  const background = page.locator('[data-architecture-scene] > rect').first()
  await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  const camera = page.locator('.arch-svg-transform')
  const zoomed = await camera.evaluate((element) => getComputedStyle(element).transform)
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(background).toHaveCSS('fill', 'rgb(8, 15, 30)')
  await expect(camera).toHaveCSS('transform', zoomed)
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)')
  await page.getByRole('link', { name: 'Present this diagram' }).click()
  await expect(background).toHaveCSS('fill', 'rgb(255, 255, 255)')
})

test('keeps ecosystem labels readable and its light bands and tile outlines distinct', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/architecture/microsoft-ecosystem')
  const scene = page.locator('[data-architecture-scene]')
  await expect(scene.locator(':scope > rect').first()).toHaveCSS('fill', 'rgb(255, 255, 255)')
  const measure = () => scene.evaluate((svg: SVGSVGElement) => {
    function rgb(paint: string) {
      const channels = paint.match(/\d+/g)?.map(Number)
      if (!channels || channels.length !== 3) throw new Error(`Unexpected computed SVG paint: ${paint}`)
      return channels
    }
    function luminance(channels: number[]) {
      const linear = channels.map((value) => {
        const c = value / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
    }
    function contrast(a: number[], b: number[]) {
      const L1 = luminance(a), L2 = luminance(b)
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
    }
    function opacity(element: Element) {
      return Number(getComputedStyle(element).opacity) *
        (element.parentElement && element.parentElement !== svg ? Number(getComputedStyle(element.parentElement).opacity) : 1)
    }
    const blend = (paint: number[], backing: number[], alpha: number) => paint.map((channel, i) => channel * alpha + backing[i] * (1 - alpha))
    const boxes = [...svg.querySelectorAll('rect')].map((rect) => {
      const style = getComputedStyle(rect)
      return { bounds: rect.getBBox(), fill: rgb(style.fill), alpha: opacity(rect) * Number(style.fillOpacity) }
    })
    const white = [255, 255, 255]
    function backgroundAt(x: number, y: number) {
      return boxes.reduce((background, { bounds, fill, alpha }) => {
        return x < bounds.x || x > bounds.x + bounds.width || y < bounds.y || y > bounds.y + bounds.height
          ? background : blend(fill, background, alpha)
      }, white)
    }
    const scale = svg.getScreenCTM()?.a ?? 0
    const view = svg.viewBox.baseVal
    const title = svg.querySelector('text')
    if (!title) throw new Error('Expected the authored ecosystem title.')
    const failures: string[] = []
    for (const text of svg.querySelectorAll('text')) {
      const label = text.getBBox()
      const x = label.x + label.width / 2, y = label.y + label.height / 2
      const background = backgroundAt(x, y)
      const ink = blend(rgb(getComputedStyle(text).fill), background, opacity(text))
      if (contrast(ink, background) < 4.5) failures.push(text.textContent ?? '')
    }
    const tiles = [...svg.querySelectorAll<SVGGElement>('g[data-service-id]')]
    for (const tile of tiles) {
      const rect = tile.querySelector('rect')
      if (!rect) throw new Error('Expected a box in each ecosystem service tile.')
      const bounds = rect.getBBox()
      const style = getComputedStyle(rect)
      const center = bounds.y + bounds.height / 2
      const inside = backgroundAt(bounds.x + 1, center), outside = backgroundAt(bounds.x - 1, center)
      const stroke = blend(rgb(style.stroke), outside, opacity(rect))
      if (Math.min(contrast(stroke, inside), contrast(stroke, outside)) < 3) failures.push(`${tile.getAttribute('data-service-id')} outline`)
      for (const text of tile.querySelectorAll('text')) {
        const label = text.getBBox()
        if (label.x < bounds.x + 2 || label.x + label.width > bounds.x + bounds.width - 2 ||
          label.y < bounds.y || label.y + label.height > bounds.y + bounds.height) failures.push(`${text.textContent} overflows its tile`)
      }
    }
    return {
      failures, width: view.width * scale,
      minimumTileTitle: Math.min(...tiles.map((tile) => Number(tile.querySelector('text')?.getAttribute('font-size')) * scale)),
      title: Number(title.getAttribute('font-size')) * scale,
    }
  })
  const stats = await measure()
  expect(stats.failures).toEqual([])
  expect(stats.minimumTileTitle).toBeGreaterThanOrEqual(11)
  await page.getByRole('button', { name: 'Capability walkthrough' }).click()
  await page.mouse.move(0, 0)
  expect((await measure()).failures).toEqual([])
  await page.getByRole('link', { name: 'Next diagram' }).click()
  await expect(page.getByRole('heading', { name: 'AURORA — Solution Architecture', exact: true })).toBeVisible()
  const solution = await scene.evaluate((svg: SVGSVGElement) => {
    const scale = svg.getScreenCTM()?.a ?? 0
    return { width: svg.viewBox.baseVal.width * scale, title: Number(svg.querySelector('text')?.getAttribute('font-size')) * scale }
  })
  expect(stats.title / solution.title).toBeGreaterThan(0.94)
  expect(stats.title / solution.title).toBeLessThan(1.1)
  expect(stats.width / solution.width).toBeGreaterThan(0.93)
})

test('anchors solution routes to the named boxes and keeps governance outside the runtime path', async ({ page }) => {
  await page.goto('/architecture/solution-architecture')
  const scene = page.locator('[data-architecture-scene]')
  await expect(scene.locator('[data-arch-key="backend"]')).toBeVisible()
  const routes = await scene.evaluate((svg) => {
    const targets = new Map([...svg.querySelectorAll<SVGGraphicsElement>('rect[data-arch-shape], rect[data-boundary]')].map((rect) => {
      const key = rect.getAttribute('data-boundary') ?? rect.closest('[data-arch-key]')?.getAttribute('data-arch-key')
      return [key, { bounds: rect.getBBox(), boundary: rect.hasAttribute('data-boundary') }]
    }))
    const onEdge = ({ x, y }: DOMPoint, box: DOMRect) => {
      const near = (a: number, b: number) => Math.abs(a - b) < 0.1
      return ((near(x, box.x) || near(x, box.x + box.width)) && y >= box.y && y <= box.y + box.height) ||
        ((near(y, box.y) || near(y, box.y + box.height)) && x >= box.x && x <= box.x + box.width)
    }
    return [...svg.querySelectorAll<SVGPathElement>('path[data-source]')].map((path) => {
      const from = path.getAttribute('data-source'), to = path.getAttribute('data-target')
      const source = targets.get(from), target = targets.get(to)
      const length = path.getTotalLength()
      const anchored = !!source && !!target && onEdge(path.getPointAtLength(0), source.bounds) && onEdge(path.getPointAtLength(length), target.bounds)
      const crossings = new Set<string>()
      for (let at = 0.5; at < length; at += 1) {
        const { x, y } = path.getPointAtLength(at)
        for (const [id, { bounds, boundary }] of targets) {
          if (!boundary && id && x > bounds.x + 0.2 && x < bounds.x + bounds.width - 0.2 &&
            y > bounds.y + 0.2 && y < bounds.y + bounds.height - 0.2) crossings.add(id)
        }
      }
      return { from, to, kind: path.getAttribute('data-kind'), anchored, crossings: [...crossings] }
    })
  })
  expect(routes).toEqual(expect.arrayContaining([
    expect.objectContaining({ from: 'aurora', to: 'backend', kind: 'runtime' }),
    expect.objectContaining({ from: 'bus', to: 'worker', kind: 'runtime' }),
    expect.objectContaining({ from: 'agent365', to: 'foundryAgent', kind: 'governance' }),
    expect.objectContaining({ from: 'aiGateway', to: 'policy', kind: 'runtime' }),
    expect.objectContaining({ from: 'policy', to: 'approve', kind: 'optional' }),
    expect.objectContaining({ from: 'transaction', to: 'sql', kind: 'runtime' }),
  ]))
  expect(routes.filter(({ from, to, kind }) => (from === 'agent365' || to === 'agent365') && kind !== 'governance')).toEqual([])
  expect(routes.filter(({ anchored, crossings }) => !anchored || crossings.length > 0)).toEqual([])
  await page.getByRole('button', { name: 'Walkthrough', exact: true }).click()
  await page.getByRole('combobox', { name: 'Walkthrough step' }).selectOption({ label: 'Govern the write' })
  await expect(scene.locator('[data-source="agent365"]')).toHaveAttribute('data-arch-muted', '')
  await expect(scene.locator('[data-source="transaction"][data-target="sql"]')).not.toHaveAttribute('data-arch-muted', '')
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
  expect(await sourceMatches(page, 'zero-trust-security', true)).toBe(true)
})

test('returns from a completed industry run without changing its state or selected level', async ({ page, baseURL }, testInfo) => {
  const requests = await blockServices(page, baseURL)
  await page.goto('/')
  await page.getByRole('radio', { name: 'AURORA Banking' }).check()
  await page.getByRole('button', { name: 'Launch Simulation' }).click()
  await page.getByRole('link', { name: 'Architecture Gallery', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The architecture behind autonomy' })).toBeVisible()
  await page.getByRole('link', { name: 'Executive Overview' }).click()
  await page.getByRole('link', { name: 'Run Business Scenario' }).click()
  await page.getByRole('radio', { name: 'L1 · Observe' }).check()
  await page.clock.install()
  await page.getByRole('button', { name: 'Run Simulation: Payment Cutoff at Risk' }).click()
  await expect(page.getByRole('heading', { name: 'Processing outage threatens the payment cutoff' })).toBeVisible()
  const incidentUrl = page.url()
  await page.clock.runFor(5000)
  await expect(page.getByRole('heading', { name: 'Behind the intelligence' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('completed-incident-entry.png'), fullPage: true })
  await page.getByRole('link', { name: 'Explore Architecture' }).click()
  await page.getByRole('link', { name: /Explore Platform Architecture$/ }).click()
  await expect(page.locator('.arch-view-badges')).toContainText('AURORA Banking')
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await expect(page.locator('[data-architecture-scene] > rect').first()).toHaveCSS('fill', 'rgb(8, 15, 30)')
  expect(await sourceMatches(page, platformOverviewId)).toBe(true)
  await page.getByRole('link', { name: 'Return to gallery' }).click()
  await page.getByRole('link', { name: '10 — Autonomous Execution' }).click()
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

async function sourceMatches(page: Page, diagramId: string, light = false) {
  const { source } = await authoredAsset(diagramId, light)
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
  }, light && diagramId !== platformOverviewId ? lightSvg(source) : source)
}

async function compareStandalonePlatform(page: Page, source: string, testInfo: TestInfo) {
  const scene = page.locator('[data-architecture-scene]')
  const actual = await scene.screenshot({ path: testInfo.outputPath('platform-app-canvas.png'), animations: 'disabled' })
  const bounds = await scene.boundingBox()
  const viewport = page.viewportSize()
  if (!bounds || !viewport) throw new Error('Expected rendered platform canvas and viewport bounds.')
  const backgrounds = await scene.evaluate((svg: SVGSVGElement) => {
    const container = svg.closest('.arch-viewport')?.getBoundingClientRect()
    const frame = svg.closest('.arch-canvas-frame')
    const { width, height } = svg.viewBox.baseVal
    const background = svg.querySelector('rect')?.getBoundingClientRect()
    if (!container || !background || !frame) throw new Error('Expected the authored canvas to fit the viewer.')
    const fits = background.left >= container.left - 1 && background.right <= container.right + 1
      && background.top >= container.top - 1 && background.bottom <= container.bottom + 1
    const labelsFit = [...svg.querySelectorAll('text')].every((label) => {
      const box = label.getBBox()
      return box.width > 0 && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height
    })
    return { fits, labelsFit, paint: getComputedStyle(frame).backgroundColor }
  })
  expect(backgrounds.fits).toBe(true)
  expect(backgrounds.labelsFit).toBe(true)
  const reference = await page.context().newPage()
  try {
    await reference.setViewportSize(viewport)
    // Equal placement at the same scale; no application stylesheet enters the reference page.
    await reference.setContent(`<!doctype html><style>
      body { margin: 0; background: ${backgrounds.paint}; }
      svg { position: absolute; left: ${bounds.x}px; top: ${bounds.y}px; width: ${bounds.width}px; height: ${bounds.height}px; }
    </style>${source}`)
    await reference.screenshot({ path: testInfo.outputPath('platform-standalone.png'), animations: 'disabled' })
    const standalone = await reference.locator('svg').screenshot({ path: testInfo.outputPath('platform-reference-canvas.png'), animations: 'disabled' })
    expect(actual.equals(standalone), 'The unhighlighted application SVG matches independent rendering pixel for pixel').toBe(true)
  } finally { await reference.close() }
}

for (const theme of ['dark', 'light']) {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1280, height: 800 }]) {
    test(`renders ${theme} SVG compositions at ${viewport.width} × ${viewport.height}`, async ({ page, baseURL }, testInfo) => {
      await blockServices(page, baseURL)
      await page.setViewportSize(viewport)
      await page.goto('/architecture')
      if (theme === 'dark') await page.getByRole('button', { name: 'Switch to dark theme' }).click()
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme)
      await expect(page.locator('.arch-gallery-card')).toHaveCount(diagrams.length)
      if (viewport.width === 1440) {
        const thumbPaint = await page.locator('.arch-card-preview img').evaluateAll(async (images: HTMLImageElement[]) => {
          const drawing = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
          if (!drawing) throw new Error('Expected a canvas to inspect the gallery thumbnail pixels.')
          return Promise.all(images.map(async (image) => {
            await image.decode()
            drawing.clearRect(0, 0, drawing.canvas.width, drawing.canvas.height)
            drawing.drawImage(image, 0, 0)
            return [...drawing.getImageData(8, 8, 1, 1).data]
          }))
        })
        expect(thumbPaint).toEqual(diagrams.map(({ id }) =>
          theme === 'light' ? id === platformOverviewId ? [247, 249, 252, 255] : [255, 255, 255, 255] : [8, 15, 30, 255]))
      }
      await page.screenshot({ path: testInfo.outputPath('gallery.png'), fullPage: true })
      await page.getByRole('link', { name: /Explore Platform Architecture$/ }).click()
      const scales: number[] = []
      for (const [index, diagram] of diagrams.entries()) {
        await expect(page).toHaveURL(`/architecture/${diagram.id}`)
        await expect(page.getByRole('heading', { name: diagram.title, exact: true })).toBeVisible()
        const canvas = page.locator('[data-architecture-scene]')
        await expect(canvas.locator('[role="button"]').first()).toBeVisible()
        await page.mouse.move(0, 0)
        expect(await sourceMatches(page, diagram.id, theme === 'light'), `${diagram.id} authored SVG geometry and palette`).toBe(true)
        const platform = diagram.id === platformOverviewId
        const lightFill = platform ? 'rgb(247, 249, 252)' : 'rgb(255, 255, 255)'
        await expect(canvas.locator(':scope > rect').first()).toHaveCSS('fill', theme === 'light' ? lightFill : 'rgb(8, 15, 30)')
        if (!platform && diagram.id !== 'microsoft-ecosystem') scales.push(await canvas.evaluate((svg: SVGSVGElement) => svg.getScreenCTM()?.a ?? 0))
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
        const { filename, source } = await authoredAsset(diagram.id, theme === 'light')
        const shot = platform ? `${filename.slice(0, -4)}.png` : `${filename.slice(0, -4)}-${theme}.png`
        await page.screenshot({ path: testInfo.outputPath(shot), fullPage: !platform, animations: 'disabled' })
        if (platform) await compareStandalonePlatform(page, source, testInfo)
        else if (viewport.width === 1440) {
          await expect.soft(canvas).toHaveScreenshot(shot, { animations: 'disabled', threshold: 0.3, maxDiffPixelRatio: 0.012 })
        }
        if (index < diagrams.length - 1) await page.getByRole('link', { name: 'Next diagram' }).click()
      }
      expect(Math.max(...scales) / Math.min(...scales)).toBeLessThan(1.1)
    })
  }
}

for (const viewport of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
  test(`fits gallery navigation and service drawer at ${viewport.width}px`, async ({ page, baseURL }, testInfo) => {
    await blockServices(page, baseURL)
    await page.setViewportSize(viewport)
    await page.goto('/architecture')
    await page.getByRole('link', { name: '05 — Fabric & OneLake' }).click()
    await page.getByText('Browse diagram services', { exact: true }).click()
    await page.getByRole('button', { name: /^OneLake Unified logical data lake/ }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
    await page.screenshot({ path: testInfo.outputPath('mobile-tablet-drawer.png') })
  })
}
