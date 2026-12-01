import { defaultSimulationIndustry, isSimulationIndustryId, type SimulationIndustryId } from './simulation-industries'

export type DataMode = 'simulation' | 'connected'

export type DataSource = { mode: 'connected' } | { mode: 'simulation'; industry: SimulationIndustryId }

export function simulationBasePath(industry: SimulationIndustryId): string {
  return industry === defaultSimulationIndustry ? '' : `/demo/${industry}`
}

export function simulationIndustryFromPath(path: string): SimulationIndustryId {
  const [, prefix, industry] = path.split('/')
  return prefix === 'demo' && isSimulationIndustryId(industry) ? industry : defaultSimulationIndustry
}

export function isWorkspacePath(path: string, base: string): boolean {
  return base ? path === base || path.startsWith(`${base}/`) : path !== '/demo' && !path.startsWith('/demo/')
}

export function reportConnectionFailure(message: string): void {
  window.dispatchEvent(new CustomEvent('aurora:connection-failed', { detail: message }))
}
