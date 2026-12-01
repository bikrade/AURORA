import type { IncidentDetail } from '../../services/api'
import type { DataMode } from '../../services/data-source'
import { simulationAutonomyLabel, type SimulationAutonomyLevel } from '../../services/simulation-autonomy'
import type { SimulationIndustry } from '../../services/simulation-scenarios'
import { simulationAgentRoster } from '../../services/simulation-story'
import { label, money } from '../../lib/format'
import type { BriefingAct } from '../briefing/context'
import type { ServiceId } from './services'

export type GalleryOrigin = { incidentId?: string; industryPreview?: string; briefingAct?: BriefingAct }
export type GalleryContext = { industry?: SimulationIndustry; level: SimulationAutonomyLevel; incident?: IncidentDetail; source: DataMode | null }

const terminal = new Set(['OBSERVED', 'RECOMMENDED', 'RESOLVED', 'LIMIT_BLOCKED', 'REJECTED'])
export const isArchitectureOutcome = (status: string) => terminal.has(status)

export function executionOutcome(context: GalleryContext, outcomeFailed: boolean) {
  const { industry, incident } = context
  const scenario = industry?.scenarios[incident?.scenario_id ?? 'supplier-disruption']
  const simulated = context.source === 'simulation'
  const stopped = incident?.status === 'LIMIT_BLOCKED' || incident?.status === 'REJECTED'
  const provenance = outcomeFailed ? 'Recorded outcome unavailable'
    : incident ? simulated ? 'Recorded browser simulation' : 'Recorded connected backend'
      : 'Illustrative scenario, not a recorded result'
  const operational = stopped ? 'Policy stop · No write authorized' : incident?.status === 'RESOLVED' ? 'Recovery recorded'
    : incident?.order ? 'Action recorded' : incident ? 'No action executed' : 'No recorded operational outcome'
  const boundary = context.level === 'L1' ? 'Observe only. No recommendation or transaction.'
    : context.level === 'L2' ? 'Recommend only. No approval request or transaction.'
      : context.level === 'L3' ? 'A human decision is required before execution.'
        : 'An allowed action may execute within limits without approval; otherwise it stops.'
  return {
    provenance, operational, boundary, autonomy: simulationAutonomyLabel(context.level),
    business: incident ? `${incident.title} · ${label(incident.status)}` : scenario?.name ?? 'Assess an enterprise disruption',
    value: incident?.order ? `${money(incident.order.total_cents)} ${simulated ? 'simulated' : 'recorded'} action value` : 'No executed value to report',
  }
}

export function industryRoleName(nodeId: string, context: GalleryContext) {
  const role = context.industry && /^agent-[0-3]$/.test(nodeId) && simulationAgentRoster(context.industry)[Number(nodeId.at(-1))]
  return role ? `${role.name} Agent` : undefined
}

export function autonomyHighlight(context: GalleryContext): Set<string> {
  const read = ['sense', 'plan', 'ground', 'collaborate', 'oversight']
  const { level, incident } = context
  if (level === 'L1' || level === 'L2') return new Set(read)
  const governed = [...read, 'govern', ...(level === 'L3' ? ['approve'] : [])]
  if (incident && !incident.order) return new Set(governed)
  return new Set([...governed, 'execute', 'mirror', 'verify'])
}

export function serviceExample(service: ServiceId, context: GalleryContext): string {
  const { industry, incident } = context
  if (!industry) return 'Example: an operations signal needs permitted business context and a policy decision before any consequential action.'
  const scenario = industry.scenarios[incident?.scenario_id ?? 'supplier-disruption']
  switch (service) {
    case 'fabricIQ': case 'ontology': case 'fabricAgents': case 'onelake':
      return `Relate forecast workload and available ${industry.terms.buffer} for ${scenario.product.name} using shared business definitions.`
    case 'foundryIQ': case 'context':
      return `Retrieve the approved procedures and eligibility rules for ${scenario.name}, subject to the caller’s permissions.`
    case 'workIQ':
      return `Find the responsible decision-maker and relevant internal collaboration for ${scenario.name}, within the user’s access.`
    case 'webIQ':
      return `Use approved public sources for external context on ${scenario.name}. Public signals never approve a business action.`
    case 'role': case 'framework': case 'harness':
      return `Coordinate ${industry.name} specialist contributions to ${scenario.name}. AURORA currently scripts each contribution in the browser demo.`
    case 'policy': case 'approve': case 'transaction':
      return `Check the requested ${industry.terms.action === 'mitigation' ? 'response' : 'purchase'} for eligibility, exact parameters and budget. Pause for a human when required.`
    case 'registry': case 'agent365': case 'observability':
      return `For independently published ${industry.name} agents, record ownership and configure supported signals. Demo roles are not registered agents.`
    default:
      return `In ${scenario.name}, use this capability only after its permissions and configuration are verified. No integration is implied by the demo.`
  }
}
