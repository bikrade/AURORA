import { boolean, identifier, integer, list, match, object, text, timestamp } from './validate'

export type AutonomyLevel = 'L1' | 'L2' | 'L3' | 'L4'

export interface StartCommand {
  industryId: string; scenarioId: string; eventId: string; level: AutonomyLevel
  injectFailure: boolean; resetBaseline: boolean
}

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
  industry_id?: string; scenario_id?: string
  event_id?: string; autonomy_level?: AutonomyLevel; created_at?: string
}
export interface CatalogScenario {
  id: string; name: string; title: string; description: string; source: string
  time_unit: 'hour' | 'day'; unit_label: string
}
export interface CatalogIndustry {
  id: string; name: string; description: string; scope: string; boundary: string
  buffer: 'stock' | 'capacity'; action: 'purchase' | 'mitigation'
  specialists: { id: string; name: string; responsibility: string }[]
  scenarios: CatalogScenario[]
}
export interface IndustrySummary {
  industry_id: string; open_runs: number; pending_approvals: number; resolved_runs: number
  estimated_protected_cents: number; budget_allocated_cents: number; budget_reserved_cents: number
}
export interface IncidentScenario {
  industry: string; name: string; boundary: string; time_unit: 'hour' | 'day'; unit_label: string
  buffer: 'stock' | 'capacity'; action: 'purchase' | 'mitigation'; impact: 'sales' | 'delay cost'
}
export interface AzureEvidence {
  industry_id: string; scenario_id: string; workflow_instance: string | null
  events: { id: string; type: string; topic: string | null; committed_at: string; published_at: string | null; consumed_at: string | null }[]
  agents: {
    role: string; name: string; status: string; model: string; attempts: number; tool_reads: number
    response_id: string | null; duration_ms: number | null; hosted_version: string | null
    findings: string[]; recommendations: string[]
  }[]
}
export interface Proposal {
  id: string; incident_id: string; quote_id: number; supplier_id: number; product_id: number
  quantity: number; total_cents: number; digest: string; status: string
}
export interface Order { id: string; status: string; total_cents: number; supplier_id?: number }
export interface SupplierOption {
  quote_id: number; supplier: string; country: string; total_cents: number
  lead_days: number; quantity: number; lost_revenue_cents: number; business_cost_cents: number; eligible: boolean
  response: string | null
}
export interface IncidentDetail extends Incident {
  scenario: IncidentScenario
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
  proposal: Proposal; supplier: string; incident_title: string; industry_id?: string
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
const optionalId = (value: unknown) => value === undefined ? undefined : identifier(value)
const optionalTime = (value: unknown) => value === null ? null : timestamp(value)
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T => {
  if (!allowed.includes(value as T)) throw new Error('Invalid response choice.')
  return value as T
}
const timeUnit = (value: unknown) => oneOf(value, ['hour', 'day'] as const)
const buffer = (value: unknown) => oneOf(value, ['stock', 'capacity'] as const)
const action = (value: unknown) => oneOf(value, ['purchase', 'mitigation'] as const)

export function parseCatalog(value: unknown): CatalogIndustry[] {
  return list(object(value).industries, (value) => {
    const industry = object(value)
    return {
      id: identifier(industry.id), name: text(industry.name), description: text(industry.description, 1000),
      scope: text(industry.scope, 1000), boundary: text(industry.boundary, 1000),
      buffer: buffer(industry.buffer), action: action(industry.action),
      specialists: list(industry.specialists, (value) => {
        const specialist = object(value)
        return { id: identifier(specialist.id), name: text(specialist.name), responsibility: text(specialist.responsibility, 1000) }
      }, 8),
      scenarios: list(industry.scenarios, (value) => {
        const scenario = object(value)
        return {
          id: identifier(scenario.id), name: text(scenario.name), title: text(scenario.title),
          description: text(scenario.description, 2000), source: text(scenario.source, 1000),
          time_unit: timeUnit(scenario.time_unit), unit_label: text(scenario.unit_label, 80),
        }
      }, 12),
    }
  }, 20)
}

export function parseSummary(value: unknown): IndustrySummary[] {
  return list(object(value).industries, (value) => {
    const row = object(value)
    return {
      industry_id: identifier(row.industry_id), open_runs: integer(row.open_runs),
      pending_approvals: integer(row.pending_approvals), resolved_runs: integer(row.resolved_runs),
      estimated_protected_cents: integer(row.estimated_protected_cents),
      budget_allocated_cents: integer(row.budget_allocated_cents), budget_reserved_cents: integer(row.budget_reserved_cents),
    }
  }, 20)
}

export function parseEvidence(value: unknown): AzureEvidence {
  const data = object(value)
  return {
    industry_id: identifier(data.industry_id), scenario_id: identifier(data.scenario_id),
    workflow_instance: data.workflow_instance === null ? null : identifier(data.workflow_instance),
    events: list(data.events, (value) => {
      const event = object(value)
      return {
        id: identifier(event.id), type: identifier(event.type), topic: event.topic === null ? null : identifier(event.topic),
        committed_at: timestamp(event.committed_at), published_at: optionalTime(event.published_at), consumed_at: optionalTime(event.consumed_at),
      }
    }, 200),
    agents: list(data.agents, (value) => {
      const agent = object(value)
      return {
        role: identifier(agent.role), name: text(agent.name), status: text(agent.status, 80), model: text(agent.model, 200),
        attempts: integer(agent.attempts), tool_reads: integer(agent.tool_reads),
        response_id: optionalText(agent.response_id, 300), duration_ms: optionalInteger(agent.duration_ms),
        hosted_version: optionalText(agent.hosted_version, 80),
        findings: list(agent.findings, (item) => text(item, 500), 5),
        recommendations: list(agent.recommendations, (item) => text(item, 500), 3),
      }
    }, 8),
  }
}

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
    industry_id: optionalId(data.industry_id), scenario_id: optionalId(data.scenario_id),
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
    industry_id: optionalId(data.industry_id),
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
  const scenario = object(data.scenario)
  return {
    ...parseIncident(data),
    scenario: {
      industry: text(scenario.industry), name: text(scenario.name), boundary: text(scenario.boundary, 1000),
      time_unit: timeUnit(scenario.time_unit), unit_label: text(scenario.unit_label, 80),
      buffer: buffer(scenario.buffer), action: action(scenario.action),
      impact: oneOf(scenario.impact, ['sales', 'delay cost'] as const),
    },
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
          response: optionalText(option.response, 300),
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
