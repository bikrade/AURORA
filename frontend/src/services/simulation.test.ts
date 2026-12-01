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

  it('keeps new scenarios, approval paths and stock movements separate', async () => {
    const surge = await api.start('demand-surge')
    const count = await api.start('stock-discrepancy')
    vi.advanceTimersByTime(4250)

    const demandDetail = await api.incident(surge.id)
    expect(demandDetail).toMatchObject({
      status: 'AWAITING_APPROVAL',
      proposal: { product_id: 2, quantity: 700, total_cents: 1470000 },
      analysis: { at_risk_cents: 3150000, recommended_quote_id: 5 },
    })
    const slowerQuote = demandDetail.analysis.options.find((quote) => quote.lead_days === 4)
    expect(slowerQuote).toMatchObject({ total_cents: 1260000, lost_revenue_cents: 1260000, business_cost_cents: 2520000 })
    const countDetail = await api.incident(count.id)
    expect(countDetail).toMatchObject({
      status: 'APPROVED',
      proposal: { product_id: 3, quantity: 96, total_cents: 240000 },
      analysis: { at_risk_cents: 336000, recommended_quote_id: 8 },
    })
    const executions = await api.executions()
    for (const incident of [surge, count]) {
      expect(executions.filter((run) => run.incident_id === incident.id).map((run) => run.agent_id).sort())
        .toEqual(['chief-operating', 'finance', 'procurement', 'supply-chain'])
    }

    const approvals = await api.approvals()
    expect(approvals).toHaveLength(1)
    const [managerApproval] = approvals
    expect(managerApproval).toMatchObject({ required_role: 'Manager Approver', proposal: { incident_id: surge.id } })
    if (!countDetail.proposal) throw new Error('Expected the stock discrepancy to have a policy-approved proposal.')
    await api.execute(countDetail.proposal.id)
    await expect(api.execute(managerApproval.proposal_id)).rejects.toThrow('current approval')
    await api.decide(managerApproval, 'APPROVED')
    await api.execute(managerApproval.proposal_id)
    expect((await api.incident(count.id)).analysis.markets[0].stock).toBe(24)
    expect((await api.incident(surge.id)).analysis.markets.map((market) => market.stock)).toEqual([160, 120])

    await api.receive(count.id)
    await api.receive(surge.id)
    await api.receive(surge.id)
    expect((await api.incident(surge.id)).analysis.markets).toMatchObject([
      { country: 'Thailand', stock: 560, coverage_days: '7.00' },
      { country: 'Indonesia', stock: 420, coverage_days: '7.00' },
    ])
    for (const [warehouse_id, product_id, quantity] of [[4, 2, 560], [3, 2, 420], [6, 3, 120]]) {
      const { items } = await api.enterprise('inventory', new URLSearchParams({ q: String(quantity) }))
      expect(items).toContainEqual(expect.objectContaining({ warehouse_id, product_id, quantity }))
    }
    expect((await api.enterprise('budgets', new URLSearchParams())).items[0].reserved_cents).toBe(1710000)
    expect(await api.overview()).toMatchObject({ completed_actions: 2, estimated_protected_cents: 3486000 })
    const { items: events } = await api.enterprise('outbox', new URLSearchParams())
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ incident_id: surge.id, event_type: 'PromotionDemandSurgeDetected' }),
      expect.objectContaining({ incident_id: count.id, event_type: 'WarehouseStockDiscrepancyDetected' }),
    ]))
  })

  it('resumes saved supplier disruptions that predate the scenario picker', async () => {
    const incident = await api.start()
    const saved = localStorage.getItem('aurora-simulation-v1')
    if (!saved) throw new Error('Expected the simulation to persist its checkpoint.')
    const legacy = JSON.parse(saved) as {
      incidents: { scenario_id?: string }[]
      runs: { tool_failure?: boolean }[]
      received_units?: number
    }
    delete legacy.incidents[0].scenario_id
    delete legacy.runs[0].tool_failure
    legacy.received_units = 0
    localStorage.setItem('aurora-simulation-v1', JSON.stringify(legacy))

    vi.advanceTimersByTime(4250)
    expect(await api.incident(incident.id)).toMatchObject({
      status: 'AWAITING_APPROVAL', proposal: { product_id: 1, total_cents: 4200000 },
    })
    expect((await api.approvals())[0].required_role).toBe('Executive Approver')
  })

  it('exposes controlled tool failure without creating an approval or order', async () => {
    await api.injectSimulatedFailure(true)
    const incident = await api.start('stock-discrepancy')
    await api.injectSimulatedFailure(false)
    vi.advanceTimersByTime(5000)
    const failed = await api.incident(incident.id)
    expect(failed.status).toBe('FAILED')
    expect(failed.workflow?.error).toContain('Injected simulated inventory tool failure')
    await expect(api.propose(incident.id, 8)).rejects.toThrow('workflow is terminal')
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
