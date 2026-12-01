# Industry and scenario inventory

Source: `frontend/src/services/simulation-industries.ts:21-247`,
`simulation-scenarios.ts:77-194`, `simulation-story.ts:5-86` and
`simulation.ts:87-275,389-448`. Numbers below were recomputed by loading the
actual TypeScript catalog and `analyzeSimulationScenario()` in Vite. Each run
is a rehearsal, not proof of stock, service recovery, savings or release of
anything in a live system.

## Profile contracts

All six run the same four-role flow and deterministic controls. Roles are
Chief Operating plus the three names below; IDs never change. An operations
profile maps site and provider arrays to SG/MY/PH internally. Stocks, demand
and usage are synthetic. Five non-Retail profiles show operational baselines
and delay cost instead of Retail sales history.

| Industry | Intent and demo boundaries | Sites and providers | Specialist display names | Action and UI |
|---|---|---|---|---|
| Retail | Keep commerce and distribution stocked across six ASEAN markets. Synthetic only unless explicitly using a configured local Retail database. | Singapore, Malaysia, Indonesia, Thailand, Vietnam, Philippines; Mekong, Straits, Siam, Nusantara and Manila fixture suppliers; Restricted Test Supplier is an explicit fail case. | Supply Chain; Procurement; Finance. | Stock, markets, sales, supplier quotes, purchase orders, goods receipt, estimated sales protected. |
| Banking | Payment continuity, onboarding throughput and reporting readiness; no transaction release, new account, customer-data access or filing. | Singapore Payments Hub, Malaysia Operations Centre, Philippines Compliance Services; Meridian Banking Services, Harbour Managed Operations, Crescent Continuity Services. | Banking Operations; Operational Risk & Controls; Financial Impact. | Capacity, sites, usage, available providers, order standby/review slots, activate capacity, estimated delay costs. |
| Manufacturing | Maintain assembly, packaging and maintenance supply; no live production changes. | Singapore Assembly Plant, Malaysia Production Plant, Philippines Maintenance Depot; Vector Industrial Supply, Summit Components, Pacific Plant Services. | Supply Chain; Procurement; Finance (delay cost wording). | Stock, sites, production usage, parts order, simulated goods receipt. |
| Healthcare | Non-clinical logistics, environmental services and billing operations; no patient records, clinical/discharge decisions or claims submissions. | Singapore Hospital Operations, Malaysia Care Network, Philippines Revenue Cycle Hub; Harbour Hospital Services, Sterling Care Operations Support, Pacific Health Logistics. | Care Flow Operations; Service Continuity; Revenue Cycle & Cost. | Capacity slots; authorized non-clinical order and simulated capacity activation. |
| Telco | Repair/inventory readiness and install fulfillment; no network configuration or live network operations. | Singapore Service Hub, Malaysia Access Operations, Philippines Field Depot; Beacon Network Supply, Harbour Access Parts, Crescent Field Logistics. | Supply Chain; Procurement; Finance (delay cost wording). | Stock, sites, technician kits/spares and goods receipt. |
| Engineering | Checkout reliability, release verification and cloud spend; no production, releases, code, pipeline or Azure changes. | Singapore Service Region, Malaysia Verification Region, Philippines Developer Platform; Reliability Response, Release Operations, Cloud Platform. | Service Reliability; Release Assurance; Cloud Economics. | Capacity; quotes shown as **Runbooks**, orders as **Mitigations**; apply a simulated response and separately **Simulate Recovery Check**. |

Non-Retail explorers share three assets, three locations, providers, stock or
capacity readings, contracts, options, budget, policies, audit and event stub.
Retail adds stores, sales and larger virtual catalogs. No non-Retail server
profile exists; only the Retail supplier-disruption story has a Connected
implementation, described below. Revision 2 isolates saved Banking,
Healthcare and Engineering fixtures from earlier definitions.

## Actual inputs and calculated risk

The stable slots `supplier-disruption`, `demand-surge`, `stock-discrepancy`
are abbreviated `S`, `D`, `C`. The unique handover key is `industry/slot`;
quote IDs can repeat across industries. The **availability / forecast / recent**
triples refer to each site's original available units, demand per period, and
recent average usage per period. `h` means hourly throughout; despite
day-based property names, other cases are daily. Cost and estimates are USD.

| Key | Scenario and trigger event | Modeled asset, problem and horizon | Input by site; exposure per unit | Shortfall; no-action exposure |
|---|---|---|---|---|
| Retail/S | Supplier Disruption `SupplierDisruptionDetected` | 14d Vietnam disruption threatens Smart Air Purifier replenishment | SG 150/50/48; MY 150/50/46; $120 | 1,100; $132,000 |
| Retail/D | Promotion Demand Surge `PromotionDemandSurgeDetected` | 7d promotion exhausts Aurora Portable Fan stock | TH 160/80/35; ID 120/60/30; $45 | 700; $31,500 |
| Retail/C | Warehouse Stock Discrepancy `WarehouseStockDiscrepancyDetected` | 5d; Philippines physically has 24 rechargeable work lights despite book count of 120 | PH 24/24/22; $35 | 96; $3,360 |
| Banking/S | Payment Cutoff at Risk `PaymentProcessingOutage` | 8h processing outage; standby payment-processing slots | SG 440/220/210; MY 320/160/148; $85 | 2,280; $193,800 |
| Banking/D | Digital Onboarding Backlog `OnboardingEvidenceBacklog` | 6d evidence reviews after acquisition campaign; do not approve accounts | SG 100/50/26; MY 50/25/16; $95 | 300; $28,500 |
| Banking/C | Regulatory Evidence Deadline `ReportingEvidenceGap` | 5d filing readiness validation shortfall; never submit filing | PH 12/12/10; $70 | 48; $3,360 |
| Manufacturing/S | Assembly Bearing Delay `BearingShipmentDelayed` | 12d two assembly lines at risk from bearing shipment delay | SG 180/60/58; MY 90/30/29; $145 | 810; $117,450 |
| Manufacturing/D | Packaging Order Surge `PackagingDemandSurge` | 7d larger build consumes protective packaging | SG 160/80/55; MY 120/60/42; $36 | 700; $25,200 |
| Manufacturing/C | Maintenance Spare Audit `MaintenanceSpareShortfall` | 5d depot count reveals missing drive belt spares | PH 6/6/4; $175 | 24; $4,200 |
| Healthcare/S | Operating Room Readiness `OperatingRoomLogisticsDisruption` | 12h transfer interruption for already-released trays; no assessment of sterility or clinical scheduling | SG 36/18/16; MY 24/12/10; $220 | 300; $66,000 |
| Healthcare/D | Bed Turnaround Bottleneck `BedTurnaroundCapacityGap` | 7d room turnover staffing gap; no admissions/discharges | SG 72/36/20; PH 48/24/14; $70 | 300; $21,000 |
| Healthcare/C | Claims Backlog & Cash Flow `ClaimsReworkBacklog` | 5d administrative rework before billing close | PH 20/20/18; $45 | 80; $3,600 |
| Telco/S | Optical Spares Shipment Delay `OpticalSpareShipmentDelayed` | 12d scarce transceivers delay field repairs | SG 90/30/27; MY 60/20/18; $220 | 450; $99,000 |
| Telco/D | Installation Kit Surge `InstallationKitDemandSurge` | 7d installation bookings outpace fiber kits | SG 80/40/24; MY 60/30/18; $85 | 350; $29,750 |
| Telco/C | Field Repair Kit Shortfall `FieldRepairKitShortfall` | 5d field depot cycle count yields kit shortfall | PH 10/10/9; $120 | 40; $4,800 |
| Engineering/S | Production Checkout Recovery `CheckoutAvailabilityIncident` | 6h peak incident reduces checkout capacity; compare standby, rollback and rebuild | SG 30/30/29; MY 20/20/18; $260 | 250; $65,000 |
| Engineering/D | Release Go/No-Go `RevenueReleaseGateFailed` | 4d revenue-critical launch gate; validation slots, no authority to deploy | SG 90/45/28; MY 70/35/21; $95 | 160; $15,200 |
| Engineering/C | Cloud Spend Guardrail `CloudSpendGuardrailAtRisk` | 5d tagged idle non-production previews threaten capacity/budget | PH 20/20/17; $48 | 80; $3,840 |

## Options, decision and realized demo state

Each tuple is `quote/runbook ID: amount @ time to effect → total modeled cost`;
bold is minimum eligible total at the original seed. Listed approval tiers
assume sufficient budget and unexpired approval. For each winning option
in this catalog, lead time is within initial cover, so expected *avoided*
exposure equals the preceding no-action number on successful execution.
Neither it nor the order cost is profit or realized savings. **S** cases
are Executive at L3; **D/C** cases are Manager at L3. **S/D** are over
the L4 cap; every **C** is eligible for L4 when budget remains.

| Key | Options and raw comparison | Proposed winner and separate recovery |
|---|---|---|
| Retail/S | **1: $42,000 @ 2d → $42,000**; 2: $38,000 @ 5d → $62,000; 3: $35,000 @ 8d → $95,000; 4: $30,000 @ 2d → $30,000 (restricted, excluded) | Straits Supply Partners; receipt adds 550 each to SG/MY. Advantage $20,000 versus next eligible. |
| Retail/D | **5: $14,700 @ 2d → $14,700**; 6: $12,600 @ 4d → $25,200; 7: $16,100 @ 1d → $16,100 | Siam; receipt 400 TH and 300 ID. |
| Retail/C | **8: $2,400 @ 1d → $2,400**; 9: $1,920 @ 3d → $3,600 | Manila; receipt 96 in PH. |
| Banking/S | **1: $38,000 @ 2h → $38,000**; 2: $28,000 @ 4h → $92,600; 3: $42,000 @ 1h → $42,000 | Meridian; modeled activation 1,320 SG and 960 MY; no payment is released. |
| Banking/D | **11: $13,500 @ 2d → $13,500**; 12: $10,200 @ 4d → $24,450; 13: $15,000 @ 1d → $15,000 | Meridian; activation 200 SG, 100 MY. |
| Banking/C | **21: $2,400 @ 1d → $2,400**; 22: $1,850 @ 3d → $3,530 | Meridian; activate 48 PH validation checks. |
| Manufacturing/S | **1: $39,000 @ 2d → $39,000**; 2: $32,000 @ 5d → $58,100; 3: $44,000 @ 1d → $44,000 | Vector; receipt 540 SG, 270 MY. |
| Manufacturing/D | **11: $11,800 @ 2d → $11,800**; 12: $9,900 @ 4d → $19,980; 13: $13,500 @ 1d → $13,500 | Vector; receipt 400 SG, 300 MY. |
| Manufacturing/C | **21: $2,880 @ 1d → $2,880**; 22: $2,160 @ 3d → $4,260 | Vector; receipt 24 PH. |
| Healthcare/S | **1: $32,500 @ 2h → $32,500**; 2: $27,000 @ 4h → $40,200; 3: $35,700 @ 1h → $35,700 | Harbour Hospital Services; activate 180 SG, 120 MY. |
| Healthcare/D | **11: $12,600 @ 2d → $12,600**; 12: $10,500 @ 4d → $18,900; 13: $14,300 @ 1d → $14,300 | Harbour; activate 180 SG, 120 PH. |
| Healthcare/C | **21: $3,200 @ 1d → $3,200**; 22: $2,400 @ 3d → $4,200 | Harbour; activate 80 PH reviews. |
| Telco/S | **1: $40,500 @ 2d → $40,500**; 2: $31,500 @ 5d → $53,500; 3: $45,000 @ 1d → $45,000 | Beacon; receipt 270 SG, 180 MY. |
| Telco/D | **11: $17,500 @ 2d → $17,500**; 12: $14,000 @ 4d → $25,900; 13: $19,250 @ 1d → $19,250 | Beacon; receipt 200 SG, 150 MY. |
| Telco/C | **21: $2,640 @ 1d → $2,640**; 22: $2,240 @ 3d → $4,640 | Beacon; receipt 40 PH. |
| Engineering/S | **1 standby: $36,960 @ 1h → $36,960**; 2 previous release: $29,040 @ 3h → $55,040; 3 secondary rebuild: $42,240 @ 4h → $81,240 | Activate standby checkout capacity; recovery check 150 SG, 100 MY. |
| Engineering/D | **11 hold/verify: $16,000 @ 2d → $16,000**; 12 defer: $13,600 @ 4d → $28,800; 13 parallel: $18,400 @ 1d → $18,400 | Hold rollout and verify the fix; recovery check 90 SG, 70 MY. |
| Engineering/C | **21 tagged reclaim: $2,880 @ 1d → $2,880**; 22 wait: $2,160 @ 3d → $4,080 | Reclaim tagged idle preview capacity; check 80 PH. |

**Shared execution recipe:** operator selects a level and case; stub event
captures inputs; Chief scopes plan; Supply Chain/industry equivalent reads
capacity and demand; Procurement/industry equivalent lists eligible options;
Finance/industry equivalent compares deterministic total costs. L1 does not
look at quotes (other roles monitor); L2 records a recommendation only.
L3 proposes the winner, applies eligibility and $200,000 workspace budget,
requests the tier above and applies the modeled order/response on a current
matching approval. L4 above $5,000 stops with no approval; within limits it
applies the action immediately if eligible and budgeted. No alternate inferior
case is automatically chosen when the top choice exceeds the cap. A separate
confirmation records fulfillment once. Role tool names are labels for stub
evidence, not executable Azure tools. No tokens/model reasoning are invoked.

**Formulas:** `shortfall(t)=Σ max(0,t × forecast − available)`;
`no_action_loss=shortfall(horizon)×exposure_per_unit`;
`option_loss=shortfall(min(lead,horizon))×exposure_per_unit`;
`combined=quoted_cost+option_loss`; `avoided=no_action_loss−option_loss`.
Computed tips use coverage `available/forecast`; recent usage is display
evidence, not the forecast input. The scenario fixes the needed quantity
across alternatives; quote price is a fixture total, not a dynamically
repriced order. Eligibility in browser calculation is `!restricted`;
contract text and supplier reliability are illustrative, not transactional
checks. Repeated runs reuse starting inputs, while explorer inventory reflects
past completions and budget is cumulative per industry.

**Failure and recovery (all 18):** injected failure snapshots the next run's
setting, stops at the second step, and records error without proposal; disable
and start another run. Other stops: no eligible option, expired/duplicate or
rejected approval, quote/budget revalidation, L4 cap or corrupt saved state.
No live change, transport retry or worker resumption. Confirmed reset clears
one industry and restores default L3 for the next run.

### Separate Connected Retail rehearsal

`POST /api/scenarios/supplier-disruption` activates fixed
`SUPPLIER_DISRUPTION_001` against product ID 1, supplier event ID and 14-day
horizon; `services.py:58-167` loads stock, forecasts, supplier quotes, contract
dates and capacity from SQLite. Fixture starts SG and MY each 150/50, 3.00
days. Live local calculation verified $132,000 at risk and eligible rankings
$42,000/$62,000/$95,000, restricted $30,000 excluded. Operator picks an
eligible quote (no autonomous proposal), Executive approval is required for
the default option, an explicit **Execute Purchase** atomically reserves
$42,000 and creates one local 1,100-unit order, then **Simulate Goods
Received** allocates 550 to each market in this seed. Default snapshots end
with 700 units/14 days of forecast cover per market, one recorded action,
resolved incident and $132,000 estimated protection (not actual sales).
Connected uses Decimal after rounding coverage to two places, and builds the
recommendation/eligibility from current rows at each detail request; it
does not assume the same catalog as browser Simulation. On repeated
activation with the same event ID it returns the recorded incident.
