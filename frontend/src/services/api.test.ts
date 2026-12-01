import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError } from './api'
import { setDataMode } from './data-source'

beforeEach(() => setDataMode('connected'))
afterEach(() => vi.unstubAllGlobals())

describe('transaction client', () => {
  it('does not send simulation-only scenario requests to a connected backend', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    await expect(api.start('demand-surge')).rejects.toThrow('only available in Simulation mode')
    await expect(api.start('stock-discrepancy')).rejects.toThrow('only available in Simulation mode')
    await expect(api.start('supplier-disruption', 'L4')).rejects.toThrow('only available in Simulation mode')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('submits the exact approval digest and decision', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'APPROVED' }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    await api.decide({
      id: 'approval-1', proposal_id: 'p-1', digest: 'exact-parameters', required_role: 'Executive Approver',
      status: 'PENDING', expires_at: '', decided_by: null, supplier: '', incident_title: '',
      proposal: { id: 'p-1', incident_id: '', quote_id: 1, supplier_id: 2, product_id: 1, quantity: 1100, total_cents: 4200000, digest: 'exact-parameters', status: '', origin: 'human' },
    }, 'APPROVED')
    expect(fetch.mock.calls[0][0]).toBe('/api/approvals/approval-1/decision')
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ decision: 'APPROVED', digest: 'exact-parameters' })
  })

  it('surfaces server policy denials rather than success-shaped defaults', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'A current, bound human approval is required.' }), { status: 409 })))
    await expect(api.execute('p-1')).rejects.toEqual(new ApiError('A current, bound human approval is required.', 409))
  })

  it('offers failover when a static host has no backend, but not for a missing business record', async () => {
    const listener = vi.fn()
    window.addEventListener('aurora:connection-failed', listener)
    try {
      vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response('{}', { status: 404 }))))
      await expect(api.incident('missing')).rejects.toBeInstanceOf(ApiError)
      expect(listener).not.toHaveBeenCalled()
      await expect(api.health()).rejects.toThrow('backend health endpoint is missing')
      expect(listener).toHaveBeenCalledOnce()
    } finally { window.removeEventListener('aurora:connection-failed', listener) }
  })
})
