import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi } from './api'
import { resetSimulation } from './simulation'
import { simulationIndustries, simulationIndustryIds } from './simulation-industries'
import { simulationScenarioIds } from './simulation-scenarios'

const api = createApi({ mode: 'simulation', industry: 'retail' })
beforeEach(() => {
  localStorage.clear()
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
    expect(await api.incident(incident.id)).toMatchObject({ status: 'MONITORING', order: { status: 'ORDERED' } })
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
    const restored = createApi({ mode: 'simulation', industry: 'retail' })
    expect((await restored.incident(incident.id)).status).toBe('AWAITING_APPROVAL')
    const [approval] = await restored.approvals()
    vi.advanceTimersByTime(31 * 60000)
    await expect(restored.decide(approval, 'APPROVED')).rejects.toThrow('expired')
  })

  it('keeps new scenarios, approval paths and stock movements separate', async () => {
    const surge = await api.start('demand-surge', 'L3')
    const count = await api.start('stock-discrepancy', 'L4')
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
      status: 'MONITORING',
      proposal: { product_id: 3, quantity: 96, total_cents: 240000, status: 'EXECUTED' },
      order: { status: 'ORDERED' },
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
    await expect(api.execute(managerApproval.proposal_id)).rejects.toThrow('current approval')
    await api.decide(managerApproval, 'APPROVED')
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

  it.each([
    { scenario: 'supplier-disruption', approver: 'Executive Approver', autonomousCents: 0 },
    { scenario: 'demand-surge', approver: 'Manager Approver', autonomousCents: 0 },
    { scenario: 'stock-discrepancy', approver: 'Manager Approver', autonomousCents: 240000 },
  ] as const)('enforces all four levels independently for $scenario', async ({ scenario, approver, autonomousCents }) => {
    const [observe, recommend, approve, autonomous] = await Promise.all(
      (['L1', 'L2', 'L3', 'L4'] as const).map((level) => api.start(scenario, level)),
    )
    await expect(api.propose(recommend.id, 1)).rejects.toThrow('Only the selected autonomy workflow')
    vi.advanceTimersByTime(4250)
    const observed = await api.incident(observe.id)
    expect(observed).toMatchObject({
      autonomy_level: 'L1', status: 'OBSERVED', proposal: null, order: null,
      analysis: { options: [], recommended_quote_id: null },
    })
    expect(observed.timeline).toContainEqual(expect.objectContaining({ message: expect.stringContaining('Recent sales monitor') }))
    const suggested = await api.incident(recommend.id)
    expect(suggested).toMatchObject({ autonomy_level: 'L2', status: 'RECOMMENDED', proposal: null, order: null })
    expect(suggested.analysis.recommended_quote_id).not.toBeNull()
    await expect(api.receive(recommend.id)).rejects.toThrow('before recording delivery')

    expect(await api.incident(approve.id)).toMatchObject({ autonomy_level: 'L3', status: 'AWAITING_APPROVAL', order: null })
    const approvals = await api.approvals()
    expect(approvals).toHaveLength(1)
    expect(approvals[0]).toMatchObject({ required_role: approver, proposal: { incident_id: approve.id } })
    await api.decide(approvals[0], 'REJECTED')
    expect(await api.incident(approve.id)).toMatchObject({ status: 'REJECTED', order: null })

    const auto = await api.incident(autonomous.id)
    if (autonomousCents) {
      expect(auto).toMatchObject({ autonomy_level: 'L4', status: 'MONITORING', order: { status: 'ORDERED', total_cents: autonomousCents } })
    } else {
      expect(auto).toMatchObject({ autonomy_level: 'L4', status: 'LIMIT_BLOCKED', proposal: null, order: null })
    }
    expect((await api.enterprise('budgets', new URLSearchParams())).items[0].reserved_cents).toBe(autonomousCents)
  })

  it('does not place an autonomous purchase when there is too little budget', async () => {
    for (const scenario of ['supplier-disruption', 'supplier-disruption', 'supplier-disruption', 'supplier-disruption', 'demand-surge', 'demand-surge'] as const) {
      await api.start(scenario, 'L3')
      vi.advanceTimersByTime(4250)
      const [approval] = await api.approvals()
      await api.decide(approval, 'APPROVED')
    }
    const allowed = await api.start('stock-discrepancy', 'L4')
    const blocked = await api.start('stock-discrepancy', 'L4')
    vi.advanceTimersByTime(4250)
    expect(await api.incident(allowed.id)).toMatchObject({ status: 'MONITORING', order: { total_cents: 240000 } })
    const denied = await api.incident(blocked.id)
    expect(denied).toMatchObject({ status: 'REJECTED', order: null })
    expect(denied.timeline).toContainEqual(expect.objectContaining({ message: expect.stringContaining('exceeds the remaining $200 budget') }))
    expect((await api.enterprise('budgets', new URLSearchParams())).items[0].reserved_cents).toBe(19980000)
    expect(await api.approvals()).toHaveLength(6)
  })

  it('resumes saved supplier disruptions that predate the scenario picker', async () => {
    const incident = await api.start()
    const saved = localStorage.getItem('aurora-simulation-v1')
    if (!saved) throw new Error('Expected the simulation to persist its checkpoint.')
    const legacy = JSON.parse(saved) as {
      industry_id?: string
      incidents: { scenario_id?: string; autonomy_level?: string }[]
      runs: { tool_failure?: boolean }[]
      received_units?: number
    }
    delete legacy.industry_id
    delete legacy.incidents[0].scenario_id
    delete legacy.incidents[0].autonomy_level
    delete legacy.runs[0].tool_failure
    legacy.received_units = 0
    localStorage.setItem('aurora-simulation-v1', JSON.stringify(legacy))

    vi.advanceTimersByTime(4250)
    expect(await api.incident(incident.id)).toMatchObject({
      status: 'AWAITING_APPROVAL', proposal: { product_id: 1, total_cents: 4200000 },
    })
    const [approval] = await api.approvals()
    expect(approval.required_role).toBe('Executive Approver')
    await api.decide(approval, 'APPROVED')
    expect(await api.incident(incident.id)).toMatchObject({ status: 'APPROVED', order: null })
    await api.execute(approval.proposal_id)
    expect(await api.incident(incident.id)).toMatchObject({ status: 'MONITORING', order: { status: 'ORDERED' } })
  })

  it('exposes controlled tool failure without creating an approval or order', async () => {
    await api.injectSimulatedFailure(true)
    const incident = await api.start('stock-discrepancy', 'L4')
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

  it('restores pristine inventory, budgets, activity and controls without touching other storage', async () => {
    localStorage.setItem('unrelated-preference', 'keep')
    const stockFilter = new URLSearchParams({ q: '2503' })
    const originalStock = await api.enterprise('inventory', stockFilter)
    expect(originalStock.items[0].quantity).toBe(24)
    const autonomous = await api.start('stock-discrepancy', 'L4')
    const awaiting = await api.start('supplier-disruption', 'L3')
    vi.advanceTimersByTime(4250)
    await api.receive(autonomous.id)
    expect((await api.enterprise('inventory', stockFilter)).items[0].quantity).toBe(120)
    expect(await api.incident(awaiting.id)).toMatchObject({ status: 'AWAITING_APPROVAL' })
    await api.injectSimulatedFailure(true)

    resetSimulation()
    vi.advanceTimersByTime(60000)
    expect(await api.incidents()).toEqual([])
    expect(await api.executions()).toEqual([])
    expect(await api.approvals()).toEqual([])
    expect(await api.overview()).toMatchObject({ completed_actions: 0, pending_approvals: 0, estimated_protected_cents: 0 })
    expect(await api.enterprise('inventory', stockFilter)).toEqual(originalStock)
    expect((await api.enterprise('budgets', new URLSearchParams())).items[0].reserved_cents).toBe(0)
    expect(await api.simulationControls()).toEqual({ tool_failure: false })
    expect(localStorage.getItem('unrelated-preference')).toBe('keep')
  })

  it('reports corrupt saved state instead of hiding data loss behind a fresh default', async () => {
    localStorage.setItem('aurora-simulation-v1', '{invalid')
    await expect(api.overview()).rejects.toThrow('Saved simulation data is invalid')
    resetSimulation()
    expect((await api.overview()).completed_actions).toBe(0)
  })
})

const industryCases = simulationIndustryIds.filter((industry) => industry !== 'retail').flatMap((industry) =>
  simulationScenarioIds.map((scenario) => ({ industry, scenario })))

describe('industry simulation profiles', () => {
  it.each(industryCases)('$industry $scenario runs all four levels with its own inputs', async ({ industry, scenario }) => {
    const workspace = createApi({ mode: 'simulation', industry })
    const definition = simulationIndustries[industry].scenarios[scenario]
    const fetch = vi.fn(() => { throw new Error('Industry simulation must not use a network') })
    vi.stubGlobal('fetch', fetch)
    const [observed, advised, governed, autonomous] = await Promise.all(
      (['L1', 'L2', 'L3', 'L4'] as const).map((level) => workspace.start(scenario, level)),
    )
    vi.advanceTimersByTime(4250)
    const readings = await workspace.incident(observed.id)
    expect(readings).toMatchObject({
      title: definition.title, status: 'OBSERVED', order: null, proposal: null,
      analysis: { product: { name: definition.product.name }, options: [] },
    })
    expect(readings.analysis.at_risk_cents).toBeGreaterThan(0)
    expect(await workspace.incident(advised.id)).toMatchObject({
      status: 'RECOMMENDED', order: null, proposal: null, analysis: { recommended_quote_id: expect.any(Number) },
    })
    expect(await workspace.incident(governed.id)).toMatchObject({ status: 'AWAITING_APPROVAL', order: null })
    const [approval, ...otherApprovals] = await workspace.approvals()
    expect(otherApprovals).toHaveLength(0)
    expect(approval).toMatchObject({
      required_role: scenario === 'supplier-disruption' ? 'Executive Approver' : 'Manager Approver',
      proposal: { incident_id: governed.id, status: 'AWAITING_APPROVAL' },
    })
    const auto = await workspace.incident(autonomous.id)
    if (scenario === 'stock-discrepancy') {
      expect(auto).toMatchObject({ status: 'MONITORING', order: { status: 'ORDERED' } })
      expect(auto.order?.total_cents).toBeLessThanOrEqual(500000)
    } else {
      expect(auto).toMatchObject({ status: 'LIMIT_BLOCKED', order: null, proposal: null })
    }

    await expect(workspace.execute(approval.proposal_id)).rejects.toThrow('current approval')
    await workspace.decide(approval, 'APPROVED')
    const ordered = await workspace.incident(governed.id)
    expect(ordered).toMatchObject({ status: 'MONITORING', order: { status: 'ORDERED' } })
    expect(ordered.analysis.markets.map((market) => market.stock)).toEqual(definition.markets.map((market) => market.stock))
    const reservedBeforeReceipt = await workspace.enterprise('budgets', new URLSearchParams())
    await workspace.receive(governed.id)
    await workspace.receive(governed.id)
    const delivered = await workspace.incident(governed.id)
    expect(delivered).toMatchObject({ status: 'RESOLVED', order: { status: 'RECEIVED' } })
    expect(delivered.analysis.markets.reduce((units, market) => units + market.stock, 0)
      - ordered.analysis.markets.reduce((units, market) => units + market.stock, 0)).toBe(approval.proposal.quantity)
    expect(await workspace.enterprise('budgets', new URLSearchParams())).toEqual(reservedBeforeReceipt)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('scopes runs, approvals, budget, controls and reset to the selected industry', async () => {
    const bank = createApi({ mode: 'simulation', industry: 'banking' })
    const engineering = createApi({ mode: 'simulation', industry: 'engineering' })
    const retailIssue = await api.start('supplier-disruption', 'L3')
    const bankIssue = await bank.start('stock-discrepancy', 'L4')
    const engineeringIssue = await engineering.start('stock-discrepancy', 'L3')
    vi.advanceTimersByTime(4250)
    await bank.receive(bankIssue.id)
    await bank.injectSimulatedFailure(true)

    await expect(engineering.incident(bankIssue.id)).rejects.toThrow('not found')
    expect((await bank.incidents()).map(({ id }) => id)).toEqual([bankIssue.id])
    expect((await engineering.incidents()).map(({ id }) => id)).toEqual([engineeringIssue.id])
    expect((await api.incidents()).map(({ id }) => id)).toEqual([retailIssue.id])
    expect(await bank.overview()).toMatchObject({ completed_actions: 1, pending_approvals: 0 })
    expect(await engineering.overview()).toMatchObject({ completed_actions: 0, pending_approvals: 1 })
    expect(await engineering.simulationControls()).toEqual({ tool_failure: false })
    expect((await bank.enterprise('inventory', new URLSearchParams({ q: 'Evidence validation checks' }))).items)
      .toContainEqual(expect.objectContaining({ site: 'Philippines Compliance Services', quantity: 60 }))

    resetSimulation('banking')
    expect(await bank.incidents()).toEqual([])
    expect(await bank.simulationControls()).toEqual({ tool_failure: false })
    expect((await bank.enterprise('budgets', new URLSearchParams())).items[0].reserved_cents).toBe(0)
    expect((await bank.enterprise('inventory', new URLSearchParams({ q: 'Evidence validation checks' }))).items)
      .toContainEqual(expect.objectContaining({ site: 'Philippines Compliance Services', quantity: 12 }))
    expect(await engineering.approvals()).toHaveLength(1)
    expect(await api.approvals()).toHaveLength(1)
  })
})
