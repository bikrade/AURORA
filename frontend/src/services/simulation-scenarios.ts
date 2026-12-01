import type { IncidentDetail, SupplierOption } from './api'

const retailMarkets = [
  { country: 'Singapore', code: 'SG' },
  { country: 'Malaysia', code: 'MY' },
  { country: 'Indonesia', code: 'ID' },
  { country: 'Thailand', code: 'TH' },
  { country: 'Vietnam', code: 'VN' },
  { country: 'Philippines', code: 'PH' },
]

export interface SimulationSupplier {
  id: number
  name: string
  country_id: number
  reliability_bps: number
  restricted: boolean
}

const retailSuppliers = {
  mekong: { id: 1, name: 'Mekong Manufacturing', country_id: 5, reliability_bps: 9500, restricted: false },
  straits: { id: 2, name: 'Straits Supply Partners', country_id: 2, reliability_bps: 9800, restricted: false },
  siam: { id: 3, name: 'Siam Distribution Group', country_id: 4, reliability_bps: 9600, restricted: false },
  nusantara: { id: 4, name: 'Nusantara Wholesale', country_id: 3, reliability_bps: 9200, restricted: false },
  manila: { id: 6, name: 'Manila Supply Partners', country_id: 6, reliability_bps: 9700, restricted: false },
  restricted: { id: 50, name: 'Restricted Test Supplier', country_id: 6, reliability_bps: 8000, restricted: true },
} satisfies Record<string, SimulationSupplier>

type MarketStock = Pick<IncidentDetail['analysis']['markets'][number], 'country_id' | 'stock' | 'daily_demand'>
export type SimulationReading = MarketStock & { recent_sales_per_day: number }
export type SimulationLocation = { country: string; name: string; code: string }
export type SimulationTimeUnit = 'day' | 'hour'
export type SpecialistId = 'supply-chain' | 'procurement' | 'finance'
export type SimulationSpecialist = { name: string; shortName: string; responsibility: string; tools: string[] }

export interface SimulationTerms {
  buffer: 'stock' | 'capacity'
  locations: 'markets' | 'sites'
  activity: 'sales' | 'usage'
  impact: 'sales' | 'delay cost'
  action?: 'mitigation'
}

export interface SimulationScenario {
  name: string
  title: string
  description: string
  source: string
  event_type: string
  window_label: string
  days: number
  plan: string
  product: IncidentDetail['analysis']['product'] & { category: string; price_cents: number; cost_cents: number }
  markets: SimulationReading[]
  quotes: { id: number; supplier: SimulationSupplier; lead_days: number; total_cents: number; response?: string }[]
  exposure_per_unit_cents?: number
  time_unit?: SimulationTimeUnit
  unit_label?: string
}

export const defaultSimulationScenario = 'supplier-disruption'
export const simulationScenarioIds = [defaultSimulationScenario, 'demand-surge', 'stock-discrepancy'] as const
export type SimulationScenarioId = (typeof simulationScenarioIds)[number]

export interface SimulationIndustry {
  name: string
  description: string
  scope: string
  boundary?: string
  revision?: number
  specialists?: Record<SpecialistId, SimulationSpecialist>
  terms: SimulationTerms
  locations: readonly SimulationLocation[]
  suppliers: readonly SimulationSupplier[]
  scenarios: Record<SimulationScenarioId, SimulationScenario>
}

const retailScenarios = {
  'supplier-disruption': {
    name: 'Supplier Disruption',
    title: 'Vietnam supplier disruption',
    description: 'A 14-day supplier interruption puts air purifier sales in Singapore and Malaysia at risk. See how each level handles a high-value replenishment.',
    source: 'Simulated supplier outage alert',
    event_type: 'SupplierDisruptionDetected',
    window_label: 'Disruption window',
    days: 14,
    plan: 'Assess stock during the supplier outage and compare eligible replacements.',
    product: { id: 1, sku: 'AUR-0001', name: 'Aurora Smart Air Purifier', category: 'Home & Living', price_cents: 12000, cost_cents: 7000 },
    markets: [
      { country_id: 1, stock: 150, daily_demand: 50, recent_sales_per_day: 48 },
      { country_id: 2, stock: 150, daily_demand: 50, recent_sales_per_day: 46 },
    ],
    quotes: [
      { id: 1, supplier: retailSuppliers.straits, lead_days: 2, total_cents: 4200000 },
      { id: 2, supplier: retailSuppliers.siam, lead_days: 5, total_cents: 3800000 },
      { id: 3, supplier: retailSuppliers.nusantara, lead_days: 8, total_cents: 3500000 },
      { id: 4, supplier: retailSuppliers.restricted, lead_days: 2, total_cents: 3000000 },
    ],
  },
  'demand-surge': {
    name: 'Promotion Demand Surge',
    title: 'Thailand and Indonesia promotion demand surge',
    description: 'A seven-day promotion accelerates portable fan sales in Thailand and Indonesia. Find a supplier that can deliver before stock runs out without paying for unnecessary rush shipping.',
    source: 'Simulated promotion forecast alert',
    event_type: 'PromotionDemandSurgeDetected',
    window_label: 'Promotion window',
    days: 7,
    plan: 'Use the promotion forecast to size replenishment and protect both markets.',
    product: { id: 2, sku: 'AUR-0002', name: 'Aurora Portable Fan', category: 'Home & Living', price_cents: 4500, cost_cents: 2200 },
    markets: [
      { country_id: 4, stock: 160, daily_demand: 80, recent_sales_per_day: 35 },
      { country_id: 3, stock: 120, daily_demand: 60, recent_sales_per_day: 30 },
    ],
    quotes: [
      { id: 5, supplier: retailSuppliers.siam, lead_days: 2, total_cents: 1470000 },
      { id: 6, supplier: retailSuppliers.nusantara, lead_days: 4, total_cents: 1260000 },
      { id: 7, supplier: retailSuppliers.straits, lead_days: 1, total_cents: 1610000 },
    ],
  },
  'stock-discrepancy': {
    name: 'Warehouse Stock Discrepancy',
    title: 'Philippines warehouse stock discrepancy',
    description: 'A warehouse count in the Philippines finds 24 work lights on hand when records show 120. Compare how each level handles a low-value replenishment.',
    source: 'Simulated warehouse cycle count alert',
    event_type: 'WarehouseStockDiscrepancyDetected',
    window_label: 'Replenishment window',
    days: 5,
    plan: 'Use the verified cycle count instead of the book balance to size a policy-eligible replenishment.',
    product: { id: 3, sku: 'AUR-0003', name: 'Aurora Rechargeable Work Light', category: 'Electronics', price_cents: 3500, cost_cents: 1800 },
    markets: [{ country_id: 6, stock: 24, daily_demand: 24, recent_sales_per_day: 22 }],
    quotes: [
      { id: 8, supplier: retailSuppliers.manila, lead_days: 1, total_cents: 240000 },
      { id: 9, supplier: retailSuppliers.straits, lead_days: 3, total_cents: 192000 },
    ],
  },
} satisfies SimulationIndustry['scenarios']

export function isSimulationScenarioId(value: unknown): value is SimulationScenarioId {
  return simulationScenarioIds.some((id) => id === value)
}

export const retailSimulation: SimulationIndustry = {
  name: 'Retail',
  description: 'Commerce and supply chain',
  scope: 'Asia retail & distribution',
  terms: { buffer: 'stock', locations: 'markets', activity: 'sales', impact: 'sales' },
  locations: retailMarkets.map((market) => ({ ...market, name: market.country })),
  suppliers: Object.values(retailSuppliers),
  scenarios: retailScenarios,
}

export function replenishmentUnits(market: MarketStock, periods: number): number {
  return Math.max(0, periods * market.daily_demand - market.stock)
}

export function analyzeSimulationScenario(scenario: SimulationScenario, industry: SimulationIndustry, includeQuotes = true): IncidentDetail['analysis'] {
  const { id, name, sku, price_cents } = scenario.product
  const exposurePerUnit = scenario.exposure_per_unit_cents ?? price_cents
  // The shared API keeps its day-based field names; each demo uses a single time unit.
  const uncoveredUnits = (periods: number) => scenario.markets.reduce((total, market) => total + replenishmentUnits(market, periods), 0)
  const quantity = uncoveredUnits(scenario.days)
  const options = includeQuotes ? scenario.quotes.map(({ id: quote_id, supplier, lead_days, total_cents, response }): SupplierOption => {
    const lost_revenue_cents = uncoveredUnits(Math.min(lead_days, scenario.days)) * exposurePerUnit
    return {
      quote_id, supplier_id: supplier.id, supplier: supplier.name,
      country: industry.locations[supplier.country_id - 1].country, quantity, total_cents, lead_days,
      reliability_bps: supplier.reliability_bps, eligible: !supplier.restricted,
      lost_revenue_cents, business_cost_cents: total_cents + lost_revenue_cents,
      ...(response && { response }),
    }
  }) : []
  const recommended = options.filter((option) => option.eligible)
    .sort((left, right) => left.business_cost_cents - right.business_cost_cents)[0]
  return {
    product: { id, name, sku },
    markets: scenario.markets.map(({ country_id, stock, daily_demand }) => ({
      country_id, stock, daily_demand, country: industry.locations[country_id - 1].name,
      code: industry.locations[country_id - 1].code,
      coverage_days: (stock / daily_demand).toFixed(2),
    })),
    options, recommended_quote_id: recommended?.quote_id ?? null,
    at_risk_cents: quantity * exposurePerUnit,
    at_risk_units: quantity,
    methodology: includeQuotes ? `Simulated ${industry.terms.action === 'mitigation' ? 'response' : 'procurement'} cost + ${industry.terms.impact === 'sales' ? 'forecast lost revenue' : 'estimated cost for uncovered demand'} before fulfillment. Fixed scenario inputs; not actual enterprise evidence.`
      : `Observed ${industry.terms.buffer} and forecast demand use fixed simulation inputs. Supplier quotes are not evaluated.`,
  }
}
