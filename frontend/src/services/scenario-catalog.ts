import catalog from '../../contracts/aurora_contracts/scenarios.v1.json'

export type SimulationIndustryId = keyof typeof catalog.industries
export type SimulationScenarioId = keyof typeof catalog.industries.retail.scenarios
export type SimulationTimeUnit = 'day' | 'hour'

export const defaultSimulationIndustry = 'retail' satisfies SimulationIndustryId
export const defaultSimulationScenario = 'supplier-disruption' satisfies SimulationScenarioId
export const industryCatalog = catalog.industries

export function isSimulationIndustryId(value: unknown): value is SimulationIndustryId {
  return typeof value === 'string' && Object.hasOwn(industryCatalog, value)
}

export function isSimulationScenarioId(value: unknown): value is SimulationScenarioId {
  return typeof value === 'string' && Object.hasOwn(industryCatalog.retail.scenarios, value)
}

export const simulationIndustryIds = Object.keys(industryCatalog).filter(isSimulationIndustryId)
export const simulationScenarioIds = Object.keys(industryCatalog.retail.scenarios).filter(isSimulationScenarioId)

export function scenarioMetadata(industry: SimulationIndustryId, scenario: SimulationScenarioId): {
  name: string; event_type: string; time_unit: SimulationTimeUnit
} {
  const { name, event_type, time_unit } = industryCatalog[industry].scenarios[scenario]
  if (time_unit !== 'day' && time_unit !== 'hour') throw new Error(`Unknown time unit for ${industry}/${scenario}.`)
  return { name, event_type, time_unit }
}
