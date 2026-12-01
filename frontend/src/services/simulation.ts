import type { AgentExecution, Approval, IncidentDetail, Overview, Page, Proposal, SupplierOption } from './api'
import { money, number } from '../lib/format'
import { autonomousPurchaseLimitCents, isSimulationAutonomyLevel, simulationAutonomyLabel, type SimulationAutonomyLevel } from './simulation-autonomy'
import { simulationAgentRoles, simulationAgentTakeaways, type SimulationAgentNote } from './simulation-story'
import {
  analyzeSimulationScenario, defaultSimulationScenario, isSimulationScenarioId, replenishmentUnits,
  simulationMarkets, simulationScenarios, simulationSuppliers, type SimulationScenario, type SimulationScenarioId,
} from './simulation-scenarios'

const STORAGE_KEY = 'aurora-simulation-v1'
const VERSION = 1
const STEP_MS = 850
const BUDGET_CENTS = 20000000
const EXECUTIVE_LIMIT_CENTS = 2500000
const categories = ['Electronics', 'Home & Living', 'Personal Care', 'Grocery', 'Lifestyle']
const terminalStates = ['FAILED', 'REJECTED', 'CANCELLED', 'RESOLVED', 'OBSERVED', 'RECOMMENDED', 'LIMIT_BLOCKED']

interface SimulationState {
  version: 1
  incidents: IncidentDetail[]
  approvals: Approval[]
  executions: AgentExecution[]
  runs: { incident_id: string; started_at: number; completed_steps: number; tool_failure?: boolean }[]
  budget_reserved_cents: number
  controls: { tool_failure: boolean }
}

export class SimulationError extends Error {
  constructor(message: string) { super(message); this.name = 'SimulationError' }
}

function freshState(): SimulationState {
  return { version: VERSION, incidents: [], approvals: [], executions: [], runs: [], budget_reserved_cents: 0, controls: { tool_failure: false } }
}

function load(): SimulationState {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return freshState()
  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new SimulationError('Saved simulation data is invalid. Use Reset Demo to restore the starting data.') }
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== VERSION ||
      !('incidents' in value) || !Array.isArray(value.incidents) ||
      value.incidents.some((incident: unknown) => !incident || typeof incident !== 'object' ||
        ('scenario_id' in incident && !isSimulationScenarioId(incident.scenario_id)) ||
        ('autonomy_level' in incident && !isSimulationAutonomyLevel(incident.autonomy_level))) ||
      !('approvals' in value) || !Array.isArray(value.approvals) ||
      !('executions' in value) || !Array.isArray(value.executions) ||
      !('runs' in value) || !Array.isArray(value.runs) ||
      !('budget_reserved_cents' in value) || typeof value.budget_reserved_cents !== 'number' ||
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
  try { localStorage.removeItem(STORAGE_KEY) }
  catch (error) {
    if (!(error instanceof DOMException)) throw error
    throw new SimulationError('Browser storage is unavailable. Enable storage and try resetting the demo again.')
  }
}

function addLog(incident: IncidentDetail, actor: string, kind: string, message: string, date = new Date().toISOString(), agent?: SimulationAgentNote) {
  incident.timeline.push({ id: crypto.randomUUID(), actor, kind, message, created_at: date, ...(agent && { agent }) })
}

function scenarioFor(incident: IncidentDetail): SimulationScenario {
  return simulationScenarios[incident.scenario_id ?? defaultSimulationScenario]
}

function newIncident(scenarioId: SimulationScenarioId, autonomyLevel: SimulationAutonomyLevel): IncidentDetail {
  const scenario = simulationScenarios[scenarioId]
  return {
    id: crypto.randomUUID(), event_id: crypto.randomUUID(), scenario_id: scenarioId, autonomy_level: autonomyLevel,
    title: scenario.title, product_id: scenario.product.id, disruption_days: scenario.days,
    status: 'DETECTED', created_at: new Date().toISOString(), summary: '',
    analysis: analyzeSimulationScenario(scenario, autonomyLevel !== 'L1'),
    proposal: null, order: null, workflow: { state: 'DETECTED', version: 0, error: '' }, timeline: [],
  }
}

function transition(incident: IncidentDetail, state: string): void {
  incident.status = state
  if (incident.workflow) { incident.workflow.state = state; incident.workflow.version++ }
}

function requiredApproval(incident: IncidentDetail, totalCents: number): 'Executive Approver' | 'Manager Approver' | null {
  if (totalCents > EXECUTIVE_LIMIT_CENTS) return 'Executive Approver'
  return totalCents > autonomousPurchaseLimitCents || incident.autonomy_level === 'L3' ? 'Manager Approver' : null
}

function createProposal(state: SimulationState, incident: IncidentDetail, quote: SupplierOption, origin: 'simulation' | 'human'): Proposal {
  if (incident.proposal) throw new SimulationError('This incident already has a proposal.')
  const requiredRole = requiredApproval(incident, quote.total_cents)
  const availableBudget = BUDGET_CENTS - state.budget_reserved_cents
  const denial = !quote.eligible ? 'This supplier is not eligible.'
    : quote.total_cents > availableBudget ? `${money(quote.total_cents)} exceeds the remaining ${money(availableBudget)} budget.` : null
  const proposal: Proposal = {
    id: crypto.randomUUID(), incident_id: incident.id, quote_id: quote.quote_id,
    supplier_id: quote.supplier_id, product_id: incident.product_id, quantity: quote.quantity,
    total_cents: quote.total_cents, digest: crypto.randomUUID().replaceAll('-', '').repeat(2),
    status: denial ? 'DENIED' : requiredRole ? 'AWAITING_APPROVAL' : 'APPROVED', origin,
  }
  incident.proposal = proposal
  transition(incident, denial ? 'REJECTED' : proposal.status)
  addLog(incident, origin === 'simulation' ? 'Simulated Chief Operating Agent' : 'Demo operator', origin === 'simulation' ? 'agent' : 'human',
    `SIMULATED: proposed ${quote.quantity} units from ${quote.supplier} for USD ${quote.total_cents / 100}.`, undefined, origin === 'simulation'
      ? { id: 'chief-operating', takeaway: `${number(quote.quantity)} units proposed from ${quote.supplier}` } : undefined)
  const policy = requiredRole === 'Executive Approver' ? 'EXECUTIVE_25000'
    : quote.total_cents > autonomousPurchaseLimitCents ? 'MANAGER_5000' : 'L3_REQUIRED_REVIEW'
  addLog(incident, 'Simulated policy engine', 'policy', denial ? `DENIED: ${denial} No order was placed.`
    : requiredRole ? `APPROVAL_REQUIRED: ${policy}. Single-use approval, exact scenario parameters.`
      : `ALLOWED: within the ${money(autonomousPurchaseLimitCents)} autonomous purchase limit and available budget. No human approval required.`)
  if (!denial && requiredRole) {
    state.approvals.unshift({
      id: crypto.randomUUID(), proposal_id: proposal.id, digest: proposal.digest,
      required_role: requiredRole,
      status: 'PENDING', expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
      decided_by: null, proposal, supplier: quote.supplier, incident_title: incident.title,
      autonomy_level: incident.autonomy_level, policy_code: policy,
    })
  }
  return proposal
}

function executeProposal(state: SimulationState, incident: IncidentDetail) {
  const { proposal, order, autonomy_level: level } = incident
  if (!proposal || level === 'L1' || level === 'L2') throw new SimulationError('No executable proposal for this run.')
  if (order) return order
  const requiredRole = requiredApproval(incident, proposal.total_cents)
  if (level === 'L4' && requiredRole) throw new SimulationError('This purchase exceeds the autonomous limit.')
  const approval = state.approvals.find((item) => item.proposal_id === proposal.id)
  if (proposal.status !== 'APPROVED' || (requiredRole && (!approval || approval.status !== 'APPROVED' ||
    approval.required_role !== requiredRole || approval.digest !== proposal.digest || Date.parse(approval.expires_at) <= Date.now()))) {
    throw new SimulationError('A current approval is required.')
  }
  const quote = incident.analysis.options.find((item) => item.quote_id === proposal.quote_id)
  if (!quote || quote.supplier_id !== proposal.supplier_id || quote.total_cents !== proposal.total_cents ||
    quote.quantity !== proposal.quantity || incident.product_id !== proposal.product_id) {
    throw new SimulationError('The simulated purchase parameters no longer match the quote.')
  }
  if (!quote.eligible || state.budget_reserved_cents + proposal.total_cents > BUDGET_CENTS) {
    throw new SimulationError('Supplier or budget policy denied execution.')
  }
  incident.order = { id: `SIM-PO-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, status: 'ORDERED', total_cents: proposal.total_cents }
  state.budget_reserved_cents += proposal.total_cents
  proposal.status = 'EXECUTED'
  if (approval) approval.proposal = proposal
  transition(incident, 'MONITORING')
  const reason = level === 'L3' ? ' after human approval' : level === 'L4' ? ' automatically within policy' : ''
  addLog(incident, 'Simulated transaction gateway', 'system', `SIMULATED: ${incident.order.id} created${reason}; budget reserved. Inventory unchanged until goods receipt.`)
  return incident.order
}

function finishRun(state: SimulationState, incident: IncidentDetail): void {
  const level = incident.autonomy_level
  if (level === 'L1') {
    transition(incident, 'OBSERVED')
    addLog(incident, 'Simulated Chief Operating Agent', 'agent', 'SIMULATED: Observation complete. No recommendation, approval or purchase was created.',
      undefined, { id: 'chief-operating', takeaway: 'Stock risk flagged without taking action' })
    return
  }
  const quote = incident.analysis.options.find((item) => item.quote_id === incident.analysis.recommended_quote_id)
  if (!quote) {
    transition(incident, 'REJECTED')
    addLog(incident, 'Simulated policy engine', 'policy', 'DENIED: No eligible supplier quotes.')
    return
  }
  if (level === 'L2') {
    transition(incident, 'RECOMMENDED')
    addLog(incident, 'Simulated Chief Operating Agent', 'agent', `SIMULATED: Recommend ${number(quote.quantity)} units from ${quote.supplier} for ${money(quote.total_cents)}. Advice only; no approval requested and no order placed.`,
      undefined, { id: 'chief-operating', takeaway: `${quote.supplier} recommended; no order placed` })
    return
  }
  if (level === 'L4' && requiredApproval(incident, quote.total_cents)) {
    transition(incident, 'LIMIT_BLOCKED')
    addLog(incident, 'Simulated policy engine', 'policy', `BLOCKED: ${money(quote.total_cents)} exceeds the ${money(autonomousPurchaseLimitCents)} autonomous limit. No approval was requested and no order was placed. Run in L3 to request human approval.`)
    return
  }
  const proposal = createProposal(state, incident, quote, 'simulation')
  if (level === 'L4' && proposal.status === 'APPROVED') executeProposal(state, incident)
}

function roleFindings(incident: IncidentDetail, scenario: SimulationScenario) {
  const { markets, options, recommended_quote_id: recommendedId } = incident.analysis
  const stock = markets.map((market) => `${market.country}: ${number(market.stock)} units, ${market.daily_demand}/day forecast, ${market.coverage_days} days of cover`).join('; ')
  if (incident.autonomy_level === 'L1') return [
    'Observation plan: read stock and recent sales without proposing any action.',
    `Inventory and demand stubs: ${stock}.`,
    `Signal monitor: ${scenario.source}. No supplier quotes were requested or compared.`,
    `Recent sales monitor (simulated daily average): ${scenario.markets.map((market) => `${simulationMarkets[market.country_id - 1].country}: ${market.recent_sales_per_day} units/day`).join('; ')}.`,
  ]
  const recommended = options.find((option) => option.quote_id === recommendedId)
  const eligible = options.filter((option) => option.eligible)
  const quantity = markets.reduce((total, market) => total + replenishmentUnits(market, incident.disruption_days), 0)
  return [
    `Response plan: ${scenario.plan}`,
    `Inventory and demand stubs: ${stock}. ${number(quantity)} units of replenishment estimated.`,
    `Supplier quote stubs: ${options.map((option) => `${option.supplier}: ${money(option.total_cents)} / ${option.lead_days}d${option.eligible ? '' : ' (restricted)'}`).join('; ')}.`,
    recommended
      ? `Finance stub: combined procurement cost and forecast lost revenue: ${eligible.map((option) => `${option.supplier} ${money(option.business_cost_cents)}`).join('; ')}. ${recommended.supplier} is the lowest-cost eligible option.`
      : 'Finance stub: no eligible supplier can be recommended.',
  ]
}

function advance(state: SimulationState): void {
  for (const run of state.runs) {
    const incident = state.incidents.find((item) => item.id === run.incident_id)
    if (!incident || terminalStates.includes(incident.status)) continue
    const due = Math.min(simulationAgentRoles.length + 1, Math.floor((Date.now() - run.started_at) / STEP_MS))
    if (run.completed_steps >= due) continue
    const scenario = scenarioFor(incident)
    const findings = roleFindings(incident, scenario)
    const takeaways = simulationAgentTakeaways(incident, scenario)
    const observe = incident.autonomy_level === 'L1'
    while (run.completed_steps < due) {
      const step = run.completed_steps++
      const time = new Date(run.started_at + (step + 1) * STEP_MS).toISOString()
      if ((run.tool_failure ?? state.controls.tool_failure) && step === 1) {
        transition(incident, 'FAILED')
        if (incident.workflow) incident.workflow.error = 'Injected simulated inventory tool failure. Retry the scenario after disabling failure injection.'
        addLog(incident, 'Simulated Supply Chain Agent', 'system', 'SIMULATED TOOL FAILURE: inventory adapter unavailable. Workflow stopped without creating a transaction.',
          time, { id: 'supply-chain', takeaway: 'Inventory check stopped' })
        break
      }
      const role = simulationAgentRoles[step]
      if (role) {
        transition(incident, observe || step < 2 ? 'ASSESSING' : 'PLANNING')
        addLog(incident, `Simulated ${role.name} Agent`, 'agent', `SIMULATED: ${findings[step]}`, time, { id: role.id, takeaway: takeaways[role.id] })
        state.executions.unshift({
          id: crypto.randomUUID(), incident_id: incident.id, agent_id: role.id, status: 'COMPLETED',
          model: 'simulation-stub (no model call)', created_at: time,
          result: {
            findings: [findings[step]],
            evidence: observe
              ? [`SIM-INVENTORY-${incident.product_id}`, `SIM-SALES-${incident.product_id}`]
              : [`SIM-INVENTORY-${incident.product_id}`, ...scenario.quotes.map((quote) => `SIM-QUOTE-${quote.id}`)],
            source: 'browser simulation',
          },
        })
      } else if (!incident.proposal) finishRun(state, incident)
    }
  }
}

function incidentById(state: SimulationState, id: string): IncidentDetail {
  const incident = state.incidents.find((item) => item.id === id)
  if (!incident) throw new SimulationError('Simulation incident not found.')
  return incident
}

function inventoryQuantities(state: SimulationState): Map<string, number> {
  const quantities = new Map<string, number>()
  for (const { product, markets } of Object.values(simulationScenarios)) {
    for (const market of markets) quantities.set(`${market.country_id}:${product.id}`, market.stock)
  }
  for (const incident of state.incidents) {
    if (incident.order?.status !== 'RECEIVED') continue
    const { markets, days } = scenarioFor(incident)
    for (const market of markets) {
      const key = `${market.country_id}:${incident.product_id}`
      quantities.set(key, (quantities.get(key) ?? market.stock) + replenishmentUnits(market, days))
    }
  }
  return quantities
}

function enterprise(state: SimulationState, resource: string, params: URLSearchParams): Page {
  const counts: Record<string, number> = { products: 500, suppliers: 50, warehouses: 6, stores: 30, inventory: 3000, sales: 50000, 'purchase-orders': 2000, budgets: 1, policies: 10, contracts: 50, audit: 0, outbox: 0 }
  const rows: Record<string, unknown>[] = []
  const products = Object.values(simulationScenarios).map((scenario) => scenario.product)
  const suppliers = Object.values(simulationSuppliers)
  const inventory = resource === 'inventory' ? inventoryQuantities(state) : undefined
  let total = counts[resource] ?? 0
  const page = Math.max(1, Number(params.get('page')) || 1)
  const size = Math.min(100, Math.max(1, Number(params.get('page_size')) || 20))
  const q = (params.get('q') ?? '').toLowerCase()
  const generate = (id: number): Record<string, string | number | boolean> => {
    switch (resource) {
      case 'products': return products.find((product) => product.id === id) ?? { id, sku: `AUR-${String(id).padStart(4, '0')}`, name: `${categories[id % 5]} Collection ${String(id).padStart(3, '0')}`, category: categories[id % 5], price_cents: (12 + id % 209) * 100, cost_cents: (8 + id % 120) * 100 }
      case 'suppliers': return { id, name: `Asia Supply Partner ${id}`, country_id: (id - 1) % 6 + 1, approved: true, restricted: false, capacity: 10000, reliability_bps: 9500, ...suppliers.find((supplier) => supplier.id === id) }
      case 'warehouses': return { id, name: `${simulationMarkets[id - 1].country} Distribution Centre`, country_id: id }
      case 'stores': return { id, name: `${simulationMarkets[Math.floor((id - 1) / 5)].country} Store ${id}`, country_id: Math.floor((id - 1) / 5) + 1 }
      case 'inventory': {
        const warehouse_id = Math.floor((id - 1) / 500) + 1
        const product_id = (id - 1) % 500 + 1
        return { id, warehouse_id, product_id, quantity: inventory?.get(`${warehouse_id}:${product_id}`) ?? 150 }
      }
      case 'sales': return { id, product_id: (id - 1) % 500 + 1, store_id: (id - 1) % 30 + 1, quantity: 1 + id % 4, revenue_cents: (120 + id % 90) * 100, occurred_at: new Date(Date.UTC(2026, 5, 5 + id % 180)).toISOString() }
      case 'purchase-orders': return { id: `SIM-SEED-PO-${String(id).padStart(5, '0')}`, supplier_id: (id - 1) % 49 + 1, status: id === 1 ? 'DELAYED' : 'RECEIVED', total_cents: 200000 + id * 100 }
      case 'budgets': return { id: 1, name: 'Asia emergency procurement (simulated)', allocated_cents: BUDGET_CENTS, reserved_cents: state.budget_reserved_cents }
      case 'contracts': return { id, supplier_id: id, valid_until: '2035-01-01T00:00:00Z', terms: 'Synthetic contract. Net 30. USD settlement.' }
      case 'policies': return { id, name: ['Autonomous purchase limit: $5,000', 'Manager approval above $5,000', 'Executive approval above $25,000', 'Approved supplier', 'Restricted supplier denied', 'Valid contract', 'Supplier capacity', 'Available budget', 'No negative inventory', 'Bound approval'][id - 1] }
      default: return { id }
    }
  }
  if (resource === 'quotes') rows.push(...Object.values(simulationScenarios).flatMap((scenario) => analyzeSimulationScenario(scenario).options.map((option) => ({ id: option.quote_id, product_id: scenario.product.id, ...option }))))
  else if (resource === 'audit') rows.push(...state.incidents.flatMap((incident) => incident.timeline.map(({ id, actor, kind, message, created_at }) => ({ id, actor, kind, message, created_at }))))
  else if (resource === 'outbox') rows.push(...state.incidents.map((incident) => ({ id: incident.event_id, event_type: scenarioFor(incident).event_type, source: 'simulation stub', incident_id: incident.id })))
  else for (let id = 1; id <= total; id++) rows.push(generate(id))
  if (resource === 'purchase-orders') rows.push(...state.incidents.filter((item) => item.order).map((item) => ({ ...item.order })))
  const filtered = q ? rows.filter((row) => Object.values(row).some((value) => String(value).toLowerCase().includes(q))) : rows
  if (params.get('direction') === 'desc') filtered.reverse()
  total = filtered.length
  return { items: filtered.slice((page - 1) * size, page * size) as Page['items'], total, page, page_size: size }
}

function overview(state: SimulationState): Overview {
  const markets = simulationMarkets.map(({ country: name, code }, index) => ({ name, code, revenue_cents: 145000000 + index * 7100000 }))
  const revenue = markets.reduce((total, market) => total + market.revenue_cents, 0)
  const executed = state.incidents.filter((incident) => incident.order)
  const protectedRevenue = executed.reduce((total, incident) => {
    const quote = incident.analysis.options.find((item) => item.quote_id === incident.proposal?.quote_id)
    if (!quote) throw new SimulationError('Saved simulation purchase is missing its supplier quote.')
    return total + incident.analysis.at_risk_cents - quote.lost_revenue_cents
  }, 0)
  return {
    revenue_cents: revenue, gross_profit_cents: revenue * 0.34, gross_margin_bps: 3400,
    estimated_protected_cents: protectedRevenue,
    active_incidents: state.incidents.filter((item) => !['RESOLVED', 'REJECTED', 'CANCELLED', 'OBSERVED', 'RECOMMENDED'].includes(item.status)).length,
    pending_approvals: state.approvals.filter((item) => item.status === 'PENDING' && Date.parse(item.expires_at) > Date.now()).length,
    completed_actions: executed.length, period: 'Simulated 180-day history', refreshed_at: new Date().toISOString(),
    markets, trend: [6, 7, 8, 9, 10, 11].map((month, index) => ({ year: 2026, month, revenue_cents: Math.round(revenue * [0.14, 0.15, 0.17, 0.16, 0.18, 0.2][index]) })),
    formulas: { revenue: 'Fixed synthetic market stubs', protected: 'Scenario revenue at risk less expected lost revenue for each simulated purchase', completed: 'Simulated purchase orders only' },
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
  else if (parts[0] === 'scenarios' && parts.length === 2 && isSimulationScenarioId(parts[1])) {
    if (!isSimulationAutonomyLevel(input.autonomy_level)) throw new SimulationError('Select a valid autonomy level before running a scenario.')
    const incident = newIncident(parts[1], input.autonomy_level)
    const scenario = simulationScenarios[parts[1]]
    addLog(incident, 'Simulated event adapter', 'system', `SIMULATED: ${scenario.event_type}. ${scenario.description} Running in ${simulationAutonomyLabel(input.autonomy_level)}. No model, Azure or backend calls.`)
    state.incidents.unshift(incident)
    state.runs.push({ incident_id: incident.id, started_at: Date.now(), completed_steps: 0, tool_failure: state.controls.tool_failure })
    response = incident
  } else if (parts[0] === 'incidents' && parts.length === 2) response = incidentById(state, parts[1])
  else if (parts[0] === 'incidents' && parts[2] === 'proposals') {
    const incident = incidentById(state, parts[1])
    if (terminalStates.includes(incident.status)) throw new SimulationError('This simulated workflow is terminal. Start a new scenario.')
    if (incident.autonomy_level) throw new SimulationError('Only the selected autonomy workflow can create a purchase proposal.')
    const quote = incident.analysis.options.find((item) => item.quote_id === Number(input.quote_id))
    if (!quote) throw new SimulationError('Quotation not found.')
    response = createProposal(state, incident, quote, 'human')
  }
  else if (parts[0] === 'approvals' && parts[2] === 'decision') {
    const approval = state.approvals.find((item) => item.id === parts[1])
    if (!approval || approval.status !== 'PENDING' || Date.parse(approval.expires_at) <= Date.now()) throw new SimulationError('Approval is expired or already decided.')
    if (input.digest !== approval.digest || !['APPROVED', 'REJECTED'].includes(String(input.decision))) throw new SimulationError('Approval parameters do not match.')
    const incident = incidentById(state, approval.proposal.incident_id)
    if (!incident.proposal || incident.proposal.digest !== approval.digest) throw new SimulationError('Proposal changed; approval is invalid.')
    approval.status = String(input.decision)
    approval.decided_by = `Simulated ${approval.required_role.toLowerCase()}`
    approval.proposal.status = approval.status
    incident.proposal.status = approval.status
    transition(incident, approval.status)
    addLog(incident, approval.decided_by, 'human', `SIMULATED: ${approval.status} purchase proposal. Scenario parameters recorded.`)
    if (approval.status === 'APPROVED' && incident.autonomy_level === 'L3') executeProposal(state, incident)
    response = approval
  } else if (parts[0] === 'proposals' && parts[2] === 'execute') {
    const incident = state.incidents.find((item) => item.proposal?.id === parts[1])
    if (!incident) throw new SimulationError('Proposal not found.')
    response = executeProposal(state, incident)
  } else if (parts[0] === 'incidents' && parts[2] === 'goods-received') {
    const incident = incidentById(state, parts[1])
    if (!incident.order || !incident.proposal) throw new SimulationError('Execute a purchase before recording delivery.')
    if (incident.order.status !== 'RECEIVED') {
      incident.order.status = 'RECEIVED'
      for (const market of incident.analysis.markets) {
        market.stock += replenishmentUnits(market, incident.disruption_days)
        market.coverage_days = (market.stock / market.daily_demand).toFixed(2)
      }
      transition(incident, 'RESOLVED')
      const markets = new Intl.ListFormat('en-US').format(incident.analysis.markets.map((market) => market.country))
      incident.summary = `SIMULATED: ${incident.proposal.quantity} units received, inventory recovered in ${markets}. Estimated revenue protection is illustrative, not actual ROI.`
      addLog(incident, 'Simulated goods receipt', 'system', incident.summary)
    }
    response = incident.order
  } else throw new SimulationError(`Simulation does not support ${url.pathname}.`)
  save(state)
  return structuredClone(response)
}
