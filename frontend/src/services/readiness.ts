import { defaultSimulationScenario } from './simulation-scenarios'

export const capabilityLabels = {
  api: 'Backend API',
  'user-auth': 'User authentication',
  'local-data': 'Operational data',
  'azure-sql': 'Azure SQL',
  'service-bus': 'Azure Service Bus',
  'durable-task': 'Azure Durable Task Scheduler',
  'foundry-model': 'Foundry model',
  agents: 'Foundry agent deployments',
  mcp: 'Enterprise MCP tools',
  fabric: 'Microsoft Fabric workspace',
  mirroring: 'Fabric Mirroring',
  'fabric-iq': 'Fabric IQ',
  'foundry-iq': 'Foundry IQ',
  'agent-365': 'Microsoft Agent 365',
  observability: 'Cloud observability',
}

export const readinessLabels = {
  ready: 'Ready',
  degraded: 'Degraded',
  'not-configured': 'Not configured',
  unavailable: 'Unavailable',
  'not-required': 'Not required',
}

type CapabilityId = keyof typeof capabilityLabels
type ReadinessStatus = keyof typeof readinessLabels

interface CapabilityCheck {
  id: CapabilityId
  status: ReadinessStatus
  detail: string
}

interface ReadyScenario {
  industry_id: 'retail'
  scenario_id: typeof defaultSimulationScenario
}

export interface DeploymentReadiness {
  schema_version: 1
  profile: 'local-rehearsal'
  deployment_status: 'local-only'
  checked_at: string
  data_source: 'synthetic' | 'enterprise'
  checks: CapabilityCheck[]
  available_scenarios: ReadyScenario[]
}

export const localRequirements = ['api', 'user-auth', 'local-data'] as const

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isCapabilityId = (id: unknown): id is CapabilityId => typeof id === 'string' && Object.hasOwn(capabilityLabels, id)
const isStatus = (status: unknown): status is ReadinessStatus => typeof status === 'string' && Object.hasOwn(readinessLabels, status)
const isCheck = (value: unknown): value is CapabilityCheck =>
  isRecord(value) && isCapabilityId(value.id) && isStatus(value.status) && typeof value.detail === 'string'
const isScenario = (value: unknown): value is ReadyScenario =>
  isRecord(value) && value.industry_id === 'retail' && value.scenario_id === defaultSimulationScenario

export function parseReadiness(value: unknown): DeploymentReadiness {
  const invalid = () => new Error('The API did not return valid AURORA readiness evidence. Check the backend version and retry.')
  if (!isRecord(value) || value.schema_version !== 1 || value.profile !== 'local-rehearsal'
    || value.deployment_status !== 'local-only' || typeof value.checked_at !== 'string'
    || !Number.isFinite(Date.parse(value.checked_at)) || (value.data_source !== 'synthetic' && value.data_source !== 'enterprise')
    || !Array.isArray(value.checks) || !value.checks.every(isCheck)
    || !Array.isArray(value.available_scenarios) || !value.available_scenarios.every(isScenario)
    || value.available_scenarios.length > 1) throw invalid()

  const checks = new Map(value.checks.map((check) => [check.id, check]))
  if (checks.size !== value.checks.length || checks.size !== Object.keys(capabilityLabels).length
    || (value.available_scenarios.length && !localRequirements.every((id) => checks.get(id)?.status === 'ready'))
    || value.checks.some(({ id, status }) => status === 'ready' && !localRequirements.some((required) => required === id))) throw invalid()
  return {
    schema_version: value.schema_version, profile: value.profile, deployment_status: value.deployment_status,
    checked_at: value.checked_at, data_source: value.data_source,
    checks: value.checks, available_scenarios: value.available_scenarios,
  }
}
