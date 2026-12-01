import type { AgentExecution, Approval, IncidentDetail, Overview, Page, Proposal, SupplierOption } from './api'
import { money, number } from '../lib/format'
import { autonomousPurchaseLimitCents, isSimulationAutonomyLevel, simulationAutonomyLabel, type SimulationAutonomyLevel } from './simulation-autonomy'
import { defaultSimulationIndustry, simulationIndustries, type SimulationIndustryId } from './simulation-industries'
import { formatDuration, simulationAgentRoster, simulationAgentTakeaways, type SimulationAgentNote } from './simulation-story'
import {
  analyzeSimulationScenario, defaultSimulationScenario, isSimulationScenarioId, replenishmentUnits,
  type SimulationIndustry, type SimulationScenario, type SimulationScenarioId,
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
  industry_id?: SimulationIndustryId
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

function storageKey(industry: SimulationIndustryId): string {
  if (industry === defaultSimulationIndustry) return STORAGE_KEY
  const revision = simulationIndustries[industry].revision
  return `${STORAGE_KEY}:${industry}${revision ? `:v${revision}` : ''}`
}

function load(industry: SimulationIndustryId): SimulationState {
  const raw = localStorage.getItem(storageKey(industry))
  if (!raw) return {
    version: VERSION, industry_id: industry, incidents: [], approvals: [], executions: [], runs: [],
    budget_reserved_cents: 0, controls: { tool_failure: false },
  }
  let value: unknown
  try { value = JSON.parse(raw) } catch { throw new SimulationError('Saved simulation data is invalid. Use Reset Demo to restore the starting data.') }
  if (!value || typeof value !== 'object' || !('version' in value) || value.version !== VERSION ||
      ('industry_id' in value ? value.industry_id !== industry : industry !== defaultSimulationIndustry) ||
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

function save(industry: SimulationIndustryId, state: SimulationState): void {
  try { localStorage.setItem(storageKey(industry), JSON.stringify(state)) }
  catch { throw new SimulationError('Browser storage is unavailable or full. Enable local storage to preserve this demo.') }
}

export function resetSimulation(industry: SimulationIndustryId = defaultSimulationIndustry): void {
  try { localStorage.removeItem(storageKey(industry)) }
  catch (error) {
    if (!(error instanceof DOMException)) throw error
    throw new SimulationError('Browser storage is unavailable. Enable storage and try resetting the demo again.')
  }
}

function addLog(incident: IncidentDetail, actor: string, kind: string, message: string, date = new Date().toISOString(), agent?: SimulationAgentNote) {
  incident.timeline.push({ id: crypto.randomUUID(), actor, kind, message, created_at: date, ...(agent && { agent }) })
}

function scenarioFor(incident: IncidentDetail, industry: SimulationIndustry): SimulationScenario {
  return industry.scenarios[incident.scenario_id ?? defaultSimulationScenario]
}

function newIncident(scenarioId: SimulationScenarioId, autonomyLevel: SimulationAutonomyLevel, industry: SimulationIndustry): IncidentDetail {
  const scenario = industry.scenarios[scenarioId]
  return {
    id: crypto.randomUUID(), event_id: crypto.randomUUID(), scenario_id: scenarioId, autonomy_level: autonomyLevel,
    title: scenario.title, product_id: scenario.product.id, disruption_days: scenario.days,
    status: 'DETECTED', created_at: new Date().toISOString(), summary: '',
    analysis: analyzeSimulationScenario(scenario, industry, autonomyLevel !== 'L1'),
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
  const plan = quote.response
  const takeaway = plan ? `Proposed: ${plan}` : `${number(quote.quantity)} units proposed from ${quote.supplier}`
  addLog(incident, origin === 'simulation' ? 'Simulated Chief Operating Agent' : 'Demo operator', origin === 'simulation' ? 'agent' : 'human',
    `SIMULATED: ${takeaway} for ${money(quote.total_cents)}.`, undefined, origin === 'simulation' ? { id: 'chief-operating', takeaway } : undefined)
  const policy = requiredRole === 'Executive Approver' ? 'EXECUTIVE_25000'
    : quote.total_cents > autonomousPurchaseLimitCents ? 'MANAGER_5000' : 'L3_REQUIRED_REVIEW'
  addLog(incident, 'Simulated policy engine', 'policy', denial ? `DENIED: ${denial} ${plan ? 'No mitigation was applied.' : 'No order was placed.'}`
    : requiredRole ? `APPROVAL_REQUIRED: ${policy}. Single-use approval, exact scenario parameters.`
      : `ALLOWED: within the ${money(autonomousPurchaseLimitCents)} autonomous ${plan ? 'response' : 'purchase'} limit and available budget. No human approval required.`)
  if (!denial && requiredRole) {
    state.approvals.unshift({
      id: crypto.randomUUID(), proposal_id: proposal.id, digest: proposal.digest,
      required_role: requiredRole,
      status: 'PENDING', expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
      decided_by: null, proposal, supplier: quote.supplier, incident_title: incident.title,
      autonomy_level: incident.autonomy_level, policy_code: policy,
      asset: incident.analysis.product.name, ...(plan && { response: plan }),
    })
  }
  return proposal
}

function executeProposal(state: SimulationState, incident: IncidentDetail, industry: SimulationIndustry) {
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
  const mitigation = industry.terms.action === 'mitigation'
  incident.order = { id: `SIM-${mitigation ? 'ACTION' : 'PO'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, status: 'ORDERED', total_cents: proposal.total_cents }
  state.budget_reserved_cents += proposal.total_cents
  proposal.status = 'EXECUTED'
  if (approval) approval.proposal = proposal
  transition(incident, 'MONITORING')
  const reason = level === 'L3' ? ' after human approval' : level === 'L4' ? ' automatically within policy' : ''
  const fulfillment = mitigation ? 'Recovery remains unverified.' : industry.terms.buffer === 'capacity'
    ? 'Capacity unchanged until activation is recorded.' : 'Inventory unchanged until goods receipt.'
  addLog(incident, 'Simulated transaction gateway', 'system', `SIMULATED: ${incident.order.id} ${mitigation ? 'applied' : 'created'}${reason}; budget reserved. ${fulfillment}`)
  return incident.order
}

function finishRun(state: SimulationState, incident: IncidentDetail, industry: SimulationIndustry): void {
  const level = incident.autonomy_level
  const action = industry.terms.action === 'mitigation' ? 'response' : 'purchase'
  if (level === 'L1') {
    transition(incident, 'OBSERVED')
    addLog(incident, 'Simulated Chief Operating Agent', 'agent', `SIMULATED: Observation complete. No recommendation, approval or ${action} was created.`,
      undefined, { id: 'chief-operating', takeaway: `${industry.terms.buffer === 'capacity' ? 'Capacity' : 'Stock'} risk flagged without taking action` })
    return
  }
  const quote = incident.analysis.options.find((item) => item.quote_id === incident.analysis.recommended_quote_id)
  if (!quote) {
    transition(incident, 'REJECTED')
    addLog(incident, 'Simulated policy engine', 'policy', `DENIED: No eligible ${action} options.`)
    return
  }
  if (level === 'L2') {
    transition(incident, 'RECOMMENDED')
    const recommendation = quote.response ?? `${number(quote.quantity)} units from ${quote.supplier}`
    addLog(incident, 'Simulated Chief Operating Agent', 'agent', `SIMULATED: Recommend ${recommendation} for ${money(quote.total_cents)}. Advice only; no approval requested and no action taken.`,
      undefined, { id: 'chief-operating', takeaway: `${quote.response ?? quote.supplier} recommended; no action taken` })
    return
  }
  if (level === 'L4' && requiredApproval(incident, quote.total_cents)) {
    transition(incident, 'LIMIT_BLOCKED')
    addLog(incident, 'Simulated policy engine', 'policy', `BLOCKED: ${money(quote.total_cents)} exceeds the ${money(autonomousPurchaseLimitCents)} autonomous limit. No approval was requested and no ${action} was executed. Run in L3 to request human approval.`)
    return
  }
  const proposal = createProposal(state, incident, quote, 'simulation')
  if (level === 'L4' && proposal.status === 'APPROVED') executeProposal(state, incident, industry)
}

function roleFindings(incident: IncidentDetail, scenario: SimulationScenario, industry: SimulationIndustry) {
  const { markets, options, recommended_quote_id: recommendedId } = incident.analysis
  const { activity, buffer, impact } = industry.terms
  const mitigation = industry.terms.action === 'mitigation'
  const unit = scenario.time_unit ?? 'day'
  const resource = buffer === 'capacity' ? 'Capacity' : 'Inventory'
  const stock = markets.map((market) => `${market.country}: ${number(market.stock)} units, ${market.daily_demand}/${unit} forecast, ${formatDuration(Number(market.coverage_days), unit)} of cover`).join('; ')
  if (incident.autonomy_level === 'L1') return [
    `Observation plan: read ${buffer} and recent ${activity} without proposing any action.`,
    `${resource} and demand stubs: ${stock}.`,
    `Signal monitor: ${scenario.source}. ${mitigation ? 'No runbook was selected.' : 'No supplier quotes were requested or compared.'}`,
    `Recent ${activity} monitor (simulated ${unit === 'hour' ? 'hourly' : 'daily'} average): ${scenario.markets.map((market) => `${industry.locations[market.country_id - 1].name}: ${market.recent_sales_per_day} units/${unit}`).join('; ')}.`,
  ]
  const recommended = options.find((option) => option.quote_id === recommendedId)
  const eligible = options.filter((option) => option.eligible)
  const quantity = markets.reduce((total, market) => total + replenishmentUnits(market, incident.disruption_days), 0)
  return [
    `Response plan: ${scenario.plan}`,
    `${resource} and demand stubs: ${stock}. ${number(quantity)} units of additional supply estimated.`,
    `${mitigation ? 'Approved runbook options' : 'Supplier quote stubs'}: ${options.map((option) => `${option.response ?? option.supplier}: ${money(option.total_cents)} / ${formatDuration(option.lead_days, unit)}${option.eligible ? '' : ' (restricted)'}`).join('; ')}.`,
    recommended
      ? `Finance stub: ${mitigation ? 'response cost' : 'procurement'} plus ${impact === 'sales' ? 'forecast lost revenue' : 'estimated delay cost'}: ${eligible.map((option) => `${option.response ?? option.supplier} ${money(option.business_cost_cents)}`).join('; ')}. Lowest-cost eligible option: ${recommended.response ?? recommended.supplier}.`
      : 'Finance stub: no eligible option can be recommended.',
  ]
}

function advance(state: SimulationState, industry: SimulationIndustry): void {
  const roles = simulationAgentRoster(industry)
  for (const run of state.runs) {
    const incident = state.incidents.find((item) => item.id === run.incident_id)
    if (!incident || terminalStates.includes(incident.status)) continue
    const due = Math.min(roles.length + 1, Math.floor((Date.now() - run.started_at) / STEP_MS))
    if (run.completed_steps >= due) continue
    const scenario = scenarioFor(incident, industry)
    const findings = roleFindings(incident, scenario, industry)
    const takeaways = simulationAgentTakeaways(incident, scenario, industry.terms)
    const observe = incident.autonomy_level === 'L1'
    const capacity = industry.terms.buffer === 'capacity'
    const bufferEvidence = `SIM-${capacity ? 'CAPACITY' : 'INVENTORY'}-${incident.product_id}`
    while (run.completed_steps < due) {
      const step = run.completed_steps++
      const time = new Date(run.started_at + (step + 1) * STEP_MS).toISOString()
      if ((run.tool_failure ?? state.controls.tool_failure) && step === 1) {
        transition(incident, 'FAILED')
        const resource = capacity ? 'capacity' : 'inventory'
        if (incident.workflow) incident.workflow.error = `Injected simulated ${resource} tool failure. Retry the scenario after disabling failure injection.`
        addLog(incident, `Simulated ${roles[1].name} Agent`, 'system', `SIMULATED TOOL FAILURE: ${resource} adapter unavailable. Workflow stopped without creating a transaction.`,
          time, { id: 'supply-chain', takeaway: capacity ? 'Capacity check stopped' : 'Inventory check stopped' })
        break
      }
      const role = roles[step]
      if (role) {
        transition(incident, observe || step < 2 ? 'ASSESSING' : 'PLANNING')
        addLog(incident, `Simulated ${role.name} Agent`, 'agent', `SIMULATED: ${findings[step]}`, time, { id: role.id, takeaway: takeaways[role.id] })
        state.executions.unshift({
          id: crypto.randomUUID(), incident_id: incident.id, agent_id: role.id, status: 'COMPLETED',
          model: 'simulation-stub (no model call)', created_at: time,
          result: {
            findings: [findings[step]],
            evidence: observe
              ? [bufferEvidence, `SIM-${industry.terms.activity.toUpperCase()}-${incident.product_id}`]
              : [bufferEvidence, ...scenario.quotes.map((quote) => `SIM-${quote.response ? 'RUNBOOK' : 'QUOTE'}-${quote.id}`)],
            source: 'browser simulation',
          },
        })
      } else if (!incident.proposal) finishRun(state, incident, industry)
    }
  }
}

function incidentById(state: SimulationState, id: string): IncidentDetail {
  const incident = state.incidents.find((item) => item.id === id)
  if (!incident) throw new SimulationError('Simulation incident not found.')
  return incident
}

function inventoryQuantities(state: SimulationState, industry: SimulationIndustry): Map<string, number> {
  const quantities = new Map<string, number>()
  for (const { product, markets } of Object.values(industry.scenarios)) {
    for (const market of markets) quantities.set(`${market.country_id}:${product.id}`, market.stock)
  }
  for (const incident of state.incidents) {
    if (incident.order?.status !== 'RECEIVED') continue
    const { markets, days } = scenarioFor(incident, industry)
    for (const market of markets) {
      const key = `${market.country_id}:${incident.product_id}`
      quantities.set(key, (quantities.get(key) ?? market.stock) + replenishmentUnits(market, days))
    }
  }
  return quantities
}

function enterprise(state: SimulationState, resource: string, params: URLSearchParams, industry: SimulationIndustry): Page {
  const scenarios = Object.values(industry.scenarios)
  const products = scenarios.map((scenario) => scenario.product)
  const { suppliers, locations } = industry
  const salesHistory = industry.terms.activity === 'sales'
  const productCount = salesHistory ? 500 : products.length
  const supplierCount = salesHistory ? 50 : suppliers.length
  const counts: Record<string, number> = {
    products: productCount, suppliers: supplierCount, warehouses: locations.length, stores: salesHistory ? locations.length * 5 : 0,
    inventory: productCount * locations.length, sales: salesHistory ? 50000 : 0, 'purchase-orders': salesHistory ? 2000 : 0,
    budgets: 1, policies: 10, contracts: supplierCount,
  }
  const rows: Record<string, unknown>[] = []
  const inventory = resource === 'inventory' ? inventoryQuantities(state, industry) : undefined
  let total = counts[resource] ?? 0
  const page = Math.max(1, Number(params.get('page')) || 1)
  const size = Math.min(100, Math.max(1, Number(params.get('page_size')) || 20))
  const q = (params.get('q') ?? '').toLowerCase()
  const generate = (id: number): Record<string, string | number | boolean> => {
    switch (resource) {
      case 'products': return products.find((product) => product.id === id) ?? { id, sku: `AUR-${String(id).padStart(4, '0')}`, name: `${categories[id % 5]} Collection ${String(id).padStart(3, '0')}`, category: categories[id % 5], price_cents: (12 + id % 209) * 100, cost_cents: (8 + id % 120) * 100 }
      case 'suppliers': return { id, name: `Asia Supply Partner ${id}`, country_id: (id - 1) % 6 + 1, approved: true, restricted: false, capacity: 10000, reliability_bps: 9500, ...suppliers.find((supplier) => supplier.id === id) }
      case 'warehouses': return { id, name: salesHistory ? `${locations[id - 1].name} Distribution Centre` : locations[id - 1].name, country_id: id }
      case 'stores': return { id, name: `${locations[Math.floor((id - 1) / 5)].name} Store ${id}`, country_id: Math.floor((id - 1) / 5) + 1 }
      case 'inventory': {
        const warehouse_id = Math.floor((id - 1) / productCount) + 1
        const product_id = (id - 1) % productCount + 1
        const quantity = inventory?.get(`${warehouse_id}:${product_id}`) ?? (salesHistory ? 150 : 0)
        return salesHistory ? { id, warehouse_id, product_id, quantity }
          : { id, site: locations[warehouse_id - 1].name, asset: products[product_id - 1].name, quantity }
      }
      case 'sales': return { id, product_id: (id - 1) % 500 + 1, store_id: (id - 1) % 30 + 1, quantity: 1 + id % 4, revenue_cents: (120 + id % 90) * 100, occurred_at: new Date(Date.UTC(2026, 5, 5 + id % 180)).toISOString() }
      case 'purchase-orders': return { id: `SIM-SEED-PO-${String(id).padStart(5, '0')}`, supplier_id: (id - 1) % 49 + 1, status: id === 1 ? 'DELAYED' : 'RECEIVED', total_cents: 200000 + id * 100 }
      case 'budgets': return { id: 1, name: `${industry.name} emergency procurement (simulated)`, allocated_cents: BUDGET_CENTS, reserved_cents: state.budget_reserved_cents }
      case 'contracts': return { id, supplier_id: id, valid_until: '2035-01-01T00:00:00Z', terms: 'Synthetic contract. Net 30. USD settlement.' }
      case 'policies': return { id, name: ['Autonomous purchase limit: $5,000', 'Manager approval above $5,000', 'Executive approval above $25,000', 'Approved supplier', 'Restricted supplier denied', 'Valid contract', 'Supplier capacity', 'Available budget', 'No negative inventory', 'Bound approval'][id - 1] }
      default: return { id }
    }
  }
  if (resource === 'quotes') rows.push(...scenarios.flatMap((scenario) => analyzeSimulationScenario(scenario, industry).options.map((option) =>
    salesHistory ? { id: option.quote_id, product_id: scenario.product.id, ...option } : {
      id: option.quote_id, asset: scenario.product.name, option: option.response ?? option.supplier,
      lead_time: formatDuration(option.lead_days, scenario.time_unit), price_cents: option.total_cents,
      estimated_delay_cost_cents: option.lost_revenue_cents, total_cost_cents: option.business_cost_cents, eligible: option.eligible,
    })))
  else if (resource === 'audit') rows.push(...state.incidents.flatMap((incident) => incident.timeline.map(({ id, actor, kind, message, created_at }) => ({ id, actor, kind, message, created_at }))))
  else if (resource === 'outbox') rows.push(...state.incidents.map((incident) => ({ id: incident.event_id, event_type: scenarioFor(incident, industry).event_type, source: 'simulation stub', incident_id: incident.id })))
  else for (let id = 1; id <= total; id++) rows.push(generate(id))
  if (resource === 'purchase-orders') rows.push(...state.incidents.flatMap(({ order }) => !order ? [] : [{
    ...order, status: industry.terms.action === 'mitigation' ? (order.status === 'RECEIVED' ? 'VERIFIED' : 'APPLIED') : order.status,
  }]))
  const filtered = q ? rows.filter((row) => Object.values(row).some((value) => String(value).toLowerCase().includes(q))) : rows
  if (params.get('direction') === 'desc') filtered.reverse()
  total = filtered.length
  return { items: filtered.slice((page - 1) * size, page * size) as Page['items'], total, page, page_size: size }
}

function overview(state: SimulationState, industry: SimulationIndustry): Overview {
  const salesHistory = industry.terms.impact === 'sales'
  const markets = salesHistory ? industry.locations.map(({ name, code }, index) => ({ name, code, revenue_cents: 145000000 + index * 7100000 })) : []
  const revenue = markets.reduce((total, market) => total + market.revenue_cents, 0)
  const executed = state.incidents.filter((incident) => incident.order)
  const protectedRevenue = executed.reduce((total, incident) => {
    const quote = incident.analysis.options.find((item) => item.quote_id === incident.proposal?.quote_id)
    if (!quote) throw new SimulationError('Saved simulation purchase is missing its supplier quote.')
    return total + incident.analysis.at_risk_cents - quote.lost_revenue_cents
  }, 0)
  return {
    revenue_cents: revenue, gross_profit_cents: revenue * 0.34, gross_margin_bps: salesHistory ? 3400 : 0,
    estimated_protected_cents: protectedRevenue,
    active_incidents: state.incidents.filter((item) => !['RESOLVED', 'REJECTED', 'CANCELLED', 'OBSERVED', 'RECOMMENDED'].includes(item.status)).length,
    pending_approvals: state.approvals.filter((item) => item.status === 'PENDING' && Date.parse(item.expires_at) > Date.now()).length,
    completed_actions: executed.length, period: salesHistory ? 'Simulated 180-day history' : 'Simulated operational baseline', refreshed_at: new Date().toISOString(),
    markets, trend: salesHistory ? [6, 7, 8, 9, 10, 11].map((month, index) => ({ year: 2026, month, revenue_cents: Math.round(revenue * [0.14, 0.15, 0.17, 0.16, 0.18, 0.2][index]) })) : [],
    formulas: {
      revenue: salesHistory ? 'Fixed synthetic market stubs' : 'Sales history is not modeled for this operations demo',
      protected: `Estimated ${industry.terms.impact} impact without action less estimated impact with the selected quote, per executed purchase`,
      completed: industry.terms.action === 'mitigation' ? 'Simulated responses applied' : 'Simulated purchase orders only',
    },
  }
}

export async function simulationRequest(industryId: SimulationIndustryId, path: string, body?: unknown): Promise<unknown> {
  const industry = simulationIndustries[industryId]
  const state = load(industryId)
  advance(state, industry)
  const url = new URL(path, 'https://simulation.invalid')
  const parts = url.pathname.split('/').filter(Boolean)
  const input = (body ?? {}) as Record<string, unknown>
  let response: unknown
  if (path === '/health') response = { status: 'ok', environment: 'simulation', database: 'browser local storage', foundry_configured: false, foundry_verified: false, service_bus: 'simulated event adapter', data: 'simulation stubs' }
  else if (path === '/overview') response = overview(state, industry)
  else if (path === '/incidents') response = state.incidents
  else if (path === '/approvals') response = state.approvals
  else if (path === '/agents/executions') response = state.executions
  else if (path === '/simulation/controls') response = state.controls
  else if (parts[0] === 'enterprise') response = enterprise(state, parts[1], url.searchParams, industry)
  else if (path === '/simulation/failure') { state.controls.tool_failure = Boolean(input.enabled); response = { enabled: state.controls.tool_failure } }
  else if (parts[0] === 'scenarios' && parts.length === 2 && isSimulationScenarioId(parts[1])) {
    if (!isSimulationAutonomyLevel(input.autonomy_level)) throw new SimulationError('Select a valid autonomy level before running a scenario.')
    const incident = newIncident(parts[1], input.autonomy_level, industry)
    const scenario = industry.scenarios[parts[1]]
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
    addLog(incident, approval.decided_by, 'human', `SIMULATED: ${approval.status} ${approval.response ? 'response plan' : 'purchase proposal'}. Scenario parameters recorded.`)
    if (approval.status === 'APPROVED' && incident.autonomy_level === 'L3') executeProposal(state, incident, industry)
    response = approval
  } else if (parts[0] === 'proposals' && parts[2] === 'execute') {
    const incident = state.incidents.find((item) => item.proposal?.id === parts[1])
    if (!incident) throw new SimulationError('Proposal not found.')
    response = executeProposal(state, incident, industry)
  } else if (parts[0] === 'incidents' && parts[2] === 'goods-received') {
    const incident = incidentById(state, parts[1])
    if (!incident.order || !incident.proposal) throw new SimulationError(industry.terms.action === 'mitigation'
      ? 'Apply a simulated mitigation before checking recovery.' : 'Execute a purchase before recording delivery.')
    if (incident.order.status !== 'RECEIVED') {
      incident.order.status = 'RECEIVED'
      for (const market of incident.analysis.markets) {
        market.stock += replenishmentUnits(market, incident.disruption_days)
        market.coverage_days = (market.stock / market.daily_demand).toFixed(2)
      }
      transition(incident, 'RESOLVED')
      const markets = new Intl.ListFormat('en-US').format(incident.analysis.markets.map((market) => market.country))
      const capacity = industry.terms.buffer === 'capacity'
      const mitigation = industry.terms.action === 'mitigation'
      incident.summary = mitigation
        ? `SIMULATED: Recovery check verified ${incident.proposal.quantity} units of restored capacity in ${markets}. No live system changed.`
        : capacity
        ? `SIMULATED: ${incident.proposal.quantity} units activated, capacity restored in ${markets}. Estimated delay costs are illustrative.`
        : `SIMULATED: ${incident.proposal.quantity} units received, inventory recovered in ${markets}. ${industry.terms.impact === 'sales' ? 'Estimated revenue protection is illustrative, not actual ROI.' : 'Estimated delay costs are illustrative.'}`
      addLog(incident, mitigation ? 'Simulated recovery check' : capacity ? 'Simulated capacity activation' : 'Simulated goods receipt', 'system', incident.summary)
    }
    response = incident.order
  } else throw new SimulationError(`Simulation does not support ${url.pathname}.`)
  save(industryId, state)
  return structuredClone(response)
}
