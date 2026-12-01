import { retailSimulation, simulationScenarioIds, type SimulationIndustry, type SimulationReading, type SimulationScenario } from './simulation-scenarios'

type SiteId = 1 | 2 | 3
type CaseSeed = Omit<SimulationScenario, 'product' | 'quotes' | 'exposure_per_unit_cents'> & {
  asset: string
  category: string
  unitCostUSD: number
  delayCostPerUnitUSD: number
  quotes: readonly (readonly [provider: SiteId, leadPeriods: number, totalUSD: number, response?: string])[]
}

type IndustrySeed = Pick<SimulationIndustry, 'name' | 'description' | 'scope' | 'boundary' | 'revision' | 'specialists'> & {
  code: string
  buffer: 'stock' | 'capacity'
  action?: 'mitigation'
  sites: readonly [string, string, string]
  providers: readonly [string, string, string]
  cases: readonly [CaseSeed, CaseSeed, CaseSeed]
}

function reading(country_id: SiteId, stock: number, daily_demand: number, recentUsage: number): SimulationReading {
  return { country_id, stock, daily_demand, recent_sales_per_day: recentUsage }
}

function defineOperationsIndustry({ code, buffer, action, sites, providers, cases, ...identity }: IndustrySeed): SimulationIndustry {
  const locations = [
    { country: 'Singapore', code: 'SG', name: sites[0] },
    { country: 'Malaysia', code: 'MY', name: sites[1] },
    { country: 'Philippines', code: 'PH', name: sites[2] },
  ]
  const suppliers = providers.map((name, index) => ({
    id: index + 1, name, country_id: index + 1, reliability_bps: [9800, 9500, 9900][index], restricted: false,
  }))
  const scenario = ({ asset, category, unitCostUSD, delayCostPerUnitUSD, quotes, ...facts }: CaseSeed, index: number): SimulationScenario => ({
    ...facts,
    product: { id: index + 1, name: asset, sku: `${code}-00${index + 1}`, category, price_cents: unitCostUSD * 100, cost_cents: unitCostUSD * 100 },
    exposure_per_unit_cents: delayCostPerUnitUSD * 100,
    quotes: quotes.map(([provider, lead_days, total, response], quoteIndex) => ({
      id: index * 10 + quoteIndex + 1, supplier: suppliers[provider - 1], lead_days, total_cents: total * 100,
      ...(response && { response }),
    })),
  })
  return {
    ...identity, locations, suppliers, terms: { buffer, locations: 'sites', activity: 'usage', impact: 'delay cost', action },
    scenarios: {
      [simulationScenarioIds[0]]: scenario(cases[0], 0),
      [simulationScenarioIds[1]]: scenario(cases[1], 1),
      [simulationScenarioIds[2]]: scenario(cases[2], 2),
    },
  }
}

export const simulationIndustries = {
  retail: retailSimulation,
  banking: defineOperationsIndustry({
    name: 'Banking', description: 'Payment continuity, onboarding and regulatory readiness', scope: 'Banking operations & controls', code: 'BNK', buffer: 'capacity', revision: 2,
    boundary: 'Synthetic operations only. No payment is released, account opened, customer record accessed or regulatory filing submitted.',
    sites: ['Singapore Payments Hub', 'Malaysia Operations Centre', 'Philippines Compliance Services'],
    providers: ['Meridian Banking Services', 'Harbour Managed Operations', 'Crescent Continuity Services'],
    specialists: {
      'supply-chain': { name: 'Banking Operations', shortName: 'Bank ops', responsibility: 'Monitors workloads, cutoffs and backlogs', tools: ['Queue forecasts', 'Processing capacity', 'Cutoff schedule'] },
      procurement: { name: 'Operational Risk & Controls', shortName: 'Risk & controls', responsibility: 'Checks approved options and operating constraints', tools: ['Approved providers', 'Service agreements', 'Control checklist'] },
      finance: { name: 'Financial Impact', shortName: 'Financial impact', responsibility: 'Estimates missed-cutoff and backlog costs', tools: ['Delay exposure', 'Contingency costs', 'Available budget'] },
    },
    cases: [
      {
        name: 'Payment Cutoff at Risk', title: 'Processing outage threatens the payment cutoff',
        description: 'The primary processing service goes down during the business day. Decide whether to reserve approved standby capacity before the cutoff, without releasing any payment.',
        source: 'Simulated payment processing outage', event_type: 'PaymentProcessingOutage', window_label: 'Cutoff window',
        days: 8, time_unit: 'hour', unit_label: 'payment instructions',
        plan: 'Verify the queue and cutoff, then compare approved continuity providers. The decision reserves capacity only; it does not route or release payments.',
        asset: 'Standby payment-processing slots', category: 'Payment continuity', unitCostUSD: 17, delayCostPerUnitUSD: 85,
        markets: [reading(1, 440, 220, 210), reading(2, 320, 160, 148)], quotes: [[1, 2, 38000], [2, 4, 28000], [3, 1, 42000]],
      },
      {
        name: 'Digital Onboarding Backlog', title: 'Evidence review backlog threatens onboarding commitments',
        description: 'A successful acquisition campaign creates a surge in evidence reviews. Compare vetted review capacity to reduce delays without relaxing checks or approving accounts.',
        source: 'Simulated onboarding backlog forecast', event_type: 'OnboardingEvidenceBacklog', window_label: 'Onboarding service window',
        days: 6, unit_label: 'evidence reviews',
        plan: 'Size the evidence review queue and compare contracted support. Account decisions and required checks remain with the bank.',
        asset: 'Onboarding evidence review slots', category: 'Customer onboarding operations', unitCostUSD: 45, delayCostPerUnitUSD: 95,
        markets: [reading(1, 100, 50, 26), reading(2, 50, 25, 16)], quotes: [[1, 2, 13500], [2, 4, 10200], [3, 1, 15000]],
      },
      {
        name: 'Regulatory Evidence Deadline', title: 'Evidence checks fall behind ahead of a filing deadline',
        description: 'A reporting readiness check finds more evidence packs than the team can validate before close. Order a bounded review top-up without signing or submitting the filing.',
        source: 'Simulated filing readiness check', event_type: 'ReportingEvidenceGap', window_label: 'Filing preparation window',
        days: 5, unit_label: 'evidence validation checks',
        plan: 'Confirm the remaining validation queue and source approved support. Filing sign-off stays with the named human owner.',
        asset: 'Evidence validation checks', category: 'Regulatory reporting operations', unitCostUSD: 50, delayCostPerUnitUSD: 70,
        markets: [reading(3, 12, 12, 10)], quotes: [[1, 1, 2400], [3, 3, 1850]],
      },
    ],
  }),
  manufacturing: defineOperationsIndustry({
    name: 'Manufacturing', description: 'Factory operations and logistics', scope: 'Production & maintenance supply', code: 'MFG', buffer: 'stock',
    sites: ['Singapore Assembly Plant', 'Malaysia Production Plant', 'Philippines Maintenance Depot'],
    providers: ['Vector Industrial Supply', 'Summit Components', 'Pacific Plant Services'],
    cases: [
      {
        name: 'Assembly Bearing Delay', title: 'Bearing shipment delay threatens assembly',
        description: 'A shipment delay threatens two assembly lines. Balance expedited parts against the estimated cost of slowing production.',
        source: 'Simulated component shipment delay', event_type: 'BearingShipmentDelayed', window_label: 'Production window',
        days: 12, plan: 'Estimate line cover from the bearing stock and compare qualified replacements.',
        asset: 'Assembly bearing sets', category: 'Line components', unitCostUSD: 48, delayCostPerUnitUSD: 145,
        markets: [reading(1, 180, 60, 58), reading(2, 90, 30, 29)], quotes: [[1, 2, 39000], [2, 5, 32000], [3, 1, 44000]],
      },
      {
        name: 'Packaging Order Surge', title: 'Order growth outpaces packaging stock',
        description: 'A larger production batch will consume packaging sooner than forecast. Compare quotes before the packing lines exhaust their buffer.',
        source: 'Simulated production order update', event_type: 'PackagingDemandSurge', window_label: 'Production batch window',
        days: 7, plan: 'Use the changed build plan to size packaging demand and compare delivery options.',
        asset: 'Protective packaging sets', category: 'Packaging', unitCostUSD: 17, delayCostPerUnitUSD: 36,
        markets: [reading(1, 160, 80, 55), reading(2, 120, 60, 42)], quotes: [[1, 2, 11800], [2, 4, 9900], [3, 1, 13500]],
      },
      {
        name: 'Maintenance Spare Audit', title: 'Maintenance count finds missing belt spares',
        description: 'A depot count reveals fewer drive belts than the work schedule requires. Replenish the verified shortfall before scheduled maintenance.',
        source: 'Simulated maintenance stock audit', event_type: 'MaintenanceSpareShortfall', window_label: 'Maintenance window',
        days: 5, plan: 'Use the counted belt spares and check the small reorder against policy.',
        asset: 'Drive belt spares', category: 'Maintenance spares', unitCostUSD: 120, delayCostPerUnitUSD: 175,
        markets: [reading(3, 6, 6, 4)], quotes: [[1, 1, 2880], [3, 3, 2160]],
      },
    ],
  }),
  healthcare: defineOperationsIndustry({
    name: 'Healthcare', description: 'Hospital throughput and revenue-cycle operations', scope: 'Care delivery support & revenue cycle', code: 'HCO', buffer: 'capacity', revision: 2,
    boundary: 'Non-clinical operations only. No patient records, clinical decisions, discharge authorizations or claim submissions.',
    sites: ['Singapore Hospital Operations', 'Malaysia Care Network', 'Philippines Revenue Cycle Hub'],
    providers: ['Harbour Hospital Services', 'Sterling Care Operations Support', 'Pacific Health Logistics'],
    specialists: {
      'supply-chain': { name: 'Care Flow Operations', shortName: 'Care flow', responsibility: 'Tracks readiness, turnover and operational queues', tools: ['Service readiness', 'Turnover forecast', 'Operations queue'] },
      procurement: { name: 'Service Continuity', shortName: 'Continuity', responsibility: 'Compares approved non-clinical service cover', tools: ['Approved providers', 'Coverage options', 'Service constraints'] },
      finance: { name: 'Revenue Cycle & Cost', shortName: 'Revenue cycle', responsibility: 'Estimates capacity disruption and billing delays', tools: ['Delay exposure', 'Billing operations', 'Available budget'] },
    },
    cases: [
      {
        name: 'Operating Room Readiness', title: 'Tray logistics disruption threatens the operating room schedule',
        description: 'A scheduled transfer service is unavailable. Decide whether to reserve an approved alternative for already-released trays before operating room sessions are disrupted.',
        source: 'Simulated tray logistics interruption', event_type: 'OperatingRoomLogisticsDisruption', window_label: 'Operating room readiness window',
        days: 12, time_unit: 'hour', unit_label: 'tray transfer slots',
        plan: 'Match released tray transfer needs to approved transport capacity. Do not evaluate sterility or change a clinical schedule.',
        asset: 'Released tray transfer slots', category: 'Operating room logistics', unitCostUSD: 110, delayCostPerUnitUSD: 220,
        markets: [reading(1, 36, 18, 16), reading(2, 24, 12, 10)], quotes: [[1, 2, 32500], [2, 4, 27000], [3, 1, 35700]],
      },
      {
        name: 'Bed Turnaround Bottleneck', title: 'Room turnover demand threatens bed availability',
        description: 'The forecast shows more rooms will need cleaning and preparation than environmental services can cover. Compare approved surge staffing before admission capacity is constrained.',
        source: 'Simulated bed-readiness workload forecast', event_type: 'BedTurnaroundCapacityGap', window_label: 'Bed readiness window',
        days: 7, unit_label: 'room turnovers',
        plan: 'Align environmental services capacity with aggregate room turnover demand, without deciding who is admitted or discharged.',
        asset: 'Environmental services turnover slots', category: 'Bed readiness', unitCostUSD: 42, delayCostPerUnitUSD: 70,
        markets: [reading(1, 72, 36, 20), reading(3, 48, 24, 14)], quotes: [[1, 2, 12600], [2, 4, 10500], [3, 1, 14300]],
      },
      {
        name: 'Claims Backlog & Cash Flow', title: 'Administrative claims rework risks delaying collections',
        description: 'More claims need administrative rework before the billing close than the team can review. Reserve a small block of approved review capacity without editing or submitting a claim.',
        source: 'Simulated revenue-cycle queue alert', event_type: 'ClaimsReworkBacklog', window_label: 'Billing close window',
        days: 5, unit_label: 'claims reviews',
        plan: 'Size the administrative review backlog and apply the low-value spending cap. Claim decisions and submissions stay with staff.',
        asset: 'Administrative claims review slots', category: 'Revenue cycle', unitCostUSD: 40, delayCostPerUnitUSD: 45,
        markets: [reading(3, 20, 20, 18)], quotes: [[1, 1, 3200], [3, 3, 2400]],
      },
    ],
  }),
  telco: defineOperationsIndustry({
    name: 'Telco', description: 'Service assurance', scope: 'Field service & network logistics', code: 'TEL', buffer: 'stock',
    boundary: 'The demo models field-service supply only. It does not configure or operate any network.',
    sites: ['Singapore Service Hub', 'Malaysia Access Operations', 'Philippines Field Depot'],
    providers: ['Beacon Network Supply', 'Harbour Access Parts', 'Crescent Field Logistics'],
    cases: [
      {
        name: 'Optical Spares Shipment Delay', title: 'Fiber repair stock threatened by a shipment delay',
        description: 'A spare shipment is delayed. Compare lead times for approved transceivers before existing repair stock is exhausted.',
        source: 'Simulated optical spare delivery alert', event_type: 'OpticalSpareShipmentDelayed', window_label: 'Field repair window',
        days: 12, plan: 'Check transceiver stock against the field repair schedule and source compatible spares.',
        asset: 'Optical transceiver spares', category: 'Access network spares', unitCostUSD: 90, delayCostPerUnitUSD: 220,
        markets: [reading(1, 90, 30, 27), reading(2, 60, 20, 18)], quotes: [[1, 2, 40500], [2, 5, 31500], [3, 1, 45000]],
      },
      {
        name: 'Installation Kit Surge', title: 'Fiber installation bookings exceed kit availability',
        description: 'More installation appointments are booked than the depot planned for. Avoid repeat visits by securing enough installation kits in time.',
        source: 'Simulated install appointment forecast', event_type: 'InstallationKitDemandSurge', window_label: 'Appointment window',
        days: 7, plan: 'Turn the appointment forecast into installation kit demand and compare suppliers.',
        asset: 'Fiber installation kits', category: 'Service fulfillment', unitCostUSD: 50, delayCostPerUnitUSD: 85,
        markets: [reading(1, 80, 40, 24), reading(2, 60, 30, 18)], quotes: [[1, 2, 17500], [2, 4, 14000], [3, 1, 19250]],
      },
      {
        name: 'Field Repair Kit Shortfall', title: 'Depot audit finds too few repair kits',
        description: 'A cycle count finds fewer technician kits than the upcoming roster needs. Demonstrate a small replenishment under a spending cap.',
        source: 'Simulated field depot audit', event_type: 'FieldRepairKitShortfall', window_label: 'Service roster window',
        days: 5, plan: 'Use the verified kit count to protect planned field visits.',
        asset: 'Technician repair kits', category: 'Field maintenance', unitCostUSD: 66, delayCostPerUnitUSD: 120,
        markets: [reading(3, 10, 10, 9)], quotes: [[1, 1, 2640], [3, 3, 2240]],
      },
    ],
  }),
  engineering: defineOperationsIndustry({
    name: 'Engineering', description: 'Production reliability, release assurance and cloud spend', scope: 'Digital service reliability & delivery', code: 'ENG', buffer: 'capacity', action: 'mitigation', revision: 2,
    boundary: 'Response plans are simulated. No production service, release, code, pipeline or cloud resource is changed.',
    sites: ['Singapore Service Region', 'Malaysia Verification Region', 'Philippines Developer Platform'],
    providers: ['Reliability Response', 'Release Operations', 'Cloud Platform'],
    specialists: {
      'supply-chain': { name: 'Service Reliability', shortName: 'Reliability', responsibility: 'Checks service health, coverage and workload', tools: ['Service health stub', 'Capacity forecast', 'Recovery objective'] },
      procurement: { name: 'Release Assurance', shortName: 'Assurance', responsibility: 'Compares runbooks and change guardrails', tools: ['Approved runbooks', 'Release criteria', 'Response options'] },
      finance: { name: 'Cloud Economics', shortName: 'Cloud economics', responsibility: 'Estimates cloud cost and cost of delay', tools: ['Response budget', 'Cloud cost estimate', 'Delay exposure'] },
    },
    cases: [
      {
        name: 'Production Checkout Recovery', title: 'Peak checkout incident puts service availability at risk',
        description: 'A checkout incident cuts available service capacity during peak traffic. Compare standby, rollback and rebuild plans against recovery time and customer impact.',
        source: 'Simulated checkout availability incident', event_type: 'CheckoutAvailabilityIncident', window_label: 'Checkout recovery window',
        days: 6, time_unit: 'hour', unit_label: 'checkout capacity blocks',
        plan: 'Measure remaining checkout capacity, compare approved recovery runbooks and hold execution for the required approval.',
        asset: 'Checkout recovery capacity', category: 'Production reliability', unitCostUSD: 148, delayCostPerUnitUSD: 260,
        markets: [reading(1, 30, 30, 29), reading(2, 20, 20, 18)], quotes: [[1, 1, 36960, 'Activate standby checkout capacity'], [2, 3, 29040, 'Restore the previous release'], [3, 4, 42240, 'Rebuild capacity in the secondary region']],
      },
      {
        name: 'Release Go/No-Go', title: 'Revenue-critical launch fails a readiness check',
        description: 'A checkout regression fails the launch gate. Compare holding the rollout for targeted verification, deferring the launch, or running parallel checks. No plan grants release sign-off.',
        source: 'Simulated failed release readiness gate', event_type: 'RevenueReleaseGateFailed', window_label: 'Launch verification window',
        days: 4, unit_label: 'release validation slots',
        plan: 'Separate validation capacity from deployment authority and compare approved ways to verify the fix.',
        asset: 'Release validation capacity', category: 'Release assurance', unitCostUSD: 100, delayCostPerUnitUSD: 95,
        markets: [reading(1, 90, 45, 28), reading(2, 70, 35, 21)], quotes: [[2, 2, 16000, 'Hold rollout and verify the fix'], [1, 4, 13600, 'Defer to the next verification window'], [3, 1, 18400, 'Run parallel validation in isolation']],
      },
      {
        name: 'Cloud Spend Guardrail', title: 'Idle previews threaten non-production budget and capacity',
        description: 'Idle previews consume the budget for environments teams still need. Compare a bounded reclaim of tagged idle previews against waiting for scheduled cleanup; production is excluded.',
        source: 'Simulated non-production cost forecast', event_type: 'CloudSpendGuardrailAtRisk', window_label: 'Preview demand window',
        days: 5, unit_label: 'budget-compliant preview slots',
        plan: 'Confirm idle, tagged non-production capacity before considering the approved reclaim plan. Nothing runs against a live environment.',
        asset: 'Budget-compliant preview slots', category: 'Cloud cost governance', unitCostUSD: 36, delayCostPerUnitUSD: 48,
        markets: [reading(3, 20, 20, 17)], quotes: [[3, 1, 2880, 'Reclaim tagged idle preview capacity'], [2, 3, 2160, 'Wait for scheduled cleanup']],
      },
    ],
  }),
} satisfies Record<string, SimulationIndustry>

export type SimulationIndustryId = keyof typeof simulationIndustries
export const defaultSimulationIndustry: SimulationIndustryId = 'retail'

export function isSimulationIndustryId(value: unknown): value is SimulationIndustryId {
  return typeof value === 'string' && Object.hasOwn(simulationIndustries, value)
}

export const simulationIndustryIds = Object.keys(simulationIndustries).filter(isSimulationIndustryId)
