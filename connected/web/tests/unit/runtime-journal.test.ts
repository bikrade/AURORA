import { describe, expect, it, vi } from 'vitest'
import { parseRuntimeConfig, readRuntimeConfig } from '../../src/contracts/runtime'
import { parseApproval, parseExecution } from '../../src/contracts/api'
import { readCommandReference, saveCommandReference } from '../../src/journal'
import { boundedReadInterval } from '../../src/polling'
import { approval, eventId, runtimeConfig } from '../fixtures/records'

describe('runtime and command safety', () => {
  it.each([
    { ...runtimeConfig, tenantId: 'common' },
    { ...runtimeConfig, clientId: '00000000-0000-0000-0000-000000000000' },
    { ...runtimeConfig, scope: 'https://evil.invalid/token' },
    { ...runtimeConfig, revision: 'ca-connected--valid\nbad' },
    { ...runtimeConfig, environment: 'simulation' },
  ])('refuses invalid public runtime configuration %#', (config) => {
    expect(() => parseRuntimeConfig(config)).toThrow()
  })

  it('shows missing configuration as unavailable rather than a local sign-in', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })))
    await expect(readRuntimeConfig()).rejects.toThrow('Sign-in unavailable')
  })

  it('restores a pending command as uncertain after reload, without storing payloads or tokens', () => {
    expect(saveCommandReference({ id: eventId, kind: 'start', reference: eventId, event_id: eventId, target_status: null, phase: 'pending' })).toBe(true)
    expect(readCommandReference()).toMatchObject({ event_id: eventId, reference: eventId, phase: 'uncertain' })
    expect(sessionStorage.getItem('aurora.connected.command-reference.v1')).not.toMatch(/token|digest|total_cents/)
    saveCommandReference(null)
    expect(readCommandReference()).toBeNull()
  })

  it('does not silently discard a corrupt outstanding command reference', () => {
    sessionStorage.setItem('aurora.connected.command-reference.v1', '{invalid')
    expect(readCommandReference()).toMatchObject({ phase: 'uncertain', reference: 'unreadable-session-reference' })
  })

  it('bounds read polling and stops on a dependency error', () => {
    expect(boundedReadInterval({ state: { dataUpdateCount: 1, errorUpdateCount: 0 } })).toBe(5000)
    expect(boundedReadInterval({ state: { dataUpdateCount: 12, errorUpdateCount: 0 } })).toBe(false)
    expect(boundedReadInterval({ state: { dataUpdateCount: 1, errorUpdateCount: 1 } })).toBe(false)
  })

  it('rejects mismatched approval bindings and unsafe monetary values', () => {
    expect(() => parseApproval({ ...approval, digest: 'c'.repeat(64) })).toThrow()
    expect(() => parseApproval({ ...approval, proposal: { ...approval.proposal, total_cents: 42.5 } })).toThrow()
    expect(() => parseApproval({ ...approval, proposal: { ...approval.proposal, total_cents: -1 } })).toThrow()
  })

  it('only exposes allowlisted recorded telemetry, never arbitrary reasoning payloads', () => {
    const parsed = parseExecution({
      id: eventId, incident_id: eventId, agent_id: 'finance', status: 'COMPLETED', model: 'recorded-model',
      created_at: '2026-12-02T09:00:00Z',
      result: { private_reasoning: 'must not render', telemetry: { response_id: 'response-1', duration_ms: 123, usage: { input_token_count: 21, output_token_count: 9 } } },
    })
    expect(parsed).toMatchObject({ duration_ms: 123, input_tokens: 21, output_tokens: 9, response_id: 'response-1', summary: null })
    expect(JSON.stringify(parsed)).not.toContain('must not render')
  })
})
