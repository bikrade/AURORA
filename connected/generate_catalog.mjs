// Generates the Connected scenario catalog from the frozen Simulation source, including
// the Simulation's own analysis and L1–L4 outcomes as a parity oracle. Never edits frontend/.
// Usage: npm ci --prefix frontend && node connected/generate_catalog.mjs
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const { runnerImport } = await import(createRequire(`${root}frontend/package.json`).resolve('vite'))
const load = async (path) => (await runnerImport(`${root}${path}`, { configFile: false, logLevel: 'error' })).module

const sources = ['simulation', 'simulation-industries', 'simulation-scenarios', 'simulation-story', 'simulation-autonomy', 'scenario-catalog']
  .map((name) => `frontend/src/services/${name}.ts`).concat('frontend/contracts/aurora_contracts/scenarios.v1.json')

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
}
let clock = Date.parse('2026-12-01T00:00:00Z')
Date.now = () => clock

const { simulationIndustries } = await load('frontend/src/services/simulation-industries.ts')
const { analyzeSimulationScenario } = await load('frontend/src/services/simulation-scenarios.ts')
const { simulationRequest, resetSimulation } = await load('frontend/src/services/simulation.ts')

const countryIds = { SG: 1, MY: 2, ID: 3, TH: 4, VN: 5, PH: 6 }
// Retail reuses its seeded partners; other industries take reserved seed rows.
const retailSuppliers = { 1: 1, 2: 2, 3: 3, 4: 4, 6: 6, 50: 50 }
const operations = Object.keys(simulationIndustries).filter((id) => id !== 'retail')
const defaultSpecialists = {
  'supply-chain': { name: 'Supply Chain', shortName: 'Supply chain', responsibility: 'Tracks stock cover, demand and affected locations', tools: ['Inventory', 'Demand forecast', 'Stock cover'] },
  procurement: { name: 'Procurement', shortName: 'Procurement', responsibility: 'Compares approved suppliers and quotes', tools: ['Approved suppliers', 'Contracts', 'Quotes'] },
  finance: { name: 'Finance', shortName: 'Finance', responsibility: 'Estimates exposure and checks the budget', tools: ['Delay exposure', 'Purchase cost', 'Available budget'] },
}

async function outcomes(industry, scenarioId) {
  const result = {}
  for (const level of ['L1', 'L2', 'L3', 'L4']) {
    resetSimulation(industry)
    const started = await simulationRequest(industry, `/scenarios/${scenarioId}`, { autonomy_level: level })
    clock += 60_000
    const incident = await simulationRequest(industry, `/incidents/${started.id}`)
    const approvals = await simulationRequest(industry, '/approvals')
    result[level] = {
      status: incident.status,
      total_cents: incident.proposal?.total_cents ?? null,
      required_role: approvals[0]?.required_role ?? null,
    }
  }
  return result
}

const industries = {}
let quoteId = 101
for (const [industryId, industry] of Object.entries(simulationIndustries)) {
  const operationsIndex = operations.indexOf(industryId)
  const supplierId = (id) => industryId === 'retail' ? retailSuppliers[id] : 35 + operationsIndex * 3 + (id - 1)
  const scenarios = {}
  for (const [index, [scenarioId, scenario]] of Object.entries(industry.scenarios).entries()) {
    const retailBaseline = industryId === 'retail' && scenarioId === 'supplier-disruption'
    const analysis = analyzeSimulationScenario(scenario, industry)
    const supplierNames = Object.fromEntries(industry.suppliers.map((supplier) => [supplier.name, supplierId(supplier.id)]))
    scenarios[scenarioId] = {
      name: scenario.name, event_type: scenario.event_type, time_unit: scenario.time_unit ?? 'day',
      title: scenario.title, description: scenario.description, source: scenario.source,
      window_label: scenario.window_label, periods: scenario.days, plan: scenario.plan,
      unit_label: scenario.unit_label ?? 'units',
      product: {
        ...scenario.product,
        id: industryId === 'retail' ? index + 1 : 486 + operationsIndex * 3 + index,
      },
      exposure_per_unit_cents: scenario.exposure_per_unit_cents ?? scenario.product.price_cents,
      markets: scenario.markets.map((market) => {
        const location = industry.locations[market.country_id - 1]
        return {
          country_id: countryIds[location.code], code: location.code, site: location.name,
          stock: market.stock, daily_demand: market.daily_demand, recent_daily_quantity: market.recent_sales_per_day,
        }
      }),
      quotes: scenario.quotes.map((quote, quoteIndex) => ({
        id: retailBaseline ? quoteIndex + 1 : quoteId++,
        supplier_id: supplierId(quote.supplier.id), supplier: quote.supplier.name,
        country_id: countryIds[industry.locations[quote.supplier.country_id - 1].code],
        reliability_bps: quote.supplier.reliability_bps, restricted: quote.supplier.restricted,
        lead_periods: quote.lead_days, total_cents: quote.total_cents, response: quote.response ?? null,
      })),
      expected: {
        at_risk_cents: analysis.at_risk_cents,
        quantity: analysis.at_risk_units,
        recommended_supplier_id: supplierNames[analysis.options.find((option) => option.quote_id === analysis.recommended_quote_id)?.supplier] ?? null,
        options: analysis.options.map((option) => ({
          supplier_id: supplierNames[option.supplier], total_cents: option.total_cents, eligible: option.eligible,
          lost_revenue_cents: option.lost_revenue_cents, business_cost_cents: option.business_cost_cents,
        })),
        outcomes: await outcomes(industryId, scenarioId),
      },
    }
  }
  industries[industryId] = {
    name: industry.name, description: industry.description, scope: industry.scope,
    boundary: industry.boundary ?? 'Synthetic records only. No payment or live supplier system is contacted.',
    terms: { ...industry.terms, action: industry.terms.action ?? 'purchase' },
    specialists: industry.specialists ?? defaultSpecialists,
    budget_id: industryId === 'retail' ? 1 : 2 + operationsIndex,
    scenarios,
  }
}

const sha256 = Object.fromEntries(sources.map((path) => [path, createHash('sha256').update(readFileSync(`${root}${path}`)).digest('hex')]))
writeFileSync(`${root}backend/src/aurora/industries.json`, `${JSON.stringify({ schema_version: 1, sha256, industries }, null, 1)}\n`)
console.log(`Wrote ${Object.keys(industries).length} industries, ${Object.values(industries).reduce((total, item) => total + Object.keys(item.scenarios).length, 0)} scenarios.`)
