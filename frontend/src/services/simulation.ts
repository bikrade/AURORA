import type { AgentExecution, Approval, IncidentDetail, Overview, Page, Proposal } from './api'

const STORAGE_KEY = 'aurora-simulation-v1'
const VERSION = 1
const STEP_MS = 850
const countries = ['Singapore', 'Malaysia', 'Indonesia', 'Thailand', 'Vietnam', 'Philippines']
const codes = ['SG', 'MY', 'ID', 'TH', 'VN', 'PH']
const categories = ['Electronics', 'Home & Living', 'Personal Care', 'Grocery', 'Lifestyle']
const suppliers = ['Mekong Manufacturing', 'Straits Supply Partners', 'Siam Distribution Group', 'Nusantara Wholesale']
const roleIds = ['chief-operating', 'supply-chain', 'procurement', 'finance']

interface SimulationState {
  version: 1
  incidents: IncidentDetail[]
  approvals: Approval[]
  executions: AgentExecution[]
  runs: { incident_id: string; started_at: number; completed_steps: number }[]
  budget_reserved_cents: number
  received_units: number
  controls: { tool_failure: boolean }
}

export class SimulationError extends Error {
  constructor(message: string) { super(message); this.name = 'SimulationError' }
}

function freshState(): SimulationState {
  return { version: VERSION, incidents: [], approvals: [], executions: [], runs: [], budget_reserved_cents: 0, received_units: 0, controls: { tool_failure: false } }
}

function load(): SimulationState {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return freshState()
  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new SimulationError('Saved simulation data is invalid. Reset the isolated simulation from the startup screen.') }
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== VERSION ||
      !('incidents' in value) || !Array.isArray(value.incidents) ||
      !('approvals' in value) || !Array.isArray(value.approvals) ||
      !('executions' in value) || !Array.isArray(value.executions) ||
      !('runs' in value) || !Array.isArray(value.runs) ||
      !('budget_reserved_cents' in value) || typeof value.budget_reserved_cents !== 'number' ||
      !('received_units' in value) || typeof value.received_units !== 'number' ||
      !('controls' in value) || !value.controls || typeof value.controls !== 'object' ||
      !('tool_failure' in value.controls) || typeof value.controls.tool_failure !== 'boolean') {
    throw new SimulationError('Saved simulation version is incompatible. Reset the isolated simulation.')
  }
  // Only application-owned simulation records are stored here; no credentials or real data.
  return value as SimulationState
}

function save(state: SimulationState): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }
  catch { throw new SimulationError('Browser storage is unavailable or full. Enable local storage to preserve this demo.') }
}

export function resetSimulation(): void {
  localStorage.removeItem(STORAGE_KEY)
}

function addLog(incident: IncidentDetail, actor: string, kind: string, message: string, date = new Date().toISOString()) {
  incident.timeline.push({ id: crypto.randomUUID(), actor, kind, message, created_at: date })
}

function options() {
  return [
    { quote_id: 1, supplier_id: 2, supplier: suppliers[1], country: 'Malaysia', total_cents: 4200000, lead_days: 2, reliability_bps: 9800, lost_revenue_cents: 0, business_cost_cents: 4200000, eligible: true, quantity: 1100 },
    { quote_id: 2, supplier_id: 3, supplier: suppliers[2], country: 'Thailand', total_cents: 3800000, lead_days: 5, reliability_bps: 9600, lost_revenue_cents: 2400000, business_cost_cents: 6200000, eligible: true, quantity: 1100 },
    { quote_id: 3, supplier_id: 4, supplier: suppliers[3], country: 'Indonesia', total_cents: 3500000, lead_days: 8, reliability_bps: 9200, lost_revenue_cents: 6000000, business_cost_cents: 9500000, eligible: true, quantity: 1100 },
    { quote_id: 4, supplier_id: 50, supplier: 'Restricted Test Supplier', country: 'Philippines', total_cents: 3000000, lead_days: 2, reliability_bps: 8000, lost_revenue_cents: 0, business_cost_cents: 3000000, eligible: false, quantity: 1100 },
  ]
}

function newIncident(): IncidentDetail {
  const now = new Date().toISOString()
  const eventId = crypto.randomUUID()
  return {
    id: crypto.randomUUID(), event_id: eventId, title: 'Vietnam supplier disruption', product_id: 1,
    disruption_days: 14, status: 'DETECTED', created_at: now, summary: '',
    analysis: {
      product: { id: 1, name: 'Aurora Smart Air Purifier', sku: 'AUR-0001' },
      markets: [0, 1].map((index) => ({ country_id: index + 1, country: countries[index], code: codes[index], stock: 150, daily_demand: 50, coverage_days: '3.00' })),
      options: options(), recommended_quote_id: 1, at_risk_cents: 13200000,
      methodology: 'Simulated procurement cost + forecast lost revenue. Fixed scenario stubs; not actual enterprise evidence.',
    },
    proposal: null, order: null, workflow: { state: 'DETECTED', version: 0, error: '' }, timeline: [],
  }
}

function transition(incident: IncidentDetail, state: string): void {
  incident.status = state
  if (incident.workflow) { incident.workflow.state = state; incident.workflow.version++ }
}

function createProposal(state: SimulationState, incident: IncidentDetail, quoteId: number, origin: string): Proposal {
  if (['FAILED', 'REJECTED', 'CANCELLED', 'RESOLVED'].includes(incident.status)) throw new SimulationError('This simulated workflow is terminal. Start a new scenario.')
  if (incident.proposal) throw new SimulationError('This incident already has a proposal.')
  const quote = incident.analysis.options.find((item) => item.quote_id === quoteId)
  if (!quote) throw new SimulationError('Quotation not found.')
  const denied = !quote.eligible || quote.total_cents > 20000000 - state.budget_reserved_cents
  const proposal: Proposal = {
    id: crypto.randomUUID(), incident_id: incident.id, quote_id: quote.quote_id,
    supplier_id: quote.supplier_id, product_id: 1, quantity: quote.quantity,
    total_cents: quote.total_cents, digest: crypto.randomUUID().replaceAll('-', '').repeat(2),
    status: denied ? 'DENIED' : quote.total_cents > 500000 ? 'AWAITING_APPROVAL' : 'APPROVED', origin,
  }
  incident.proposal = proposal
  transition(incident, denied ? 'REJECTED' : proposal.status)
  addLog(incident, origin === 'simulation' ? 'Simulated Chief Operating Agent' : 'Demo operator', origin === 'simulation' ? 'agent' : 'human', `SIMULATED: proposed ${quote.quantity} units from ${quote.supplier} for USD ${quote.total_cents / 100}.`)
  addLog(incident, 'Simulated policy engine', 'policy', denied ? 'DENIED: supplier eligibility or available budget failed.' : 'APPROVAL_REQUIRED: EXECUTIVE_25000. Single-use approval, exact scenario parameters.')
  if (!denied && quote.total_cents > 500000) {
    state.approvals.unshift({
      id: crypto.randomUUID(), proposal_id: proposal.id, digest: proposal.digest,
      required_role: quote.total_cents > 2500000 ? 'Executive Approver' : 'Manager Approver',
      status: 'PENDING', expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
      decided_by: null, proposal, supplier: quote.supplier, incident_title: incident.title,
    })
  }
  return proposal
}

function advance(state: SimulationState): void {
  for (const run of state.runs) {
    const incident = state.incidents.find((item) => item.id === run.incident_id)
    if (!incident || ['FAILED', 'CANCELLED', 'REJECTED'].includes(incident.status)) continue
    const due = Math.min(5, Math.floor((Date.now() - run.started_at) / STEP_MS))
    while (run.completed_steps < due) {
      const step = run.completed_steps++
      const time = new Date(run.started_at + (step + 1) * STEP_MS).toISOString()
      if (state.controls.tool_failure && step === 1) {
        transition(incident, 'FAILED')
        if (incident.workflow) incident.workflow.error = 'Injected simulated inventory tool failure. Retry the scenario after disabling failure injection.'
        addLog(incident, 'Simulated Supply Chain Agent', 'system', 'SIMULATED TOOL FAILURE: inventory adapter unavailable. Workflow stopped without creating a transaction.', time)
        break
      }
      if (step < 4) {
        const role = roleIds[step]
        const summaries = [
          'Bounded response plan: assess stock, compare eligible suppliers, evaluate financial impact, request executive approval.',
          'Inventory tool stub: Singapore 150 units, Malaysia 150 units; demand 50/day per market. Three days of cover; 1,100-unit replenishment required.',
          'Supplier tool stubs: Malaysia $42,000 / 2 days, Thailand $38,000 / 5 days, Indonesia $35,000 / 8 days. Restricted supplier excluded.',
          'Finance tool stub: estimated total business cost $42,000 / $62,000 / $95,000. Malaysia minimizes combined procurement and forecast lost revenue.',
        ]
        transition(incident, step < 2 ? 'ASSESSING' : 'PLANNING')
        addLog(incident, `Simulated ${['Chief Operating', 'Supply Chain', 'Procurement', 'Finance'][step]} Agent`, 'agent', `SIMULATED: ${summaries[step]}`, time)
        state.executions.unshift({
          id: crypto.randomUUID(), incident_id: incident.id, agent_id: role, status: 'COMPLETED',
          model: 'simulation-stub (no model call)', created_at: time,
          result: { findings: [summaries[step]], evidence: ['SIM-INVENTORY-1', 'SIM-QUOTES-1-3'], source: 'browser simulation' },
        })
      } else if (!incident.proposal) {
        createProposal(state, incident, 1, 'simulation')
      }
    }
  }
}

function incidentById(state: SimulationState, id: string): IncidentDetail {
  const incident = state.incidents.find((item) => item.id === id)
  if (!incident) throw new SimulationError('Simulation incident not found.')
  return incident
}

function enterprise(state: SimulationState, resource: string, params: URLSearchParams): Page {
  const counts: Record<string, number> = { products: 500, suppliers: 50, warehouses: 6, stores: 30, inventory: 3000, sales: 50000, 'purchase-orders': 2000, budgets: 1, quotes: 4, policies: 10, contracts: 50, audit: 0, outbox: 0 }
  const rows: Record<string, unknown>[] = []
  let total = counts[resource] ?? 0
  const page = Math.max(1, Number(params.get('page')) || 1)
  const size = Math.min(100, Math.max(1, Number(params.get('page_size')) || 20))
  const q = (params.get('q') ?? '').toLowerCase()
  const generate = (id: number): Record<string, string | number | boolean> => {
    switch (resource) {
      case 'products': return { id, sku: `AUR-${String(id).padStart(4, '0')}`, name: id === 1 ? 'Aurora Smart Air Purifier' : `${categories[id % 5]} Collection ${String(id).padStart(3, '0')}`, category: categories[id % 5], price_cents: id === 1 ? 12000 : (12 + id % 209) * 100, cost_cents: id === 1 ? 7000 : (8 + id % 120) * 100 }
      case 'suppliers': return { id, name: suppliers[id - 1] ?? `Asia Supply Partner ${id}`, country_id: (id - 1) % 6 + 1, approved: true, restricted: id === 50, capacity: 10000, reliability_bps: 9500 }
      case 'warehouses': return { id, name: `${countries[id - 1]} Distribution Centre`, country_id: id }
      case 'stores': return { id, name: `${countries[Math.floor((id - 1) / 5)]} Store ${id}`, country_id: Math.floor((id - 1) / 5) + 1 }
      case 'inventory': return { id, warehouse_id: Math.floor((id - 1) / 500) + 1, product_id: (id - 1) % 500 + 1, quantity: 150 + ([1, 501].includes(id) ? state.received_units / 2 : 0) }
      case 'sales': return { id, product_id: (id - 1) % 500 + 1, store_id: (id - 1) % 30 + 1, quantity: 1 + id % 4, revenue_cents: (120 + id % 90) * 100, occurred_at: new Date(Date.UTC(2026, 5, 5 + id % 180)).toISOString() }
      case 'purchase-orders': return { id: `SIM-SEED-PO-${String(id).padStart(5, '0')}`, supplier_id: (id - 1) % 49 + 1, status: id === 1 ? 'DELAYED' : 'RECEIVED', total_cents: 200000 + id * 100 }
      case 'budgets': return { id: 1, name: 'Asia emergency procurement (simulated)', allocated_cents: 20000000, reserved_cents: state.budget_reserved_cents }
      case 'contracts': return { id, supplier_id: id, valid_until: '2035-01-01T00:00:00Z', terms: 'Synthetic contract. Net 30. USD settlement.' }
      case 'policies': return { id, name: ['Autonomous purchase limit: $5,000', 'Manager approval above $5,000', 'Executive approval above $25,000', 'Approved supplier', 'Restricted supplier denied', 'Valid contract', 'Supplier capacity', 'Available budget', 'No negative inventory', 'Bound approval'][id - 1] }
      default: return { id }
    }
  }
  if (resource === 'quotes') rows.push(...options().map((option) => ({ id: option.quote_id, ...option })))
  else if (resource === 'audit') rows.push(...state.incidents.flatMap((incident) => incident.timeline))
  else if (resource === 'outbox') rows.push(...state.incidents.map((incident) => ({ id: incident.event_id, event_type: 'SupplierDisruptionDetected', source: 'simulation stub', incident_id: incident.id })))
  else for (let id = 1; id <= total; id++) rows.push(generate(id))
  if (resource === 'purchase-orders') rows.push(...state.incidents.filter((item) => item.order).map((item) => ({ ...item.order })))
  const filtered = q ? rows.filter((row) => Object.values(row).some((value) => String(value).toLowerCase().includes(q))) : rows
  if (params.get('direction') === 'desc') filtered.reverse()
  total = filtered.length
  return { items: filtered.slice((page - 1) * size, page * size) as Page['items'], total, page, page_size: size }
}

function overview(state: SimulationState): Overview {
  const markets = countries.map((name, index) => ({ name, code: codes[index], revenue_cents: 145000000 + index * 7100000 }))
  const revenue = markets.reduce((total, market) => total + market.revenue_cents, 0)
  const executed = state.incidents.filter((incident) => incident.order)
  return {
    revenue_cents: revenue, gross_profit_cents: revenue * 0.34, gross_margin_bps: 3400,
    estimated_protected_cents: executed.length * 13200000,
    active_incidents: state.incidents.filter((item) => !['RESOLVED', 'REJECTED', 'CANCELLED'].includes(item.status)).length,
    pending_approvals: state.approvals.filter((item) => item.status === 'PENDING' && Date.parse(item.expires_at) > Date.now()).length,
    completed_actions: executed.length, period: 'Simulated 180-day history', refreshed_at: new Date().toISOString(),
    markets, trend: [6, 7, 8, 9, 10, 11].map((month, index) => ({ year: 2026, month, revenue_cents: Math.round(revenue * [0.14, 0.15, 0.17, 0.16, 0.18, 0.2][index]) })),
    formulas: { revenue: 'Fixed synthetic market stubs', protected: 'Simulated orders × seeded scenario exposure', completed: 'Simulated purchase orders only' },
  }
}

export async function simulationRequest(path: string, body?: unknown): Promise<unknown> {
  const state = load()
  advance(state)
  const url = new URL(path, 'https://simulation.invalid')
  const parts = url.pathname.split('/').filter(Boolean)
  const input = (body ?? {}) as Record<string, unknown>
  let response: unknown
  if (path === '/health') response = { status: 'ok', environment: 'simulation', database: 'browser local storage', foundry_configured: false, foundry_verified: false, service_bus: 'simulated event adapter', data: 'simulation stubs' }
  else if (path === '/overview') response = overview(state)
  else if (path === '/incidents') response = state.incidents
  else if (path === '/approvals') response = state.approvals
  else if (path === '/agents/executions') response = state.executions
  else if (path === '/simulation/controls') response = state.controls
  else if (parts[0] === 'enterprise') response = enterprise(state, parts[1], url.searchParams)
  else if (path === '/simulation/failure') { state.controls.tool_failure = Boolean(input.enabled); response = { enabled: state.controls.tool_failure } }
  else if (path === '/scenarios/supplier-disruption') {
    const incident = newIncident()
    addLog(incident, 'Simulated event adapter', 'system', 'SIMULATED: SupplierDisruptionDetected. Four-role rehearsal started; no model, Azure or backend calls.')
    state.incidents.unshift(incident)
    state.runs.push({ incident_id: incident.id, started_at: Date.now(), completed_steps: 0 })
    response = incident
  } else if (parts[0] === 'incidents' && parts.length === 2) response = incidentById(state, parts[1])
  else if (parts[0] === 'incidents' && parts[2] === 'proposals') response = createProposal(state, incidentById(state, parts[1]), Number(input.quote_id), 'human')
  else if (parts[0] === 'approvals' && parts[2] === 'decision') {
    const approval = state.approvals.find((item) => item.id === parts[1])
    if (!approval || approval.status !== 'PENDING' || Date.parse(approval.expires_at) <= Date.now()) throw new SimulationError('Approval is expired or already decided.')
    if (input.digest !== approval.digest || !['APPROVED', 'REJECTED'].includes(String(input.decision))) throw new SimulationError('Approval parameters do not match.')
    const incident = incidentById(state, approval.proposal.incident_id)
    if (!incident.proposal || incident.proposal.digest !== approval.digest) throw new SimulationError('Proposal changed; approval is invalid.')
    approval.status = String(input.decision)
    approval.decided_by = 'Simulated executive approver'
    approval.proposal.status = approval.status
    incident.proposal.status = approval.status
    transition(incident, approval.status)
    addLog(incident, 'Demo executive', 'human', `SIMULATED: ${approval.status} purchase proposal. Scenario parameters recorded.`)
    response = approval
  } else if (parts[0] === 'proposals' && parts[2] === 'execute') {
    const incident = state.incidents.find((item) => item.proposal?.id === parts[1])
    if (!incident?.proposal) throw new SimulationError('Proposal not found.')
    if (!incident.order) {
      const proposal = incident.proposal
      const approval = state.approvals.find((item) => item.proposal_id === proposal.id)
      const quote = incident.analysis.options.find((item) => item.quote_id === proposal.quote_id)
      if (proposal.status !== 'APPROVED' || (proposal.total_cents > 500000 && (!approval || approval.status !== 'APPROVED' || Date.parse(approval.expires_at) <= Date.now()))) throw new SimulationError('A current approval is required.')
      if (!quote?.eligible || state.budget_reserved_cents + proposal.total_cents > 20000000) throw new SimulationError('Supplier or budget policy denied execution.')
      incident.order = { id: `SIM-PO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, status: 'ORDERED', total_cents: proposal.total_cents }
      state.budget_reserved_cents += proposal.total_cents
      proposal.status = 'EXECUTED'
      transition(incident, 'MONITORING')
      addLog(incident, 'Simulated transaction gateway', 'system', `SIMULATED: ${incident.order.id} created; budget reserved. Inventory unchanged until goods receipt.`)
    }
    response = incident.order
  } else if (parts[0] === 'incidents' && parts[2] === 'goods-received') {
    const incident = incidentById(state, parts[1])
    if (!incident.order || !incident.proposal) throw new SimulationError('Execute a purchase before recording delivery.')
    if (incident.order.status !== 'RECEIVED') {
      incident.order.status = 'RECEIVED'
      state.received_units += incident.proposal.quantity
      for (const market of incident.analysis.markets) { market.stock += incident.proposal.quantity / 2; market.coverage_days = (market.stock / market.daily_demand).toFixed(2) }
      transition(incident, 'RESOLVED')
      incident.summary = `SIMULATED: ${incident.proposal.quantity} units received, inventory recovered across Singapore and Malaysia. Estimated revenue protection is illustrative, not actual ROI.`
      addLog(incident, 'Simulated goods receipt', 'system', incident.summary)
    }
    response = incident.order
  } else throw new SimulationError(`Simulation does not support ${url.pathname}.`)
  save(state)
  return structuredClone(response)
}
