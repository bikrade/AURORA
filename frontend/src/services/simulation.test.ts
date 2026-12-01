import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './api'
import { setDataMode } from './data-source'
import { resetSimulation } from './simulation'

beforeEach(() => {
  localStorage.clear()
  setDataMode('simulation')
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-01T08:00:00Z'))
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('self-contained simulation', () => {
  it('runs four stub roles, pauses for approval and recovers without any network service', async () => {
    const fetch = vi.fn(() => { throw new Error('No network is available') })
    vi.stubGlobal('fetch', fetch)
    const incident = await api.start()
    expect(incident.status).toBe('DETECTED')
    vi.advanceTimersByTime(5000)
    const assessed = await api.incident(incident.id)
    expect(assessed.status).toBe('AWAITING_APPROVAL')
    expect(await api.executions()).toHaveLength(4)
    expect(assessed.proposal?.origin).toBe('simulation')
    const [approval] = await api.approvals()
    await expect(api.execute(approval.proposal_id)).rejects.toThrow('current approval')
    await api.decide(approval, 'APPROVED')
    await expect(api.decide(approval, 'APPROVED')).rejects.toThrow('already decided')
    await api.execute(approval.proposal_id)
    await api.execute(approval.proposal_id)
    const budget = await api.enterprise('budgets', new URLSearchParams())
    expect(budget.items[0].reserved_cents).toBe(4200000)
    await api.receive(incident.id)
    await api.receive(incident.id)
    const recovered = await api.incident(incident.id)
    expect(recovered.status).toBe('RESOLVED')
    expect(recovered.analysis.markets[0].stock).toBe(700)
    const inventory = await api.enterprise('inventory', new URLSearchParams('q=700'))
    expect(inventory.items.filter((row) => row.product_id === 1).map((row) => row.quantity)).toEqual([700, 700])
    expect((await api.overview()).completed_actions).toBe(1)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('persists awaiting approval and rejects expired approval after a restart', async () => {
    const incident = await api.start()
    vi.advanceTimersByTime(5000)
    await api.incident(incident.id)
    setDataMode('connected')
    setDataMode('simulation')
    expect((await api.incident(incident.id)).status).toBe('AWAITING_APPROVAL')
    const [approval] = await api.approvals()
    vi.advanceTimersByTime(31 * 60000)
    await expect(api.decide(approval, 'APPROVED')).rejects.toThrow('expired')
  })

  it('exposes controlled tool failure without creating an approval or order', async () => {
    await api.injectSimulatedFailure(true)
    const incident = await api.start()
    vi.advanceTimersByTime(5000)
    const failed = await api.incident(incident.id)
    expect(failed.status).toBe('FAILED')
    expect(failed.workflow?.error).toContain('Injected simulated inventory tool failure')
    await expect(api.propose(incident.id, 1)).rejects.toThrow('workflow is terminal')
    expect(await api.approvals()).toHaveLength(0)
    expect((await api.overview()).completed_actions).toBe(0)
    resetSimulation()
    expect(await api.incidents()).toHaveLength(0)
    expect((await api.simulationControls()).tool_failure).toBe(false)
  })

  it('reports corrupt saved state instead of hiding data loss behind a fresh default', async () => {
    localStorage.setItem('aurora-simulation-v1', '{invalid')
    await expect(api.overview()).rejects.toThrow('Saved simulation data is invalid')
    resetSimulation()
    expect((await api.overview()).completed_actions).toBe(0)
  })
})
