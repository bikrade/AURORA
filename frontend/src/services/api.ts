import { reportConnectionFailure, type DataSource } from './data-source'
import { simulationRequest } from './simulation'
import { defaultSimulationScenario, type SimulationScenarioId } from './simulation-scenarios'
import { defaultSimulationAutonomyLevel, type SimulationAutonomyLevel } from './simulation-autonomy'
import type { SimulationAgentNote } from './simulation-story'
import { parseReadiness } from './readiness'

export interface Health {
  status: string
  environment: string
  database: string
  foundry_configured: boolean
  foundry_verified: boolean
  service_bus: string
  data: string
}

export interface Overview {
  revenue_cents: number
  gross_profit_cents: number
  gross_margin_bps: number
  estimated_protected_cents: number
  active_incidents: number
  pending_approvals: number
  completed_actions: number
  period: string
  refreshed_at: string
  markets: { name: string; code: string; revenue_cents: number }[]
  trend: { year: number; month: number; revenue_cents: number }[]
  formulas: Record<string, string>
}

export interface Incident {
  id: string
  title: string
  event_id: string
  product_id: number
  disruption_days: number
  status: string
  created_at: string
  summary: string
  scenario_id?: SimulationScenarioId
  autonomy_level?: SimulationAutonomyLevel
}

export interface Proposal {
  id: string
  incident_id: string
  quote_id: number
  supplier_id: number
  product_id: number
  quantity: number
  total_cents: number
  digest: string
  status: string
  origin: string
}

export interface SupplierOption {
  quote_id: number
  supplier_id: number
  supplier: string
  country: string
  total_cents: number
  lead_days: number
  quantity: number
  reliability_bps: number
  lost_revenue_cents: number
  business_cost_cents: number
  eligible: boolean
  response?: string
}

export type IncidentTimelineEvent = {
  id: string
  actor: string
  kind: string
  message: string
  created_at: string
  agent?: SimulationAgentNote
}

export interface IncidentDetail extends Incident {
  analysis: {
    product: { id: number; name: string; sku: string }
    markets: { country_id: number; country: string; code: string; stock: number; daily_demand: number; coverage_days: string }[]
    options: SupplierOption[]
    recommended_quote_id: number | null
    at_risk_cents: number
    at_risk_units?: number
    methodology: string
  }
  proposal: Proposal | null
  order: { id: string; status: string; total_cents: number } | null
  workflow: { state: string; version: number; error: string } | null
  timeline: IncidentTimelineEvent[]
}

export interface Approval {
  id: string
  proposal_id: string
  digest: string
  required_role: string
  status: string
  expires_at: string
  decided_by: string | null
  proposal: Proposal
  supplier: string
  incident_title: string
  autonomy_level?: SimulationAutonomyLevel
  policy_code?: string
  response?: string
  asset?: string
}

export interface AgentExecution {
  id: string
  incident_id: string
  agent_id: string
  status: string
  model: string
  result: Record<string, unknown>
  created_at: string
}

export type Cell = string | number | boolean | null | Record<string, unknown>
export interface Page {
  items: Record<string, Cell>[]
  total: number
  page: number
  page_size: number
}

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(source: DataSource, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  if (source.mode === 'simulation') return await simulationRequest(source.industry, path, body) as T
  const readiness = path === '/readiness'
  const timeout = AbortSignal.timeout(readiness ? 5000 : 8000)
  let response: Response
  try {
    response = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? '/api'}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    if (readiness) throw new ApiError('The backend did not respond. Start the local API or check its configured address, then retry.', 503)
    const message = error instanceof Error ? `Backend connection failed: ${error.message}` : 'Backend connection failed.'
    reportConnectionFailure(message)
    throw new ApiError(message, 503)
  }
  if (!response.ok) {
    if (readiness) throw new ApiError(response.status === 401 || response.status === 403
      ? 'The API did not authorize this check. The current backend permits loopback development only.'
      : 'The API readiness check is unavailable. Verify the backend address and version, then retry.', response.status)
    const data: unknown = await response.json().catch(() => null)
    const detail = typeof data === 'object' && data !== null && 'detail' in data ? data.detail : null
    const missingBackend = path === '/health' && response.status === 404
    const message = missingBackend ? 'The backend health endpoint is missing. Configure the API address or use simulation.' : typeof detail === 'string' ? detail : `Request failed (${response.status}). Refresh and retry.`
    if (response.status >= 500 || missingBackend) reportConnectionFailure(message)
    throw new ApiError(message, response.status)
  }
  try { return await response.json() as T }
  catch (error) {
    if (signal?.aborted) throw error
    const message = 'Backend returned an invalid response. Verify the API address or use simulation.'
    if (!readiness) reportConnectionFailure(message)
    throw new ApiError(message, 502)
  }
}

export function createApi(source: DataSource) {
  const call = <T>(path: string, body?: unknown) => request<T>(source, path, body)
  return {
    health: () => call<Health>('/health'),
    readiness: async (signal: AbortSignal) => {
      if (source.mode === 'simulation') throw new ApiError('Leave Simulation before checking the connected API.', 400)
      return parseReadiness(await request<unknown>(source, '/readiness', undefined, signal))
    },
    overview: () => call<Overview>('/overview'),
    incidents: () => call<Incident[]>('/incidents'),
    incident: (id: string) => call<IncidentDetail>(`/incidents/${encodeURIComponent(id)}`),
    approvals: () => call<Approval[]>('/approvals'),
    executions: () => call<AgentExecution[]>('/agents/executions'),
    enterprise: (resource: string, params: URLSearchParams) => call<Page>(`/enterprise/${encodeURIComponent(resource)}?${params}`),
    start: async (scenario: SimulationScenarioId = defaultSimulationScenario, autonomyLevel?: SimulationAutonomyLevel) => {
      if (source.mode === 'connected' && (scenario !== defaultSimulationScenario || autonomyLevel !== undefined)) {
        throw new ApiError('This scenario or autonomy level is only available in Simulation mode.', 400)
      }
      const event_id = crypto.randomUUID()
      return call<Incident>(`/scenarios/${scenario}`, source.mode === 'simulation'
        ? { event_id, autonomy_level: autonomyLevel ?? defaultSimulationAutonomyLevel }
        : { event_id })
    },
    propose: (incident: string, quote: number) => call<Proposal>(`/incidents/${incident}/proposals`, { quote_id: quote }),
    decide: (approval: Approval, decision: 'APPROVED' | 'REJECTED') => call<Approval>(
      `/approvals/${approval.id}/decision`, { decision, digest: approval.digest },
    ),
    execute: (proposal: string) => call(`/proposals/${proposal}/execute`, {}),
    receive: (incident: string) => call(`/incidents/${incident}/goods-received`, {}),
    injectSimulatedFailure: (enabled: boolean) => call('/simulation/failure', { enabled }),
    simulationControls: () => call<{ tool_failure: boolean }>('/simulation/controls'),
  }
}
