import {
  parseApproval, parseApprovalDecision, parseCatalog, parseEvidence, parseExecution, parseIdentity, parseIncident, parseIncidentDetail, parseOrder, parseRuntimeEvidence, parseSummary,
  type StartCommand,
} from './contracts/api'
import { list } from './contracts/validate'

export class RequestError extends Error {
  readonly uncertain: boolean
  readonly status: number | null
  constructor(message: string, uncertain = false, status: number | null = null) {
    super(message)
    this.name = 'RequestError'
    this.uncertain = uncertain
    this.status = status
  }
}

export function createApi(getToken: () => Promise<string>, transport: typeof fetch = fetch) {
  async function request<T>(path: string, parse: (value: unknown) => T, signal?: AbortSignal, body?: unknown): Promise<T> {
    let token: string
    try { token = await getToken() }
    catch { throw new RequestError('Authentication needs attention. Sign in again before retrying; no request was sent.') }
    const mutation = body !== undefined
    let response: Response
    try {
      response = await transport(`/api${path}`, {
        method: mutation ? 'POST' : 'GET', credentials: 'omit', cache: 'no-store', redirect: 'error',
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(mutation ? { 'Content-Type': 'application/json' } : {}) },
        body: mutation ? JSON.stringify(body) : undefined,
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
      })
    } catch {
      throw new RequestError(mutation
        ? 'The response was lost. This command may have completed. Reconcile the reference below; do not submit it again.'
        : 'The Connected API is unavailable. Retry reads or explicitly open the independent Simulation.', mutation)
    }
    if (!response.ok) {
      const uncertain = mutation && (response.status >= 500 || response.status === 408)
      throw new RequestError(response.status === 401 || response.status === 403
        ? 'The API did not authorize this request. Sign in with an authorized account; browser roles cannot grant access.'
        : uncertain ? 'The API could not confirm the command outcome. Reconcile before any further action.'
          : `The API rejected this request (HTTP ${response.status}). Refresh server records before taking another action.`, uncertain, response.status)
    }
    try {
      if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Not JSON.')
      return parse(await response.json())
    } catch {
      throw new RequestError(mutation
        ? 'The API returned an invalid command response. The outcome is uncertain; reconcile before continuing.'
        : 'The API returned an invalid response. No replacement or simulated data was used.', mutation)
    }
  }
  return {
    me: (signal: AbortSignal) => request('/me', parseIdentity, signal),
    runtime: (signal: AbortSignal) => request('/connected/runtime', parseRuntimeEvidence, signal),
    incidents: (signal: AbortSignal, industryId?: string) => request(`/incidents${industryId ? `?industry_id=${encodeURIComponent(industryId)}` : ''}`, (value) => list(value, parseIncident), signal),
    incident: (id: string, signal: AbortSignal) => request(`/incidents/${encodeURIComponent(id)}`, parseIncidentDetail, signal),
    approvals: (signal: AbortSignal) => request('/approvals', (value) => list(value, parseApproval), signal),
    executions: (signal: AbortSignal) => request('/agents/executions', (value) => list(value, parseExecution), signal),
    catalog: (signal: AbortSignal) => request('/connected/catalog', parseCatalog, signal),
    summary: (signal: AbortSignal) => request('/connected/summary', parseSummary, signal),
    evidence: (id: string, signal: AbortSignal) => request(`/connected/incidents/${encodeURIComponent(id)}/evidence`, parseEvidence, signal),
    start: (command: StartCommand) => request(
      `/connected/scenarios/${encodeURIComponent(command.industryId)}/${encodeURIComponent(command.scenarioId)}`, parseIncident, undefined,
      { event_id: command.eventId, autonomy_level: command.level, inject_failure: command.injectFailure, reset_baseline: command.resetBaseline },
    ),
    decide: (id: string, decision: 'APPROVED' | 'REJECTED', digest: string) => request(`/approvals/${encodeURIComponent(id)}/decision`, (value) => {
      const result = parseApprovalDecision(value)
      if (result.id !== id || result.digest !== digest || result.status !== decision) throw new Error('Mismatched decision confirmation.')
      return result
    }, undefined, { decision, digest }),
    receive: (incidentId: string) => request(`/incidents/${encodeURIComponent(incidentId)}/goods-received`, parseOrder, undefined, {}),
  }
}

export type ConnectedApi = ReturnType<typeof createApi>
