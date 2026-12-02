import { boolean, identifier, integer, list, match, object, text, timestamp } from './validate'

export type AutonomyLevel = 'L1' | 'L2' | 'L3' | 'L4'

export interface Identity { id: string; role: string; roles: string[]; authentication: string }
export interface RuntimeEvidence {
  profile: 'connected-core'
  status: string
  checked_at: string
  data_source: string
  database: string
  foundry_configured: boolean
  recorded_role_executions: number
  quarantined_outbox_events: number
  available_scenarios: { industry_id: string; scenario_id: string }[]
  detail: string
}
export interface Incident {
  id: string; title: string; status: string; summary: string
  event_id?: string; autonomy_level?: AutonomyLevel; created_at?: string
}
export interface Proposal {
  id: string; incident_id: string; quote_id: number; supplier_id: number; product_id: number
  quantity: number; total_cents: number; digest: string; status: string
}
export interface Order { id: string; status: string; total_cents: number; supplier_id?: number }
export interface SupplierOption {
  quote_id: number; supplier: string; country: string; total_cents: number
  lead_days: number; quantity: number; lost_revenue_cents: number; business_cost_cents: number; eligible: boolean
}
export interface IncidentDetail extends Incident {
  analysis: {
    product: { id: number; name: string; sku: string }
    markets: { country: string; stock: number; daily_demand: number; coverage_days: string }[]
    options: SupplierOption[]; recommended_quote_id: number | null; at_risk_cents: number; methodology: string
  }
  proposal: Proposal | null
  order: Order | null
  workflow: { state: string; version: number; error: string } | null
  timeline: { id: string; actor: string; kind: string; message: string; created_at: string }[]
}
export interface Approval {
  id: string; digest: string; required_role: string; status: string; expires_at: string
  proposal: Proposal; supplier: string; incident_title: string
}
export interface ApprovalDecision {
  id: string; proposal_id: string; digest: string; required_role: string; status: string; expires_at: string
}
export interface Execution {
  id: string; incident_id: string; agent_id: string; status: string; model: string; created_at: string
  summary: string | null; response_id: string | null; duration_ms: number | null
  input_tokens: number | null; output_tokens: number | null
}

const digest = (value: unknown) => match(value, /^[a-f0-9]{64}$/, 64)
const optionalText = (value: unknown, max = 500) => value === undefined || value === null || value === '' ? null : text(value, max)
const optionalInteger = (value: unknown) => value === undefined || value === null ? null : integer(value)

export function parseIdentity(value: unknown): Identity {
  const data = object(value)
  return { id: text(data.id), role: text(data.role, 80), roles: list(data.roles, (role) => text(role, 80), 30), authentication: text(data.authentication, 80) }
}

export function parseRuntimeEvidence(value: unknown): RuntimeEvidence {
  const data = object(value)
  if (data.profile !== 'connected-core') throw new Error('Unsupported runtime profile.')
  return {
    profile: 'connected-core', status: text(data.status, 80), checked_at: timestamp(data.checked_at),
    data_source: text(data.data_source), database: text(data.database), foundry_configured: boolean(data.foundry_configured),
    recorded_role_executions: integer(data.recorded_role_executions), quarantined_outbox_events: integer(data.quarantined_outbox_events),
    available_scenarios: list(data.available_scenarios, (item) => {
      const scenario = object(item)
      return { industry_id: identifier(scenario.industry_id), scenario_id: identifier(scenario.scenario_id) }
    }, 30),
    detail: text(data.detail, 4000),
  }
}

export function parseIncident(value: unknown): Incident {
  const data = object(value)
  const level = data.autonomy_level
  if (level !== undefined && !['L1', 'L2', 'L3', 'L4'].includes(String(level))) throw new Error('Invalid autonomy level.')
  return {
    id: identifier(data.id), title: text(data.title), status: text(data.status, 80),
    summary: typeof data.summary === 'string' && data.summary === '' ? '' : text(data.summary, 8000),
    event_id: data.event_id === undefined ? undefined : identifier(data.event_id),
    autonomy_level: level as AutonomyLevel | undefined,
    created_at: data.created_at === undefined ? undefined : timestamp(data.created_at),
  }
}

export function parseProposal(value: unknown): Proposal {
  const data = object(value)
  return {
    id: identifier(data.id), incident_id: identifier(data.incident_id), quote_id: integer(data.quote_id),
    supplier_id: integer(data.supplier_id), product_id: integer(data.product_id), quantity: integer(data.quantity),
    total_cents: integer(data.total_cents), digest: digest(data.digest), status: text(data.status, 80),
  }
}

export function parseOrder(value: unknown): Order {
  const data = object(value)
  return { id: identifier(data.id), status: text(data.status, 80), total_cents: integer(data.total_cents), supplier_id: data.supplier_id === undefined ? undefined : integer(data.supplier_id) }
}

export function parseApproval(value: unknown): Approval {
  const data = object(value)
  const proposal = parseProposal(data.proposal)
  const binding = digest(data.digest)
  if (binding !== proposal.digest) throw new Error('Approval and proposal bindings differ.')
  return {
    id: identifier(data.id), digest: binding, required_role: text(data.required_role, 80), status: text(data.status, 80),
    expires_at: timestamp(data.expires_at), proposal, supplier: text(data.supplier), incident_title: text(data.incident_title),
  }
}

export function parseApprovalDecision(value: unknown): ApprovalDecision {
  const data = object(value)
  return {
    id: identifier(data.id), proposal_id: identifier(data.proposal_id), digest: digest(data.digest),
    required_role: text(data.required_role, 80), status: text(data.status, 80), expires_at: timestamp(data.expires_at),
  }
}

export function parseIncidentDetail(value: unknown): IncidentDetail {
  const data = object(value)
  const analysis = object(data.analysis)
  const product = object(analysis.product)
  const workflow = data.workflow === null ? null : object(data.workflow)
  return {
    ...parseIncident(data),
    analysis: {
      product: { id: integer(product.id), name: text(product.name), sku: text(product.sku) },
      at_risk_cents: integer(analysis.at_risk_cents), methodology: text(analysis.methodology, 4000),
      recommended_quote_id: analysis.recommended_quote_id === null ? null : integer(analysis.recommended_quote_id),
      markets: list(analysis.markets, (value) => {
        const market = object(value)
        return { country: text(market.country), stock: integer(market.stock), daily_demand: integer(market.daily_demand), coverage_days: text(market.coverage_days, 80) }
      }, 30),
      options: list(analysis.options, (value) => {
        const option = object(value)
        return {
          quote_id: integer(option.quote_id), supplier: text(option.supplier), country: text(option.country),
          total_cents: integer(option.total_cents), lead_days: integer(option.lead_days), quantity: integer(option.quantity),
          lost_revenue_cents: integer(option.lost_revenue_cents), business_cost_cents: integer(option.business_cost_cents), eligible: boolean(option.eligible),
        }
      }, 100),
    },
    proposal: data.proposal === null ? null : parseProposal(data.proposal),
    order: data.order === null ? null : parseOrder(data.order),
    workflow: workflow ? {
      state: text(workflow.state, 80), version: integer(workflow.version),
      error: typeof workflow.error === 'string' ? workflow.error.slice(0, 2000) : '',
    } : null,
    timeline: list(data.timeline, (value) => {
      const entry = object(value)
      return { id: identifier(entry.id), actor: text(entry.actor), kind: text(entry.kind), message: text(entry.message, 8000), created_at: timestamp(entry.created_at) }
    }, 1000),
  }
}

export function parseExecution(value: unknown): Execution {
  const data = object(value)
  const result = object(data.result)
  const telemetry = result.telemetry === undefined ? {} : object(result.telemetry)
  const usage = telemetry.usage === undefined || telemetry.usage === null ? {} : object(telemetry.usage)
  return {
    id: identifier(data.id), incident_id: identifier(data.incident_id), agent_id: text(data.agent_id, 100),
    status: text(data.status, 80), model: text(data.model, 200), created_at: timestamp(data.created_at),
    summary: optionalText(result.summary, 4000), response_id: optionalText(telemetry.response_id, 200),
    duration_ms: optionalInteger(telemetry.duration_ms),
    input_tokens: optionalInteger(usage.input_token_count ?? usage.input_tokens),
    output_tokens: optionalInteger(usage.output_token_count ?? usage.output_tokens),
  }
}
