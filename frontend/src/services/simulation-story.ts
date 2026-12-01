import { money, number } from '../lib/format'
import type { IncidentDetail, IncidentTimelineEvent, SupplierOption } from './api'
import type { SimulationIndustry, SimulationScenario, SimulationTerms, SimulationTimeUnit } from './simulation-scenarios'

export const simulationAgentRoles = [
  { id: 'chief-operating', name: 'Chief Operating', shortName: 'Operating lead' },
  { id: 'supply-chain', name: 'Supply Chain', shortName: 'Supply chain' },
  { id: 'procurement', name: 'Procurement', shortName: 'Procurement' },
  { id: 'finance', name: 'Finance', shortName: 'Finance' },
] as const

export type SimulationAgentId = (typeof simulationAgentRoles)[number]['id']
export type SimulationAgentNote = { id: SimulationAgentId; takeaway: string }

const marketList = new Intl.ListFormat('en-US')
const daysFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

export function formatDuration(count: number, unit: SimulationTimeUnit = 'day'): string {
  return `${daysFormat.format(count)} ${unit}${count === 1 ? '' : 's'}`
}

export function simulationAgentRoster(industry: SimulationIndustry) {
  return simulationAgentRoles.map((role) => {
    const specialist = role.id === 'chief-operating' ? undefined : industry.specialists?.[role.id]
    return specialist ? { ...role, name: specialist.name, shortName: specialist.shortName } : role
  })
}

export function costAdvantage(options: SupplierOption[], recommended: SupplierOption): number | undefined {
  const next = options.filter((option) => option.eligible && option.quote_id !== recommended.quote_id)
    .sort((left, right) => left.business_cost_cents - right.business_cost_cents)[0]
  return next ? next.business_cost_cents - recommended.business_cost_cents : undefined
}

export function simulationRoleForEvent(event: IncidentTimelineEvent, roles: ReturnType<typeof simulationAgentRoster>) {
  return roles.find((role) => event.agent ? event.agent.id === role.id : event.actor === `Simulated ${role.name} Agent`)
}

export function simulationRunIsWorking(status: string): boolean {
  return ['DETECTED', 'ASSESSING', 'PLANNING'].includes(status)
}

export function simulationAgentTakeaways(incident: IncidentDetail, scenario: SimulationScenario, terms: SimulationTerms): Record<SimulationAgentId, string> {
  const { markets, options, recommended_quote_id } = incident.analysis
  const time = scenario.time_unit ?? 'day'
  const mitigation = terms.action === 'mitigation'
  const coverage = Math.min(...markets.map((market) => Number(market.coverage_days)))
  const lowestCoverMarkets = markets.filter((market) => Number(market.coverage_days) === coverage).map((market) => market.country)
  const supply = incident.order?.status !== 'RECEIVED' && Number.isFinite(coverage)
    ? `${formatDuration(coverage, time)} of ${terms.buffer} cover in ${marketList.format(lowestCoverMarkets)}`
    : `Available ${terms.buffer} and forecast checked for the affected ${terms.locations}`
  const scope = `${marketList.format(markets.map((market) => market.country))} in scope for the ${incident.disruption_days}-${time} window`
  if (incident.autonomy_level === 'L1') return {
    'chief-operating': scope,
    'supply-chain': supply,
    procurement: mitigation ? 'Signal monitored without selecting a runbook' : 'Signal monitored without seeking supplier quotes',
    finance: `${number(scenario.markets.reduce((total, market) => total + market.recent_sales_per_day, 0))} units/${time} in recent simulated ${terms.activity}`,
  }
  const eligible = options.filter((option) => option.eligible)
  const fastest = eligible.sort((left, right) => left.lead_days - right.lead_days)[0]
  const excludedCount = options.length - eligible.length
  const recommended = options.find((option) => option.quote_id === recommended_quote_id)
  const advantage = recommended && costAdvantage(options, recommended)
  return {
    'chief-operating': scope,
    'supply-chain': supply,
    procurement: fastest?.response ? `${fastest.response}: ${formatDuration(fastest.lead_days, time)} to effectiveness`
      : fastest ? `${fastest.supplier} can deliver in ${formatDuration(fastest.lead_days, time)}${excludedCount > 0 ? `; ${excludedCount} ineligible ${excludedCount === 1 ? 'quote' : 'quotes'} excluded` : ''}`
        : 'No eligible response option',
    finance: advantage !== undefined && advantage > 0
      ? `${money(advantage)} lower estimated total cost than the next-best ${mitigation ? 'plan' : 'quote'}`
      : recommended ? `${money(recommended.business_cost_cents)} lowest estimated total cost` : 'No eligible response to recommend',
  }
}
