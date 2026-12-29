import { describe, expect, it, vi } from 'vitest'
import { createApi, RequestError } from '../../src/api'
import type { AutonomyLevel } from '../../src/contracts/api'
import { approval, eventId, incident } from '../fixtures/records'

const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
const command = (level: AutonomyLevel) => ({ industryId: 'retail', scenarioId: 'supplier-disruption', eventId, level, injectFailure: false, resetBaseline: true })

describe('authenticated same-origin requests', () => {
  it('sends an explicit event and autonomy once with a bearer token, never cookies or a browser role', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json(incident))
    const api = createApi(async () => 'unit-test-token', transport)
    await api.start({ industryId: 'banking', scenarioId: 'demand-surge', eventId, level: 'L4', injectFailure: false, resetBaseline: true })
    expect(transport).toHaveBeenCalledTimes(1)
    const [url, options] = transport.mock.calls[0]
    expect(url).toBe('/api/connected/scenarios/banking/demand-surge')
    expect(options).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error', headers: { Authorization: 'Bearer unit-test-token' } })
    expect(JSON.parse(String(options?.body))).toEqual({ event_id: eventId, autonomy_level: 'L4', inject_failure: false, reset_baseline: true })
    expect(JSON.stringify(options?.headers)).not.toMatch(/role|secret/i)
  })

  it.each([
    ['a lost response', () => Promise.reject(new TypeError('Network unavailable'))],
    ['a server error', () => Promise.resolve(json({ detail: 'not exposed' }, 503))],
    ['a malformed successful response', () => Promise.resolve(json({ id: 12 }))],
    ['a non-JSON success', () => Promise.resolve(new Response('<html>proxy</html>', { status: 200 }))],
  ])('retains uncertainty without replay after %s', async (_name, response) => {
    const transport = vi.fn<typeof fetch>().mockImplementation(response)
    const api = createApi(async () => 'unit-test-token', transport)
    const error = await api.start(command('L3')).catch((value: unknown) => value)
    expect(error).toBeInstanceOf(RequestError)
    expect(error).toMatchObject({ uncertain: true })
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('does not send a command if token acquisition fails', async () => {
    const transport = vi.fn<typeof fetch>()
    const api = createApi(async () => { throw new Error('Interaction required') }, transport)
    await expect(api.start(command('L1'))).rejects.toMatchObject({ uncertain: false })
    expect(transport).not.toHaveBeenCalled()
  })

  it('reports server authorization refusal, not client-granted privileges', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json({ detail: '<raw exception>' }, 403))
    await expect(createApi(async () => 'test', transport).start(command('L3'))).rejects.toMatchObject({ uncertain: false, status: 403 })
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('does not replace invalid reads with synthetic data', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json({ not: 'an incident list' }))
    await expect(createApi(async () => 'test', transport).incidents(new AbortController().signal)).rejects.toMatchObject({ uncertain: false })
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('accepts the existing bare decision response without requiring GET-only proposal enrichment', async () => {
    const response = {
      id: approval.id, proposal_id: approval.proposal.id, digest: approval.digest,
      required_role: approval.required_role, status: 'APPROVED', expires_at: approval.expires_at,
    }
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json(response))
    await expect(createApi(async () => 'test', transport).decide(approval.id, 'APPROVED', approval.digest)).resolves.toEqual(response)
    expect(transport).toHaveBeenCalledTimes(1)
  })

  it('does not confirm a decision response with a different server binding or outcome', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(json({ ...approval, status: 'REJECTED' }))
    await expect(createApi(async () => 'test', transport).decide(approval.id, 'APPROVED', approval.digest)).rejects.toMatchObject({ uncertain: true })
    expect(transport).toHaveBeenCalledTimes(1)
  })
})
