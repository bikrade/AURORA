import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { parseRuntimeConfig } from '../../src/contracts/runtime'
import { match, object } from '../../src/contracts/validate'

interface Activation {
  origin: string
  commit: string
  build_id: string
  serving_revisions: { frontend: string }
}

const path = process.env.AURORA_CLOUD_ACTIVATION_FILE
if (!path) throw new Error('A real Connected activation receipt is required.')
const activation = JSON.parse(readFileSync(path, 'utf8')) as Activation

test('real Connected origin serves the exact artifact and refuses anonymous operations', async ({ page, request }, info) => {
  const buildResponse = await request.get('/build.json')
  expect(buildResponse.ok()).toBe(true)
  const build = object(await buildResponse.json())
  const version = match(build.version, /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/, 40)
  expect(build.schema_version).toBe(1)
  expect(build.environment).toBe('connected')
  expect(build.commit).toBe(activation.commit)
  expect(build.build_id).toBe(activation.build_id)
  expect(build.verification).toBe('github-actions')

  const runtimeResponse = await request.get('/runtime.json')
  expect(runtimeResponse.ok()).toBe(true)
  const runtime = parseRuntimeConfig(await runtimeResponse.json())
  expect(runtime.revision).toBe(activation.serving_revisions.frontend)
  const admission = await request.get('/api/connected/admission')
  expect(admission.ok()).toBe(true)
  expect(await admission.json()).toEqual({ schema_version: 1, admission: 'open' })
  expect((await request.get('/api/me')).status()).toBe(401)
  expect((await request.get('/api/connected/runtime')).status()).toBe(401)

  const githubRequests: string[] = []
  page.on('request', (entry) => {
    if (new URL(entry.url()).hostname === 'api.github.com') githubRequests.push(entry.url())
  })
  await page.goto('/')
  await expect(page).toHaveURL(`${activation.origin}/`)
  if (info.project.name === 'mobile-dark') {
    await page.getByRole('button', { name: 'Switch to dark theme' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  }
  const badge = page.getByRole('button', { name: /Connected · v/ })
  await expect(badge).toContainText(`v${version}`)
  await expect(badge).toContainText(activation.commit.slice(0, 7))
  await badge.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Release information' })
  await expect(dialog.getByRole('heading', { name: 'Current deployment' })).toBeVisible()
  await expect(dialog.getByRole('heading', { name: 'Version history' })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Close release information' })).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(badge).toBeFocused()
  expect(githubRequests).toEqual([])
})
