# AURORA — Current State and Architecture Handover

**Evidence snapshot:** 2026-12-01, branch `feat/architecture-gallery-ebc`,
commit `3c218861cb564db31cf96f8a41afcb71c45b79b6`. This is a read-only
discovery handover. No functionality, resource, deployment or CI configuration
was changed. File paths identify evidence at the snapshot; source access is
not needed to understand the implementation. The
[companion inventory and screenshot index](docs/current-state/screenshot-index.md)
and portable package expand the tables below.

**Status vocabulary:** Implemented and verified = observed locally, tested or
confirmed in the stated scope; Implemented but not verified = execution code
exists but the relevant runtime/data/provider was not exercised; Simulation
only = browser fixtures/scripted actions; Partially implemented = schema,
custom portion or contract exists without the full capability; Configured but
not deployed = a runnable artifact or workflow definition exists without
verified deployment; Deployed and verified requires actual environment and
operation evidence; Planned = documented intended approach; Not implemented =
no applicable integration in the inspected code; Unknown = outside verified
authorization/evidence. Product maturity is separate from application status.

## SECTION 1 — Executive project summary

AURORA is a browser-based enterprise command centre for Microsoft Executive
Briefing Centre engagements. It uses fictional business disruptions to
demonstrate **Sense. Think. Collaborate. Act.** rather than a chatbot. The
audience is Asia enterprise executives, architects and developers. A presenter
picks an industry, sets an autonomy level, follows four distinct logical roles,
compares options, sees policy and approval decisions, and records recovery.
The Architecture Gallery translates the experience into a Microsoft reference
architecture with a full-screen briefing. It explicitly separates that
reference from the current software.

| What the presenter can show now | Maturity |
|---|---|
| Six industry simulations, 18 cases, four autonomy levels, four scripted role types; offline approval, bounded action, fault injection, progress, one-industry reset, outcome | **Simulation only**, verified production static build and browser journeys |
| Connected Retail supplier-disruption rehearsal with SQL-grounded cost comparison, human proposal/approval, conditional purchase, audited receipt and recovery | **Implemented and verified locally**, with a fresh seeded SQLite database. One example scenario also present in the browser catalog, not a 19th catalog scenario. |
| Shared dashboard, enterprise explorer, planned workforce, operational timeline, illustrative observability, ten authored SVG diagrams, site themes and EBC | **Implemented and verified** as interfaces. Simulation role records aren't AI traces. |
| Standalone non-root nginx image and CI | **Configured but not deployed** to Azure. Image build/static smoke passed in GitHub; static artifact is not a hosted application. |
| Actual AI-powered agents and verified Azure integrations | **0 / 0.** No verified cloud runtime, real model call, enterprise connector, published agent or customer data. |

Original vision (`bootstrap.md`, `docs/architecture.md`, ADRs 002–004, 007):
authenticate users with Entra; consume Service Bus with a durable worker;
run four bounded roles inside one eventual Foundry-hosted application;
access typed business tools; gate actions through deterministic policy and
an authoritative Azure SQL transaction. Today there is a tested browser
demonstrator and human-led SQLite rehearsal. SQL schema and contracts exist,
not the cloud runtime. Fabric and Agent 365 are reference concepts, not
configured resources. Production identity, worker delivery/recovery,
authorization boundary, inference, data ingestion, observability and cloud
validation are the biggest gaps. The application cannot be exposed as an
authenticated enterprise service today.

## SECTION 2 — Repository and development environment

- **AURORA**, private [GitHub repository](https://github.com/bikrade/AURORA)
  (access required). Default `main` was
  `570c582e07f00ca8c8fa923b67badd0798740d2e`; feature
  [PR #1](https://github.com/bikrade/AURORA/pull/1) open, unmerged, at this
  snapshot's commit. Commit date **2026-12-01 20:56:15 +08:00**.
  Recent lineage: `570c582` publish industry demo; `8e39109` SVG gallery;
  `719f708` container readiness check; `3c21886` diagram readability/themes.
- Main languages: TypeScript/TSX/CSS/SVG and Python/SQL schema; static nginx,
  YAML workflows and Markdown. Verified Python **3.13.18**, Node **24.22.3**,
  npm **11.21.3** for validation; default shell Node 23/npm 10 is not the app
  support target. Python requires 3.13+, Node manifest requires 24.x.
- Locked frontend: React/DOM **19.3.1**, TS **6.0.3**, Vite **8.3.8**,
  React plugin **6.3.0**, Tailwind **4.3.5**, React Router **7.18.6**,
  TanStack Query **5.108.4**, React Flow **13.0.3**, Recharts **3.11.1**,
  Motion **14.14.0**, Lucide **1.79.0**, Radix dialog **1.3.1** and alert
  dialog **1.2.1**. Playwright **1.65.1**, Vitest **5.1.1**, JSDOM **27.0.1**,
  ESLint **9.39.5**. Script `tsc -b && vite build`. `package-lock.json`
  pins npm versions/integrities with registry-neutral resolution.
- Locked backend: FastAPI **0.165.0**, Uvicorn **0.54.0**, SQLAlchemy
  **2.1.9**, Alembic **1.20.1**, Pydantic **2.14.4**, Faker **40.63.0**;
  `agent-framework-foundry` **1.16.2**, `azure-identity` **1.27.0**,
  `azure-servicebus` **7.15.0**, `opentelemetry-api` **1.45.2** are not
  proof of app runtime usage. pytest **9.2.0**, Ruff **0.17.6**, mypy
  **1.20.2**. `pyproject.toml` ranges with setuptools and pip-tools locks
  `requirements.lock`/`requirements-dev.lock`; virtualenv consumed by CI
  and VS Code. No SQL Server driver/hosted deployable in this build.

```text
AURORA/
├── bootstrap.md, design.md, AGENTS.md, README.md
├── .github/
│   ├── copilot-instructions.md, instructions/
│   └── workflows/ci.yml, azure-preflight.yml
├── .azure/deployment-plan.md                # draft, not IaC
├── .vscode/launch.json, tasks.json          # browser launch/build, local API task
├── backend/
│   ├── src/aurora/{api,services,security,schemas}.py   # REST, domain, roles, validation
│   ├── src/aurora/{db,models,seed,config,browser_fixture}.py
│   └── tests/                             # HTTP, seed, governance and races
├── migrations/versions/                   # initial 29-table Alembic migration
├── frontend/
│   ├── src/{App.tsx,index.css,pages/,components/,hooks/}
│   ├── src/services/                      # typed client, source, simulation/case data
│   ├── src/features/architecture/         # gallery, ten SVGs, editor-independent viewer
│   ├── public/branding/, Dockerfile, nginx.conf, vite.config.ts
│   └── tests/, tests-offline/              # connected + static + visual baselines
├── docs/                                  # status, deploy, security, agent/design, nine ADRs
└── pyproject.toml, requirements.lock, requirements-dev.lock, alembic.ini
```

`AURORA-architecture-svg/` was present as untracked design input, not runtime
or Git history. Shipped SVGs are the checked-in assets under the feature.
No tracked `infra/`, Bicep/Terraform, `azure.yaml`, `simulation/` backend CLI
module, `hosted-agent/`, `evaluations/`, agent prompt files or deployment
workflow. `seed.py` is the actual synthetic CLI. `AGENTS.md` and scoped
Copilot instructions describe how future code should work, not extra deployables.

**Local commands (run only against an isolated synthetic database):**

```bash
# Browser demo, no API or Azure needed
cd frontend
npm ci
npm run dev
npm run lint
npm test
npm run test:offline
```

VS Code's **AURORA: Browser demo (no backend required)** launches Vite
on `127.0.0.1:5173`, with install/build tasks. For local Connected Retail
use Python 3.13 to create `.venv`, install `requirements-dev.lock`, then
`pip install --no-deps -e .` with that interpreter; against a disposable
database, run `.venv/bin/alembic upgrade head`,
`.venv/bin/python -m aurora.seed`, and
`.venv/bin/uvicorn aurora.api:app --host 127.0.0.1 --port 8000`.
Frontend default dev/preview proxy forwards `/api` to that port.
`npm run test:e2e` starts its own disposable SQLite fixture on 8000 and
Vite 4173; `test:offline` runs production preview on 4174. Stop unrelated
existing services before using those ports; do not point at live records.
Backend quality commands and execution results are in §27.

`npm run build`/`npm run preview` produce/serve the portable static bundle.
`docker build -t aurora-demo:local .` in `frontend/` and an isolated local
8080 port mapping are optional; CI was the Docker evidence, not this
machine. **No supported Azure deployment command is runnable now.**
The future `azd provision --no-prompt` / `azd deploy --no-prompt` sequence
is documentation for separately approved GitHub jobs, not an instruction
to run it. `azd` wasn't installed in the inspected local environment.

## SECTION 3 — Complete application functional inventory

Routes below are relative to the selected workspace. Retail Simulation and
Connected use `/`; other simulation workspaces use `/demo/{industry}`.
The startup picker renders before workspace selection; deep links in
another industry recover the selection, not an authenticated user.

| Page / route | Source and main UI | Data, interactions, dependency and status |
|---|---|---|
| Industry/source selection `/` before launch | `components/ModePicker.tsx`, `SimulationControls.tsx`: accessible radio cards, scenario launch, Connected and gallery actions, scoped reset | Static registry before any API reads; can browse Gallery as guest. Connected always Retail. No sign-in. **Implemented and verified**. |
| Executive Overview `/` after launch | `pages/Overview.tsx`: autonomy selector, KPI counts, recent feed, compact workforce, baseline | Calls `health/overview/incidents/executions` via source facade; case estimate separate from baseline. Retail Recharts area/table & market bars; non-Retail operational starting stock/capacity table. Three demo KPIs and pending approval links. Connected no L1–L4 selector. **Implemented and verified**. |
| Agent Workforce `/agents` | `pages/Operations.tsx:17`, `components/AgentNetwork.tsx`: React Flow graph, Radix drilldown/thin notices | Four logical definitions; select drawer with intended tools. Poll executions and incidents; animation/counters in Simulation reflect stub activity. Connected static planned model, no real runtimes. **Simulation only** for movement, **implemented** UI. |
| Business Incidents `/incidents` | `pages/Incidents.tsx:17`: cards, state and links to simulator/detail | Poll ~5s; names/sites/level/time adapt, Connected newest 100. No incident creation from list beyond navigation. **Implemented and verified**. |
| Incident detail and outcome `/incidents/:id` | `pages/Incidents.tsx:35`, `IncidentTimeline.tsx`, `SimulationOutcome.tsx`: three regions, expandable handoff evidence, approval/execute/receipt links, supplier table, recovery | Runtime-specific. Simulation polls ~0.7s and shows level/end-state metrics; mobile jump, confirmed goods/capacity/recovery. Connected ~4s; human proposes quote, approval separately, explicit execute/receipt; audit timeline, no stub reasoning. Terminal outcomes can open Gallery. **Implemented and verified** locally; simulation outcomes **Simulation only**. |
| Approval Centre `/approvals` | `pages/Approvals.tsx`: grouped cards, exact action value, quantity, role, binding and expiry; Radix confirmation | L3 browser approval rechecks and acts, reject stops. Connected approval records decision only; local Developer Administrator. Expired and historical rows can remain listed; backend rejects expired decisions. **Implemented and verified**, not enterprise authorization. |
| Enterprise Data `/enterprise` | `pages/Enterprise.tsx`: collection, query-string search/paging, ID ascending/descending, formatted table | 20 rows/page; Connected API access and row schema; browser generates/selects fixtures. Non-Retail hides stores/sales and adapts assets/sites; Engineering shows runbooks/mitigations. No generic importer, edit/analytics interface or customer collection. **Implemented and verified**. |
| Agent Observability `/observability` | `pages/Operations.tsx:84` records list/table or honest empty state | Source `agents/executions`, 10s polling; simulation stub model label, role/time/incident. Connected no model records. No traces dashboard, tool log drill-down, charts or evaluations. **Simulation only** for execution evidence; SQL read **partial**. |
| Scenario Simulator `/simulator` | `pages/Operations.tsx:31`: three cards, level and fault toggle; Connected one local incident action | Local TypeScript or `POST /api/scenarios/supplier-disruption`. New run navigates to detail; persisted incident level; fault flag only Simulation. **Implemented and verified**. |
| Architecture Gallery `/architecture` | `features/architecture/Gallery.tsx`: grid/featured card, view flavors, EBC | From picker, app nav or completed outcome; static assets, context derived from mode. **Implemented and verified** offline. |
| Current Implementation `/architecture?tab=current` | `Operations.tsx:100` via Gallery | Static five-layer comparison, status for SQLite/local vs target setup. No independent route or cloud probe. **Implemented and verified**. |
| Diagram and EBC `/architecture/:diagramId`, `/architecture/presentation[/:diagramId]` | `ArchitectureViewer.tsx`, `SvgArchitectureViewer.tsx`, `ArchitecturePresentation.tsx`: inspect, pan/zoom, keys, details, walkthrough, PNG/SVG exports | Uses authored SVGs; active Autonomous Execution slide may read a completed incident via source facade. Current modes/permissions untouched. **Implemented and verified**. |
| Settings, theme, demo reset, presentation | `App.tsx`, `SimulationControls.tsx`, Gallery | No Settings page. Theme is session React state; covers whole app/decks/assets/exports, dark refresh default. Shell presentation hides rail; Gallery has EBC. Reset only Simulation includes explicit confirmation, feedback, cache clear and default L3. Failover is opt-in. **Implemented and verified**. |
| Not-found and non-navigation functions | Shell wildcard, Gallery invalid diagram, schema-generated `/docs`, `/redoc`, `/openapi.json`; `/api/me`, API `countries`; isolated seed/reset CLI | No independent Evaluation/legacy System Architecture pages or worker console. No browse UI route for `countries` or `/me`. JSON API health separate from UI. |

## SECTION 4 — Industry portfolio

Four stable roles in every profile: Chief Operating Agent, `supply-chain`,
`procurement`, `finance`; labels and drawer evidence change, not workflow
privileges. The baseline, thresholds, timings and outcomes are shared logic.
No real payment/clinical/network/engineering action is enabled.

| Profile | Objectives and entities | Specialist display names | Semantics / recovery / Connected |
|---|---|---|---|
| Retail | Six ASEAN markets, stock, sales, catalog, warehouses, suppliers, quotes; protect sales during supplier, promotion or cycle-count risk | Supply Chain; Procurement; Finance | Stock by market, sales exposure, purchase and goods receipt. **Only Connected industry**, supplier-disruption rehearsal; all three also in Browser. |
| Banking | SG payment hub, MY operations, PH compliance; capacity slots, providers, cutoff/queue and evidence reviews | Banking Operations; Operational Risk & Controls; Financial Impact | Workload sites, delay cost and capacity activation. No release, opening, PII or filing. **Simulation only**. |
| Manufacturing | Assembly/production plants and maintenance depot; bearings, packaging, belt spares and qualified suppliers | Supply Chain; Procurement; Finance | Stock, production usage, estimated delay costs, goods receipt. **Simulation only**. |
| Healthcare | Hospital operations, care network and revenue hub; tray transfer, cleanup and claims review capacity | Care Flow Operations; Service Continuity; Revenue Cycle & Cost | Non-clinical slots, staged capacity activation, no patient records, scheduling decisions or billing submissions. **Simulation only**. |
| Telco | Service hub, access ops, field depot; fiber transceivers, install and repair kits | Supply Chain; Procurement; Finance | Field supply delays, goods receipt. No network operation. **Simulation only**. |
| Engineering | Service and verification regions, developer platform; checkout blocks, verification slots and preview capacity | Service Reliability; Release Assurance; Cloud Economics | Runbooks instead of quotes, mitigations instead of orders, then recovery check. No real release, code, pipeline or cloud change. **Simulation only**. |

Profiles in `simulation-industries.ts:53-240` own display/scope/boundary,
sites/providers, stock-vs-capacity and sales-vs-delay vocabulary, rates and cases.
Retail uses six markets, virtual history and full seeded-style explorer;
non-Retail profiles share SG/MY/PH mapping, three assets/providers/sites and
short operational explorer, not enterprise systems. See
[profile comparison and exact fixtures](docs/current-state/scenario-inventory.md).

## SECTION 5 — Business scenario catalogue

Exactly 18 browser cases, keyed by industry plus
`supplier-disruption` (`S`), `demand-surge` (`D`), or `stock-discrepancy` (`C`).
`simulation-scenarios.ts:77-194` defines Retail and calculations;
`simulation-industries.ts:53-240` defines operations. The exact starting
stock/capacity, demand/recent usage, event symbols, all quotes/runbooks,
provider names, cost rankings and per-site recovery counts are supplied in
the [scenario inventory](docs/current-state/scenario-inventory.md), calculated
by the actual catalog. Summary below includes the modeled no-action risk;
all winning leads fit initial cover in this seed. This also makes estimated
avoided exposure equal to the displayed risk after a winning action, **not**
net benefit or actual savings. Dollars are USD.

| Key | Case / business signal | Window; uncovered units; risk | Winning intervention (amount / time); end on fulfillment |
|---|---|---|---|
| Retail/S | Supplier Disruption / Vietnam outage | 14d; 1,100; $132,000 | Straits air purifier order $42,000/2d; refill SG/MY 550 each. |
| Retail/D | Promotion Demand Surge / fan demand up | 7d; 700; $31,500 | Siam $14,700/2d; replenish TH/ID. |
| Retail/C | Warehouse Stock Discrepancy / PH lights 24 on hand vs 120 book | 5d; 96; $3,360 | Manila $2,400/1d; replenish 96. |
| Banking/S | Payment Cutoff at Risk / processing outage | 8h; 2,280; $193,800 | Meridian standby slots $38,000/2h; activate slots, no payment. |
| Banking/D | Digital Onboarding Backlog / review surge | 6d; 300; $28,500 | Meridian evidence review $13,500/2d; activate capacity, no account decision. |
| Banking/C | Regulatory Evidence Deadline / validation shortfall | 5d; 48; $3,360 | Meridian top-up $2,400/1d; activate checks only. |
| Manufacturing/S | Assembly Bearing Delay / shipment interruption | 12d; 810; $117,450 | Vector $39,000/2d; receive bearing sets. |
| Manufacturing/D | Packaging Order Surge / larger builds | 7d; 700; $25,200 | Vector $11,800/2d; receive packaging. |
| Manufacturing/C | Maintenance Spare Audit / belt shortage | 5d; 24; $4,200 | Vector $2,880/1d; receive spares. |
| Healthcare/S | Operating Room Readiness / released-tray transfer interrupted | 12h; 300; $66,000 | Harbour $32,500/2h; activate transport slots. |
| Healthcare/D | Bed Turnaround Bottleneck / cleaning staff shortage | 7d; 300; $21,000 | Harbour $12,600/2d; activate environmental-service slots. |
| Healthcare/C | Claims Backlog & Cash Flow / administrative rework | 5d; 80; $3,600 | Harbour $3,200/1d; activate review slots, no claim decisions. |
| Telco/S | Optical Spares Shipment Delay / repair-logistics risk | 12d; 450; $99,000 | Beacon $40,500/2d; receive spares. |
| Telco/D | Installation Kit Surge / booked installations | 7d; 350; $29,750 | Beacon $17,500/2d; receive fiber kits. |
| Telco/C | Field Repair Kit Shortfall / depot audit | 5d; 40; $4,800 | Beacon $2,640/1d; receive field kits. |
| Engineering/S | Production Checkout Recovery / reduced peak capacity | 6h; 250; $65,000 | Activate standby $36,960/1h; simulated verification only. |
| Engineering/D | Release Go/No-Go / failed launch gate | 4d; 160; $15,200 | Hold rollout/verify fix $16,000/2d; verify capacity, no release. |
| Engineering/C | Cloud Spend Guardrail / idle preview usage | 5d; 80; $3,840 | Reclaim tagged non-production previews $2,880/1d; verify capacity, no Azure mutation. |

All cases use four sequential template roles, described in §8. An event
captures hard-coded case inputs; deterministic JS reads `stock/forecast`,
computes `Σ max(0, t×forecast−available)` and multiplies by per-unit cost;
selects minimum eligible `price + projected exposure before arrival`.
Lead horizon is capped at the case window. Following a separate closure,
stores **modeled** restored units. Availability, quotes and template plans
are fixed, not AI-generated or acquired through tools. Sample:
`{asset:"Aurora Smart Air Purifier", periods:14, SG:[150,50,48],
MY:[150,50,46], exposureUsdPerUnit:120}`. Options: $42k/2 days ($42k
combined), $38k/5 days ($62k), $35k/8 days ($95k); restricted $30k
excluded. Financial outputs are invoice/scenario estimates.

Each S winner requires Executive approval at L3; D and C require Manager
at L3. S/D block L4, C within limits executes if budget remains. L1 does
not compare options; L2 never creates an executable proposal. Shared
fail paths: one captured fault at Supply, inactive/expired/rejected or
duplicate decision, eligibility/budget/quote drift, or L4 cap; disable
fault and start new case, no automatic recovery. Browser fulfillment
adds modeled shortfall by case site. Connected Retail is the same business
story with actual local queries: fixed product/forecast linkage, 1100-unit
seed quote, human choice and explicit execute; receipt evenly splits across
forecast targets. No live order or physical verification. §14–15 give
exact transitions/checks.

## SECTION 6 — Autonomy model

| Level | Allowed and prohibited | Policy, transitions and display |
|---|---|---|
| L1 Observe | Read stock/capacity, forecast and recent usage; all roles can record observations. No quote comparison, recommendation, proposal, approval or transaction. | Options excluded in `newIncident`; ASSESSING→OBSERVED; read-only agent/audit templates and risk outcome, no supplier table. |
| L2 Recommend | Same assessment plus option ranking and advisory outcome. No executable proposal or approval request. | PLANNING→RECOMMENDED, or REJECTED if no eligible option. Recommendation and cost comparison visible, no write. |
| L3 Act with approval | Propose an eligible response; all spend tiers pause for human. Act only after matching, unexpired confirmation, revalidation and available budget. | PLANNING→AWAITING_APPROVAL→APPROVED→MONITORING within approval action; >$25k Executive, otherwise Manager even at ≤$5k. Rejection stops. Record role, policy, simulated approver and transaction, then separate fulfillment to RESOLVED. |
| L4 Act autonomously within limits | Automatically apply eligible response up to **$5,000 inclusive** and sufficient budget. Above cap stop; no silent escalation, lower-ranked substitution or approval request. | PLANNING→LIMIT_BLOCKED or REJECTED, or APPROVED→MONITORING with one stored action. Policy reason and limit shown; normal go/no-go is not a user/agent authorization boundary. Separate verification. |

`simulation-autonomy.ts:3-38`, `SimulationControls.tsx`, `App.tsx`,
`simulation.ts:87-205,389-448`. Selector is React workspace state, default
L3 at fresh launch/reset; chosen run level persists in its incident and
doesn't change if next run selector changes. Browser-only controls log actor,
time, findings and action; no real permissions on tools, SMTP or cloud
approval. Remaining budget in each industry starts $200k and is reserved
on applied action, not recommendation or approval request.

**Connected has no L1–L4 model.** Facade refuses setting browser levels
for Connected. HTTP moves a local human-led Retail proposal; low-value
qualified transaction can be execute-eligible without a separate approval,
but still needs a human API action. Enforcement lives in backend
deterministic policy and transaction functions, not a Foundry runtime,
MCP gateway or Azure policy. Browser state cannot be trusted for actual
authorization; production separation of proposal/approve/execute users,
resource-level grants and real actor identity are missing. Initial schema
provides statuses, not a rich long-running workflow manager.

## SECTION 7 — Current end-to-end solution architecture

```mermaid
flowchart LR
  Host["Vite or static nginx"] --> Web["React: Router / TanStack Query / EBC gallery"]
  Web --> Facade["Explicit source-bound API client"]
  Facade -->|Simulation| Engine["TS script + fixed inputs + browser policy"]
  Engine <--> Browser[("LocalStorage: isolated simulated business state")]
  Facade -->|Connected Retail only| Rest["Loopback FastAPI + local principal"]
  Rest --> Reads["SQLAlchemy analysis, paging, overview"]
  Rest --> Services["Human proposal, policy, approval, transaction and receipt"]
  Reads --> DB[("SQLite: business state, workflow and audit")]
  Services --> DB
  DB --> Outbox["Stored outbox, no dispatch loop"]
  DB --> AgentRead["Execution read API, no model writer"]
```

| Component | Host, technology and dependency | Role and status |
|---|---|---|
| Static shell and Gallery | Browser, React/TS/Vite, local assets, `App.tsx`, `features/architecture/` | Presentation/workspace, SVG access with no runtime cloud. **Implemented and verified**. |
| Simulation engine / role tools | Browser `simulation.ts`, scenarios, `simulation-story.ts`; no IO beyond storage | Lazy step advancement, deterministic compare/approval/actions and reset. **Simulation only**. |
| API client | Browser JS, TanStack Query, `api.ts`, `data-source.ts` | Poll, parse, source guard, explicit failover. **Implemented and verified**. |
| Local API / analysis | FastAPI/Uvicorn 8000, typed inputs, `api.py`, `services.py` | Human operations/authoritative local SQL/in-process service calls. **Implemented and verified** for SQLite. |
| Policy/Approval Manager & Transaction Gateway | Functions in `services.py` over SQL session, no independently deployed service | Checks, claims, atomic budget and capacity plus audit. **Implemented and verified locally**. |
| Database/coordinator | SQLite via `db.py`, ORM and Alembic | 29 tables, one state/version row per incident. **SQLite verified**, automatic coordinator **not implemented**. |
| Event ingress/outbox | Local activation and outbox, `models.py:160,303`; browser event stub separate | **Partially implemented** reliable local state. No broker, no published acknowledgements. |
| Observability | SQL audit, browser role records, HTTP app logs, no exports | Timeline verified; **partial** ops and stub traces only. |
| Cloud runtime, external APIs, actual models | No connectors/hosts in shipped repo | **Planned** ACA/Foundry/Azure SQL/Service Bus; Fabric and Agent 365 reference; no deployed and verified components. |

Target only: authenticated presenter→Container Apps/Entra→FastAPI with
typed business services and Azure SQL; transactional outbox→Service Bus→
durable worker→one Foundry hosted application with four bounded roles→typed
reads and proposed action; authenticated human/policy→controlled SQL writes,
verified recovery. Observe via Azure Monitor/Insights after configured
traces. Fabric analytical copy and Agent 365 governance are separate
layers, not mandatory request hops. Not a current Azure architecture. See
[separate Mermaid topologies](docs/current-state/architecture-diagrams.md).

## SECTION 8 — AI agent architecture

There are **zero live model agents and zero hosted workloads**. Browser actors
are role IDs with templates and evidence, not prompts consumed by a model.
Default role contracts and representative instructions (summarized from
`docs/agent-design.md`, not executable):

| Role | Contract, inputs and outputs | Tool permissions / display evidence |
|---|---|---|
| Chief Operating | Template scope from scenario `plan`, sites and window; consolidate findings and emit level-specific outcome. Future bounded plan, supervisor synthesis. | Incident context, specialist findings; no independent approval or unrestricted tools. |
| Supply Chain (or Ops/Reliability) | Scenario reading `stock`, `daily_demand`, trend and horizon → days/hours cover and shortage. | Inventory/demand/pending orders labels; variant queues/readiness/health stubs. No stock or health service calls. |
| Procurement (or Risk/Continuity/Assurance) | Quote/runbook fixtures, lead, restriction → list evidence, options, speed; L1 signal only. | Supplier/contracts/quotes or vetted provider/runbook labels; no sourcing API or purchase write. |
| Finance (or Impact/Revenue Cycle/Cloud Economics) | Comparison, unit exposure, option price/loss → ranked estimate and cost advantage; L1 shows recent usage. | Budget, margins, financial scenarios/cost of delay; no agent permission to reserve/approve. |

`roleFindings(incident,scenario,industry)` builds templates; context = fixed
DTOs and processed tool-like stubs. `AgentExecution` in `api.ts:115` records
`id,incident_id,agent_id,status,model,result,created_at`; browser uses
`result:{findings,evidence,source}` and explicitly `simulation-stub (no
model call)`. Browser persistence is case memory only. `schemas.py:31`
future `AgentResult` requires agent/incident/task IDs, COMPLETED, findings,
evidence, recommendations, risks, next_actions, timestamp, optional quote ID;
no runtime call site. `AgentExecution`, `AgentMessage`, `ToolExecution`
tables exist with no writers. Connected model setting defaults empty, timeout
60s is unused, and health reports `foundry_verified:false` independently of
field presence.

```mermaid
flowchart LR
  Event["Scripted fixture"] --> Chief["Chief: format plan"]
  Chief --> Supply["Supply: format cover"]
  Supply --> Source["Procurement: format evidence"]
  Source --> Fin["Finance: format comparisons"]
  Fin --> Finish["Engine, not LLM: L1/L2 outcome or L3/L4 gate"]
  Supply -. injected fault .-> Stop["FAILED; no transaction"]
```

Four 850ms slots plus finish, all triggered by source calls reading the
clock. No recursive/dynamic delegation, messaging, independent tenants/
credentials, token budget or transient model context. Browser errors are
visible; connected currently cannot invoke Foundry. Agent-scoped identity,
memory, evaluation and production limits are absent. Earliest proposed
hosting is **one** multi-role Foundry app (ADR-002), not four independently
published agents. Role labels are not enforceable grants.
See [agent inventory with industry-specific labels](docs/current-state/agent-inventory.md).

## SECTION 9 — Agent harness capability assessment

Evidence abbreviations: **Sim** `frontend/src/services/simulation.ts:87-275`,
**Fixtures** `simulation-scenarios.ts`/`simulation-industries.ts`/
`simulation-story.ts`, **API** `backend/src/aurora/api.py`, **Domain**
`backend/src/aurora/services.py`, **DB** `models.py`, **Gallery**
`frontend/src/features/architecture/`, **Design** `docs/agent-design.md` and
`bootstrap.md`. No native enterprise harness component is operational here.

| # / capability | Actual technology and status | Evidence and gap |
|---|---|---|
| 1 Model inference | **Not implemented**; provider dependency/config only | API health, `config.py`; no SDK invocation, model/version/token facts |
| 2 Agent execution loop | **Simulation only**, custom clock/switch | Sim `advance()`; no SDK loop or tool-step evaluation |
| 3 Goal management | **Simulation only**, fixed trigger and plan | Fixtures; no dynamic objectives, constraints vary by case/L-level |
| 4 Task decomposition | **Simulation only**, four preassigned steps | Sim; hard-coded, no model or new task scheduling |
| 5 Planning | **Simulation only**, `plan` strings and rankings | Fixtures/Sim; no arbitrary planning/delegation |
| 6 Context engineering | **Partially implemented**, typed incident/quote retrieval and templates | Domain analysis reads local SQL; no per-agent retrieval/gathering pipeline |
| 7 Context compaction | **Not implemented** | No conversation or token window |
| 8 Short-term memory | **Simulation only** for run history | Sim; no model conversation/session store |
| 9 Persistent memory | **Partially implemented** business state | DB + browser; no retrievable long-term skill/LLM memory |
| 10 Procedural memory | **Simulation only** templates/runbook strings | Fixtures; no replay/reuse selection by learned context |
| 11 Reusable agent skills | **Not implemented** as runtime capability | Design/Gallery; engine helpers aren't skill objects |
| 12 Tool discovery | **Simulation only** display labels | `AgentNetwork.tsx`; no endpoint/provider discovery |
| 13 Tool registration | **Not implemented** | Design; no native callable tool registration |
| 14 Function calling | **Not implemented** by a model | Domain internal functions only; no tool call/reply transport |
| 15 MCP connectivity | **Planned** | Design/Gallery; no server/client/auth |
| 16 Agent-to-agent communication | **Simulation only** role timeline | Sim; no async channel or producer of `agent_messages` |
| 17 A2A protocol | **Not implemented** | Gallery; no cards/endpoints |
| 18 Multi-agent orchestration | **Simulation only** sequential template roles, bounded | Sim; no dynamic supervisor, parallel model delegation or SDK |
| 19 Event-driven activation | **Partially implemented** local HTTP→event | Domain `activate`, DB outbox; no dispatcher/subscriber |
| 20 Durable workflow execution | **Partially implemented** persisted transitions | DB `workflow_runs`; no autonomous worker/resume, retries or orchestration history |
| 21 Checkpointing | **Implemented and verified locally** versions/step counts | Domain `state`, Sim `runs`; application-owned, no managed backend |
| 22 Human-in-loop approval | **Implemented and verified** locally, plus **Simulation only** browser | Domain `decide`, Approval UI; real users/roles not connected |
| 23 Agent identity | **Planned** | Gallery/ADR-007; no distinct Entra-agent/workload subject |
| 24 Agent-specific authorization | **Not implemented** | Design display contracts; no principal executing on behalf of agent |
| 25 Tool-level authorization | **Partially implemented** separation in HTTP domain | Domain `require`; UX labels not credential grants, no tool host |
| 26 Execution isolation | **Partially implemented** isolated browser workspaces, transactional local DB | No tenant/user sandbox boundary, role/process isolation |
| 27 Retry and recovery | **Partially implemented** query retry, durable records, idempotent reruns/receipt | App/Domain; no worker retries/backoff/recovery after model/queue crash |
| 28 Cancellation | **Not implemented** as user/run control | CANCELLED is recognized in statuses, no command/agent cancellation |
| 29 Token/execution budgets | **Partially implemented** fixed script, HTTP timeout, financial caps | Sim/API client/Domain; no token, cost, tool round or concurrency budget. |
| 30 Guardrails | **Implemented and verified** business gates, not AI runtime | Domain `evaluate/execute`; no Foundry config/runtime guardrail |
| 31 Prompt injection protection | **Not implemented** as model safeguard | No untrusted doc/model ingestion path; design and icons only |
| 32 Agent tracing | **Simulation only** evidence plus local SQL audit | Sim/DB; no distributed model/tool events or trace correlation |
| 33 Agent evaluations | **Planned** | No dataset/evaluator/score/gate; scenario unit tests not AI evals |
| 34 AI red teaming | **Not implemented** | No active AI to test; Gallery only |
| 35 Agent lifecycle management | **Not implemented** | No registrations, publishing, update or retirement |
| 36 Enterprise agent registry | **Not implemented** | Gallery 06 illustrative HTML/SVG roles, no fleet lookup |
| 37 Business outcome verification | **Implemented and verified locally** receipt, **Simulation only** capacity/mitigation | Domain `receive`/Sim; no external telemetry proof or realized ROI |
| 38 Continuous monitoring | **Partially implemented** polling/history during open UI | App queries and DB; CI validates static release; no worker/Monitor agent loop |

## SECTION 10 — Data architecture

Browser profile fixtures compile with the app; only local synthetic
application records go to per-origin LocalStorage. Key
`aurora-simulation-v1` (Retail), suffix `:<industry>` plus revision for
Banking/Healthcare/Engineering. Version/industry and selected fields are
validated; confirmed reset for one industry doesn't mutate Connected or
other keys. Virtual Retail explorer can generate 500 products, 50 suppliers,
30 stores, 6 warehouses, 3,000 inventory records, 50,000 sales and 2,000
seed orders in JS; it pages after generation. Overview's Retail
**$9.765M** total and **34%** margin are independently fixed stubs, not
computed from those rows; monthly proportions are fixed. Five operational
profiles have 3 assets/sites/providers and 9 inventory/capacity rows plus
fixture quotes, budget and policies. Connected derives sales/margin/markets/
monthly aggregates from the relational database.

Connected source of record for this snapshot is **SQLite**. SQLAlchemy
opens per-request sessions, SQLite FK/WAL and 30s busy timeout. Seed fixed
random/Faker seed `20261201`, 2026-12-01 reference and synthetic 180-day
seasonal sales; expiry 2035-01-01. Read data via API/ORM, write at explicit
transaction steps; local seed reset only isolated SQLite. Optional
`AURORA_DATABASE_URL`/`AURORA_DATA_SOURCE=enterprise` does not import data or
prove provenance or a tested Azure SQL dialect. No blobs, real enterprise
data, network data source, customer dumps, analytical copy or synchronization.
Actual in-memory seed counts: 6 markets, 30 stores, 6 warehouses, 500 products,
50 suppliers, 50 contracts/performance and supplier-product links, 3,000
stock rows, 5,000 synthetic customers, 50,000 sales, 2 forecasts, 4 quotes,
1 budget, 10 policy descriptors, 2,000 POs/items; operational/agent tables
initially empty. No app relies on actual LLM evidence.

**29 actual tables** (`models.py:21-316`): `countries`, `stores`,
`warehouses`, `products`, `suppliers`, `supplier_products`, `supplier_contracts`,
`supplier_performance`, `inventory`, `customers`, `sales_transactions`,
`sales_forecasts`, `supplier_quotes`, `procurement_budgets`, `business_policies`,
`business_events`, `incidents`, `workflow_runs`, `agent_executions`,
`agent_messages`, `tool_executions`, `proposed_actions`, `approval_requests`,
`purchase_orders`, `purchase_order_items`, `executed_actions`, `audit_logs`,
`business_impact`, `outbox_events`. One initial migration `a5de8b4b2d35`;
verified upgrade/check/downgrade on disposable SQLite. Schema and seed
details and full ER diagram in [data model](docs/current-state/data-model.md).

```mermaid
erDiagram
  WAREHOUSES ||--o{ INVENTORY : stocks
  PRODUCTS ||--o{ INVENTORY : tracks
  STORES ||--o{ SALES_TRANSACTIONS : records
  SUPPLIERS ||--o{ SUPPLIER_QUOTES : offers
  BUSINESS_EVENTS ||--o| INCIDENTS : opens
  INCIDENTS ||--o| WORKFLOW_RUNS : versions
  INCIDENTS ||--o| PROPOSED_ACTIONS : proposes
  SUPPLIER_QUOTES ||--o{ PROPOSED_ACTIONS : grounds
  PROCUREMENT_BUDGETS ||--o{ PROPOSED_ACTIONS : bounds
  PROPOSED_ACTIONS ||--o| APPROVAL_REQUESTS : exact_binding
  PROPOSED_ACTIONS o|--o| PURCHASE_ORDERS : produces
  PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : includes
  INCIDENTS ||--o{ AUDIT_LOGS : records
  INCIDENTS ||--o{ OUTBOX_EVENTS : stages
```

## SECTION 11 — Microsoft Fabric and enterprise data readiness

**Not implemented**: workspace/capacity binding; OneLake; Fabric Mirroring,
Azure SQL or Open Mirroring; shortcuts; Data Factory; Lakehouse; Warehouse;
RTI/Eventstreams/Eventhouse; Power BI and semantic models; Fabric IQ,
Ontology/Data Agents/Catalog; Purview integration; Fabric APIs/MCP/identity-
aware access. These are illustrated in assets `04`, `05`, `07`, `09`.
No actual workspace, items, tenant permission, pipeline or capacity
verified. Tenant-wide capacity/entitlement remains **Unknown**. Operational
record is SQLite locally; Azure SQL planned. SQL primary/foreign keys and
facts/dimensions support a future data contract for sales, stock, orders
and decisions, not a ready replica. Preserve transaction state in SQL;
establish provider schema compatibility, change/freshness semantics,
row/column policy, mapping/FKs and licensed workspace before integration.
Existing interfaces for future review: `analysis()`, `enterprise`, `overview`
and typed domain DTOs. None reads Fabric. Gallery bus groups source examples
and should not be read as universal Mirroring support.

## SECTION 12 — Enterprise context and knowledge architecture

**Implemented:** structured SQLAlchemy reads of inventory/forecast/quotes,
current supplier capacity/flag/contract expiry, products and historic sales
in Connected; browser reads typed fixtures and template `plan` strings.
Supplier contract text is a short fixture/column; policy text in
`business_policies` is display metadata. `evaluate()` hard-codes
deterministic checks in server code; there is no policy document interpretation.

**Not implemented:** unstructured ingestion/retrieval, RAG, vectors, Azure
AI Search, Foundry IQ knowledge bases, Fabric IQ, Work IQ, Web IQ/Web
grounding, Microsoft 365 context or Microsoft Graph, business ontology,
distributed semantics and results-to-source citations. Browser shortcuts
such as `SIM-QUOTE-*` are stub evidence IDs, not source citations. No agent
prompt files exist. The demo's fixed templates mention scenario plans,
facts, suppliers/runbooks and synthetic numbers, not actual enterprise
knowledge. Potential future grounding seam: validated read DTOs with
provenance/citations and separate eligibility/shaped evidence contracts.
Do not delegate approval/policy to retrieved text, and don't assume
sector regulations or clearances from theme labels.

## SECTION 13 — Tools, MCP and agent connectivity

The [complete request/response and tool inventory](docs/current-state/api-and-tool-inventory.md)
lists **13 actual business endpoints**, including read-only
`GET /api/{health,me,overview,incidents,approvals,agents/executions}`,
`GET /api/incidents/{id}`, `GET /api/enterprise/{resource}`, and writes for
activation, proposal, approval decision, purchase and receipt. Supported
enterprise collections: products, stores, warehouses, suppliers, inventory,
sales, purchase-orders, budgets, quotes, policies, countries, contracts,
audit and outbox. Connected read DTOs are built from the DB, with `Page`
typed for list pagination and most others dict responses. Configured FastAPI
supplies OpenAPI; no generated TypeScript client. Local principal and
business domain enforce auth, not client-supplied role.

Activation `{event_id}` creates checkpoint; proposal `{quote_id,budget_id?}`
binds server-side quote; decision `{decision,digest}` verifies equality/
expiry; execution and receipt are explicit ID commands. Read comparisons
return `{product,markets,options,recommended_quote_id,at_risk_cents,methodology}`;
buying/fulfillment are separate audited SQL writes. Human origin is set
in the service; recommendation alone doesn't authorize.

**Actual invocable agent tool count: 0.** Browser labels Inventory/
Capacity, Recent Usage, Quotes/Approved Providers, Runbooks and Finance
simulate read evidence. Internal typed/deterministic functions accept
scenario/site/quote/state and return evidence and comparisons; no identities,
tool manifests or service credentials. Browser dispatcher adds
`/simulation/controls` and `/simulation/failure` locally only. No native
function calling, MCP server/client/Foundry Toolboxes, A2A endpoint/cards,
APIM or AI Gateway, model router, token limits, processing rate limiting or
agent invocation policies. No arbitrary SQL/shell/tool exposure. Future
read tools and action proposals must reuse domain services, keeping
write authority server-side.

## SECTION 14 — Workflow and event architecture

Browser adapter labels an event by case type and synthetic context. Runs
store UTC creation, `started_at`, completed count, captured fault flag;
query reads call `advance()`; step times derived from epoch. No online
worker/server: page restart may catch up elapsed steps on next access,
not independent background execution. Approvals persist and expire 30m.
Inject failure before new run to stop early; no automatic retry,
cancellation or dead-letter routing. Case history can display old runs,
not advance a terminal state. See §6 and [sequences](docs/current-state/architecture-diagrams.md).

Connected source `aurora.local.simulator` creates typed business event
`SupplierDisruptionDetected` with `id/event_type/schema_version=1,
correlation_id/source/created_at/payload`; payload identifies
`SUPPLIER_DISRUPTION_001`, modeled supplier ID and 14-day disruption.
`OutboxEvent` includes a separate ID, incident ID, correlation ID, type
and nullable published time; emitted types: `IncidentCreated`,
`ActionProposed`, `ApprovalRequested`, `ApprovalGranted`,
`ApprovalRejected`, `PurchaseOrderCreated`, `GoodsReceived`,
`IncidentResolved`. Entries are inserted in DB commits, not sent anywhere.
`Incident` and `Workflow` state use explicit transitions in `services.py:
49-89,239-515`: DETECTED → AWAITING_APPROVAL or APPROVED/REJECTED →
APPROVED/REJECTED → MONITORING → RESOLVED; proposal separately claimed
as EXECUTING and marked EXECUTED in transaction. Aspirational stages in
bootstrap not all emitted here.

Unique `event_id`, one proposal/approval/order per incident/proposal,
conditional pending claims, atomic budget/capacity and idempotent receipt
protect local state. Existing committed order/receipt can be read on a new
request; no durable automatic resumption, no worker processing receipts,
timeouts/backoff policy, cancellation commands, broker ack, dedup service
or DLQ monitor. 8-second frontend fetch timeout and one query retry
aren't workflow retry or transaction replay. Service Bus package present
but not connected; no Event Grid, Functions, Durable Functions/Scheduler,
Fabric RTI integration. Restart with same SQLite file retains state; no
connected force reset or simulation replay on failover.

```mermaid
sequenceDiagram
  actor Presenter
  participant Browser as Browser Banking L3
  participant State as Industry LocalStorage
  Presenter->>Browser: Start Payment Cutoff at Risk
  Browser->>State: Script 4 roles; rank $38,000 2-hour standby
  Browser->>State: Persist pending Executive approval
  Presenter->>Browser: Confirm simulated approval
  Browser->>State: Recheck bounds and reserve standby slots
  Presenter->>Browser: Confirm simulated capacity activation
  Browser->>State: Add 2,280 slots and mark resolved once
```

## SECTION 15 — Governance and business authorization

```mermaid
sequenceDiagram
  actor U as Connected local operator
  participant S as Deterministic API/domain
  participant D as SQLite
  U->>S: Select eligible quote and propose
  S->>D: Store immutable inputs/digest and evaluate current records
  S-->>U: DENIED, APPROVED, or pending required-role decision
  U->>S: Confirm exact proposal using proper approver role
  S->>D: Claim unexpired PENDING decision once
  U->>S: Explicit Execute Purchase
  S->>D: Revalidate params, approval, quote, contract, budget and capacity
  S->>D: Claim state, reserve, create one PO/action/impact/audit/outbox
  U->>S: Separate receipt confirmation
  S->>D: Claim order once, update inventory, resolve, record evidence
```

The app's human recommendation and declared tier never directly place a
Connected order. Backend `evaluate` uses approved/unrestricted supplier,
current contract and quote, exact fields, sufficient capacity and budget,
positive inputs; Deny overrides value. At ≤$5,000 eligible quote needs
no additional decision; >$5,000 Manager, >$25,000 Executive. Approval
digest is SHA-256 over stable sorted JSON for incident, quote, budget,
supplier, product, quantity, amount — **not a proposal version**. At
decision checks current exact digest, actor role, status and expiry,
updates audit; at execution revalidates and atomically claims APPROVED
proposal, increments reserved cents, decrements supplier capacity, logs
order/action; order creation doesn't add stock. Receipt requires order,
allocates quantity across forecast warehouses in one commit, does not
claim actual deliveries; updates `business_impact.simulated_recovered_units`.
Admin is the sole stock HTTP identity but direct tests cover otherwise
insufficient roles, expiry, altered quote and concurrent transaction.

Simulation approval uses opaque generated reference and cloned/equal
params with expiry, tier and budget; state is scoped by origin and industry,
not isolated per tab, and edits remain untrusted. L3 approval auto-applies
simulated action, unlike Connected. Service integrity tests are evidence
for local behavior only. Production role separation, explicit tenant/
budget scope, policy-version binding, true system of record with Azure SQL
concurrency proof and independent audit/retention remain gaps. No
modification or exploit test was performed.

## SECTION 16 — Microsoft Agent 365 readiness

**Not implemented**: Agent 365 registration/integration, enterprise
registry, published Foundry agents, Agent ID blueprints/identities/owners,
publish/retire lifecycle, fleet observability, M365 productivity agents,
Copilot Studio, Teams or Graph. Code and package inventory show no such
transport or auth. Diagram 06 and `BriefingEvidence.tsx` show a four-role
logical inventory with illustrative/not-connected status, not tenant
records. The four roles are internal TypeScript IDs when simulated and
planned contracts when Connected. They are neither independent deployed
agents nor an actually deployed single app; one hosted multi-role app is
the proposed ADR. No distinct workload identities verified. Stable role
keys, incident IDs, business correlation and result fields may later be
mapped to telemetry after custody, ownership and consent checks. Tenant
settings/licensing beyond checked AURORA scope are **Unknown**. No
registrations or Graph calls were made.

## SECTION 17 — Security architecture

| Area | Actual control / enforcement | Gaps and evidence |
|---|---|---|
| Local API access | Peer/host checks, local-origin guard for browser mutations; dev Administrator returned server-side, write-role functions, no caller role header trusted | `security.py:10-23`, `api.py:29-59`, `test_api.py`; loopback is not Entra or customer access, health/HTTP docs have lighter guard; no separate real identities, scopes or maker/checker binding |
| Frontend and data separation | Source picker, cache clearing, origin/industry storage, stub provenance, no automatic replay and no browser credentials | `App.tsx`, `api.ts`, `simulation.ts`; no user authentication or browser store integrity/multitab safety |
| Validation / SQL query safety | Pydantic write input, ORM allowed columns/resources and literal LIKE escaping, positive/unique/FK checks | `schemas.py`, `api.py`, `models.py`; mostly dict response serialization, no production data authorization/redaction |
| Business authority / audit | Rule engine, digest and expiry, conditional claims, policy/approval audit, budget/stock/receipt checks | `services.py:169-515`; proposal version not bound, no separately verified identity, cross-service recovery or signed tamper-proof logs |
| Deployment identity and secret handling | No credentials packaged or needed for static demo; job-scoped OIDC planned/configured in manual preflight; nginx API returns 503, headers nosniff, DENY framing and origin-preserving policy | `frontend/nginx.conf`, `.github/workflows/azure-preflight.yml`; dev environment absent, federation not verified; no runtime managed identities, Entra RBAC/Agent ID, Key Vault or rotation. Do not expose loopback dev auth. |
| Network / privileged posture | Local host boundaries only | No project public deployment, VNet, private endpoints/Link, Firewall, Conditional Access, PIM, Azure Policy or power to infer tenant controls. |
| Model safety / DLP | App never invokes a real agent, deterministic authorization separate | No AI Guardrails, Content Safety, Prompt Shields, prompt-injection/grounding validation or protected agent egress. No Purview policies/DLP/lineage; UI hiding columns is not SSR redaction. |
| Defense / monitoring | Local audit + logging, no model/sensitive payload needed for screenshots | Defender for Cloud/XDR, Sentinel/Security Copilot no integration verified, no central incident/retention pipeline. |
| Dependencies and source controls | Pinned actions/locks, runtime npm audit succeeds in CI; test-covered security cases | GHAS, Code Security, Secret Protection and dependency review enablement not evidenced; no CodeQL/Dependabot workflow. GitHub API reported `main` not protected; org-wide rules are not assumed. Windows dev-tool advisory documented historically, not reassessed in this discovery. |

This is a defensive control assessment, not an exploitation or compliance
certification. [Full control-by-control assessment](docs/current-state/security-assessment.md)
details enforcement location, limitations and evidence.

## SECTION 18 — Observability and responsible AI

- **Simulation:** per-role findings/evidence model label, synthetic
  timestamps, role IDs and incident IDs, browser timeline and fault reason.
  Run counts show scripted completed steps. No token, cost, latency,
  reasoning or TLS trace implied. A reference execution stage may highlight
  a real recorded **demo** outcome without giving it cloud provenance.
- **Local Connected:** `audit_logs {id,incident_id,actor,kind,message,created_at}`
  timeline + outbox `{id,incident_id,correlation_id,event_type,schema_version,
  source,payload,created_at,published_at}`. Workflow failure field, structured
  HTTP errors and Uvicorn local logs. Business event ID is local correlation
  key, not distributed trace/span ID or per-request trace header.
  `AgentExecution` read contract includes model, result and time;
  `ToolExecution {id,incident_id,agent_id,name,evidence,created_at}` and
  `AgentMessage {id,incident_id,sender,recipient,content}` unused in shipped
  code. `models.py:160-316`, `api.py:236-255,302-312`. The observability page
  displays brief records, not an eval or reasoning transcript.
- **Missing:** OpenTelemetry setup/export, Application Insights/Log
  Analytics/Azure Monitor, real Foundry model traces, task timing/token or
  cost metering, Foundry Evaluations, AI Red Teaming, Agent 365 telemetry,
  trace retention/redaction and SLOs. Package declarations not evidence.
- **Business impact:** cost/delay estimates and modeled quantities,
  not observed revenue/ROI. `$132,000` for flagship is forecast loss
  avoided under fixed lead assumptions, not cash profit. Read dashboard
  badges/formulas and separate action from verification. Do not create
  synthetic inference metrics or private chain-of-thought in a future system.

## SECTION 19 — Azure infrastructure inventory

**Verified integrations: 0.** Checked repository IaC/deployment artifacts,
GitHub environment/workflow status and Azure via existing CLI read only.
The documented target dev resource group's existence check returned **false
in the selected subscription**. No dedicated app, project or URL was
verified; no tenant/resource identifiers or login values included. Do not
infer absence outside that scope. Azure MCP CLI generator failed to
initialize; the bounded direct read succeeded. No cloud data-plane operations
or M365/Fabric tenant permissions checked.

| Azure category | Actual state | Intended mechanism / dependencies |
|---|---|---|
| Foundry/project/model/hosted app | Planned; no resource, version, quota, SKU or running identity verified | Proposed one hosted app and configured model after official hosted-region/quota/cost review |
| Container Apps/ACR | Planned local portable image prerequisite only | CI-proven non-root standalone nginx container; no cloud image publishing/control plane |
| Azure SQL/Service Bus | Planned; local SQLite and persisted rows only; Standard Service Bus proposed | Verified regional SKU/auth/SQL migration, runtime worker/dispatch and three topic types still absent |
| Durable Task Scheduler / Event Grid / Functions | Reference/not implemented | No underlying resources adopted |
| Storage/Key Vault/APIM/AI Search | Not implemented, some documented conditional/reference | No SDK integration, templates or direct dependency; formal approval needed if adopted |
| App Insights, Log Analytics, Monitor | Planned | No configured exporter or verified cloud ingestion |
| Identities, VNet, Private Endpoint, Firewall, Azure Policy, Defender | Not verified/configured for AURORA | Target workload identities and secure connectivity, not resource claims |
| Fabric capacity, workspace, Microsoft 365 / Agent 365 | Not verified | Tenant constructs distinct from ARM scope; no item/content queries, no tenant data. |

Draft region **Southeast Asia**, no actual AURORA region/tier/SKU found.
`azure-preflight.yml` requires non-secret variable names and environment
`dev`, sets job-level `id-token: write` and performs an approved read
inventory if configured. `dev` absent and preflight has zero historical runs.
Federation, role assignments and deployment identity are unverified.
See [detailed resource class inventory](docs/current-state/azure-resource-inventory.md).

## SECTION 20 — GitHub and DevSecOps architecture

Private repo, `main`, `feat/*` / `fix/*`, conventional commits and PR
policy documented in `bootstrap.md`/ADR-005. For this snapshot main remains
the initial demo; latest gallery and refinements are on open PR #1. Main
metadata `protected:false` does not diagnose organization-wide rules. Five
scoped `.github/instructions/` files cover agent design, backend, frontend,
infrastructure and security. `AGENTS.md` and `.github/copilot-instructions.md`
prioritize use of existing domain services, honest stubs, OIDC/approval gates.

| Workflow | Actual configuration | Latest verified result |
|---|---|---|
| `ci.yml` – Validate AURORA | Push main/feat/fix, PR, manual dispatch; pinned actions, contents read, concurrency by ref. `portable-demo`: npm ci, runtime audit, lint, Vitest, Chromium, production browser tests, static artifact, ephemeral commit-tagged nginx and health/deep links/503. `connected-local`: Python venv/locks, Ruff/format/mypy/pytest, isolated Connected browser tests. | PR [46651156486](https://github.com/bikrade/AURORA/actions/runs/46651156486) succeeded; push [46651151533](https://github.com/bikrade/AURORA/actions/runs/46651151533) succeeded. Both at `3c21886`. Initial `main` run was cancelled, not passed. |
| `azure-preflight.yml` – identity and inventory | Manual only. `dev` environment and five explicit variables, Azure Login OIDC, read-only inventory. No deployment/IaC/cost/availability/smoke or quota certification. | Zero runs; `dev` absent in repository check. Not triggered or bootstrapped by discovery. |

```mermaid
flowchart LR
  Source["Feature push or PR"] --> CI["Validate AURORA"]
  CI --> A["Node checks + production Chromium"]
  A --> Artifact["Static artifact"]
  Artifact --> Smoke["Job-local nginx container / deep links"]
  CI --> B["Python quality + pytest"]
  B --> C["SQLite fixture + Vite connected Chromium"]
  Dispatch["Separately approved manual preflight"] -. future configured dev environment .-> Read["OIDC inventory only"]
```

Not implemented: remote registry upload, Azure release job, migrations
in cloud, protected/serialized actual release, Bicep validation without
IaC, Foundry/Fabric deployments, security scanning workflows (CodeQL,
secret/dependency review, Dependabot), model evaluation gates, cloud
smoke, rollback or teardown jobs. Actual CI does run `npm audit --omit=dev`,
not full-code or secret protection. Documented rollback (last healthy
Container Apps image, forward-fix migrations or verified backup restore) is
future design, not an observed capability. No credential/tenant identifiers
or permission grants collected.

## SECTION 21 — Frontend architecture

```text
main.tsx → App (theme/mode, QueryClientProvider, DataModeContext, MotionConfig)
  └─ BrowserRouter (basename changes for non-Retail Simulation)
     ├─ Guest: ModePicker + ResetDemo, or lazy ArchitectureFeature
     └─ Shell: Sidebar + Header + source/failover controls + outlet + Footer
        ├─ Overview: AutonomySelector, KPIs, chart, AgentNetwork, recent list
        ├─ Workforce: AgentNetwork + Radix drawer
        ├─ Incidents: list → Detail → Timeline, Outcome, Confirm, supplier table
        ├─ Approvals: Confirm and operation hook
        ├─ Enterprise: URL queries, table, pagination
        ├─ Observability: source-shaped records table/empty state
        ├─ Simulator: cases, AutonomySelector, fault switch
        └─ ArchitectureFeature: tabs/cards/routes → SVG/controls/drawer/EBC
```

React 19.3.1/TypeScript 6.0.3/Vite 8.3.8, Tailwind theme mapping and CSS
variables, Radix primitives/local `ui.tsx`, Lucide, Recharts, React Flow
for Workforce only. Vite ES module client; no SSR/server component/auth
framework. `App.tsx` owns theme, mode, industry, next-run L-level and
reset epoch. Sets `.theme-light` on DOM; theme persists across routes/
presentation during app lifetime, dark on reload. URL controls tab,
collection/search/page/order, diagram route and optional incident context
via route state; no dedicated settings store. SPA fallback needed on host.
Source changes clear TanStack Query cache and remount using source key.
Default retry 1 with ~5s stale time, polling by page. No web socket or SSE.
Request functions use typed facade, 8s network timeout, notify on
network/5xx/missing health/non-JSON and push explicit failover UI.
Valid JSON is not structurally validated beyond TS types.
Mutations invalidate without optimistic financial state. `api.ts`,
`useDataMode.ts`, `useOperation.ts`, `data-source.ts`.

Shared operational pages, storage/finances and stub engine are not per
industry forks. Profiles override roster, scenario text, units and status
language. Form focus, ARIA, Radix dialogs, skip link, SVG layer keyboard
and reduced motion are implemented; small text and workforce/mobile nav
are not independently WCAG-certified. CI uses Vitest/JSDOM and Chromium,
not multiple browser engines or customer devices.

## SECTION 22 — Complete design system

Actual CSS (`frontend/src/index.css:1-411`), not nominal spec:

| Token | Dark | Light | Token | Dark | Light |
|---|---|---|---|---|---|
| canvas | `#080f1e` | `#f7f9fc` | sidebar | `#0c1424` | `#ffffff` |
| surface | `#111c30` | `#ffffff` | elevated | `#17253b` | `#f0f4fa` |
| border | `#26364e` | `#e2e8f0` | text | `#f1f5f9` | `#0f172a` |
| secondary | `#94a3b8` | `#475569` | muted | `#64748b` | `#475569` |
| primary | `#3b82f6` | `#2563eb` | primary-light | `#60a5fa` | `#2563eb` |
| intelligence | `#8b5cf6` | `#6d28d9` | intelligence-text | `#b7a0fd` | `#6d28d9` |
| collaboration | `#14b8a6` | `#0f766e` | success | `#34d399` | `#047857` |
| warning | `#fbbf24` | `#b45309` | error | `#f87171` | `#b91c1c` |

Orbital mark `frontend/public/branding/aurora.svg` (56px landing, 40px
sidebar, 28px guest, 26px theater). Shell subtitle Autonomous Enterprise;
tagline **Sense. Think. Collaborate. Act.** Root 14px with Inter/system fallback
(no shipped font files or runtime CDN), technical monospace 11px. Common
h1 30px/550, h2 16px, h3 14px, 10px tracked eyebrow, 12px body metadata.
Picker headline 38px; gallery 29–47px clamp; KPIs 34px then 40px at wide
screen/presentation. Main max 1800px, padding28px normal/36px wide/22px
≤1280/20×16px mobile. Header64px. Sticky sidebar 240/220/200px and mobile
overlay ≤760px, no 72px collapsed rail. Card radius10 and pad22px, main
gaps vary 4–24px; no global 12-column system. Generally flat borders;
center Radix dialog radius12/460px, pad28, 65% dark overlay and
`0 20px 80px` 35%-black shadow. Service drawer right up to 425px/100dvh.

Buttons minimum36px, radius6 pad10×14, 11px, ghost32px; variant/intents
and 2px focus. Badges dot + label, 10px, subtle semantic tint. Scrollable
tables with 9px headers/11px rows, tabular amounts, 20-item pages. Explorer
search and sort/URL; fieldset radios for industry/L-level. Monthly chart
has 11px ticks, USD tooltip/table, nonanimated primary area, 215px height
(255px wide), market bars normalized to largest market. Role bubbles use
violet/blue/teal/amber and 220ms bounded reveal; reduced motion disables
animation. Approval confirmations and mutation status, empty inbox card,
labeled spinner (not skeleton), Retry alert; shell presentation expands
KPIs and hides sidebar, Gallery EBC minimizes chrome. Responsive grids
studio 3/2/1 and incident column reflow; mobile jump to outcome.
`design.md` names unshipped pages such as Evaluation and Settings and
nominal layout/tokens; implemented differences above. More metrics, states and
[SVG paint examples](docs/current-state/frontend-design-system.md) in the
companion design system. Avoid promising universal readability/WCAG solely
from the targeted checks.

## SECTION 23 — Application screenshots

**50 actual Chromium viewport screenshots**, 25 each at **1920×1080** and
**1440×900**. From the production Vite build at the snapshot, in clean
Retail Simulation contexts with API and external requests blocked, reduced
motion and deterministic browser clock during scenario replay. No API/cloud
request was attempted. Covers picker, overview, workforce, simulator, active
incident, agent handoff timeline, pending L3 approval, recorded recovery,
incidents list, enterprise data, observability, Gallery, Current
Implementation, all ten artwork pages, EBC and a light artwork screenshot.
`docs/current-state/screenshots/` holds PNGs, not embedded base64.
See [page, route and state index](docs/current-state/screenshot-index.md).

The captures are documentary viewport shots, not all-pixel long page
exports or proof of cloud; scrolled incident/diagram surfaces deliberately
focus relevant content. Connected was tested with isolated data, not
captured with actual customer records. Playwright's distinct screenshot
baselines cover both themes, and tests exercise mobile/tablet and fullscreen.

## SECTION 24 — Architecture Gallery implementation

Gallery routes and entry points are in §3. `Gallery.tsx` lazy subtree and
`diagrams.ts` registry own titles, order, notes, captions and step lists,
not geometry. Canonical ten checked-in SVGs in
`frontend/src/features/architecture/assets/diagrams/`; original design
files at a separate untracked folder are not loaded. `svg-assets.ts` uses
Vite imports, `svg-palette.ts` converts colors for white mode;
`svg-bindings.ts` associates authored IDs/shape-label sequences. No React
Flow or automated diagram layout. `Node` fields: `id,service,label,subtext,
bullets`; separate `Service` metadata defines value, caveat, maturity,
implementation, icon, docs and relationships. Lucide and local permitted
Azure service icons are used in UI/details. Accessibility labels and
focus/click select, keyboard anchors, service list, not a continuous hover
tooltip. Marker paths/SVG geometry remain author-owned. `ArchitectureViewer`
controls zoom/min0.5x/max4x, Ctrl-wheel, pan/pinch, fit/reset, Fullscreen
API, arrow/Home/End/F/+/-/0/ESC where appropriate; walkthrough 3.5s
optional timer, play/pause, step/reset. No automated execution/talk.
Exports theme-matched SVG and 2× raster PNG not incident data. Status
checkbox shows list statuses, not badges painted on art. Drawer separates
provider maturity from AURORA implementation. Role names/examples and
related existing outcomes adapt in surrounding UI; authored labels stay
fixed (often Retail examples).

| # / slug and SVG viewBox | Display purpose / key services | Major relationship and caveat |
|---|---|---|
| 01 `microsoft-ecosystem` 880×850 | Microsoft Agentic Enterprise: GitHub/Copilot, Teams/M365/Studio, Foundry/Agent Framework, Agent 365/Entra, gateway/protocols, IQ/data, Azure execute/security | Seven semantic bands and foundation; dashed coordination not runtime chain. Larger outlined light tiles, keyboard layer selection. |
| 02 `solution-architecture` 760×700 | AURORA system, Actions, ACA/API/worker/Durable Task, Foundry, APIM, policy/approval, Fabric/IQ/Bus/SQL | Explicitly anchored routes and optional policy path; Agent 365 parallel. Not local topology or a cloud deploy. |
| 03 `agent-harness` 700×565 | Model, six context/work/tool facets plus durability/safety, identity/governance | Radial conceptual spokes and native-capability stages; no all-in-one harness assumed. |
| 04 `fabric-onelake` 760×735 | Ten source tiles, mirroring/shortcut/DF/RTI mechanisms, OneLake, IQ, access and agents | Abstract ingestion junction, analytics not operational write store. Generic join does not establish support per source. |
| 05 `microsoft-iq` 720×490 | Fabric, Foundry, Work and optional Web IQ into governed context and agents | Aggregation to authorized evidence, four selects. Smaller/readable tile labels; no actual integration. |
| 06 `agent-365` 760×585 | Control plane/agent sources, registry/permissions/telemetry/lifecycle, Entra/Purview/Defender | Illustrative fleet table without registered/connected AURORA identities or traces. |
| 07 `governed-connectivity` 720×565 | Entra identities, APIM AI Gateway, model/tool/A2A, deterministic approve/allow/deny | Three conceptual branches; app gates consequential writes only. APIM is not live or mandatory for every tool. |
| 08 `zero-trust-security` 760×605 | Eight bands of identity, network, runtime, data, transaction, threat, supply chain and assurance | Flat text/rect SVG bound to selectable layers; reference, not certification. |
| 09 `autonomous-execution` 760×620 | Nine stages, Bus/RTI, Foundry/Fabric IQ, APIM/policy, AURORA/Teams, SQL/Mirroring, oversight/outcomes | Serpentine target path and verification feedback; highlighting respects actual autonomy for a recorded case, design ink retains proposed path. |
| 10 `github-devsecops` 720×555 | GitHub developer/repo and CI/Advanced Security, azd/Bicep, Foundry/Azure/Fabric, feedback | Vertical concept; actual CI validates only, no product release implied. |

All files are numbered `{NN}-{slug}.svg` under canonical assets.
[Per-diagram service label/subtext map, connector detail and caveats](docs/current-state/architecture-diagrams.md)
is included along with the actual SVGs and screenshots. Visually validated
both themes/comparable fit and selected contrast/routes; untested
projectors, font-dependent rendering and density at small sizes remain.
Risk is misreading reference nodes/names/features as implemented:
Current Implementation, service statuses, captions and presenter notes
are part of the demo contract. Status/maturity is a curated snapshot
(`services.ts` review date), not tenant discovery.

## SECTION 25 — Microsoft ecosystem capability inventory

The [complete technology-by-technology matrix](docs/current-state/microsoft-capability-matrix.md)
is part of this package. The following summarizes all platform domains;
each status is AURORA's state, not vendor GA.

| Microsoft capability | Actual implementation status | Current implementation technology | Relevant files or evidence | Current limitation |
|---|---|---|---|---|
| GitHub, Copilot, Actions | Implemented and verified for engineering | Private repo/PRs, Copilot conventions and validations | GitHub run evidence, instructions, `ci.yml` | No cloud CD; GHAS/Code Security/Secret Protection status unknown |
| azd, Bicep, ACR, Container Apps | Planned | Draft release plan, local CI Docker artifact | `.azure/deployment-plan.md`, Dockerfile | No infrastructure or deployment |
| Foundry stack, Framework/Harness, Models/Router | Planned/not implemented; dependency/DTO partial | Optional strings, locked provider, no inference calls | `config.py`, `schemas.py`, health flag, Gallery 03 | No project, hosted agents or model writer |
| Toolboxes, skills, memory, MCP/A2A | Not implemented or documented targets | Stub evidence and in-app persistence, no native tool protocol | `simulation.ts`, Gallery 03/07 | No registered/callable tools/independent runtimes |
| Foundry IQ, Work/Web IQ, M365/Teams/Studio, Graph, Dynamics/Power Platform/Automate | Not implemented | Reference slides | Gallery 01/04/05/06/09 | No enterprise work/knowledge connectors, licensing or agent channels |
| Fabric, OneLake, Mirroring/shortcuts/DF/RTI, Lakehouse/Warehouse/Eventhouse | Not implemented | Reference SVG, relational read interface not a feed | Gallery 04, `models.py` | No capacity/workspace, mirrored state or analytical feeds |
| Fabric IQ/Ontology/Data Agents, Power BI/semantic models, OneLake Catalog | Not implemented | Recharts/SQL, typed case context only | `Overview.tsx`, Gallery 04/05 | No ontology, catalog, DAX or BI integration |
| Agent 365/Entra/Entra Agent ID, registry and lifecycle | Reference/planned | SQL local actor and illustrative browser role inventory | `security.py`, Gallery 06 | No IAM grants or native telemetry/registrations |
| Azure SQL, Service Bus, Durable Task | Planned/reference; local persistence partial | SQLite, timed browser script and SQL outbox | DB/service layers, ADRs 003/004 | No broker dispatch, durable task runtime or cloud dialect proof |
| Azure Functions, Event Grid, Storage, Cosmos DB, AI Search, APIM/Gateway | Not implemented | None; gallery capability labels | SVG registry, manifest/config scan | No deployment or data-plane paths |
| Security services (RBAC/MI/Key Vault/Purview/Defender/Sentinel/Security Copilot/Policy/Firewall/Private Link/Content Safety/Prompt Shields) | Planned/reference only | Local middleware, validation and policy not native services | §17, Gallery 08 | No organization control evidence |
| Azure Monitor/Insights/Log Analytics/OpenTelemetry/Foundry traces/evals/guardrails/red team/Cost Management | Not implemented in app; telemetry dependency partial | Stub records and local audit | §18, lock/CI | No exports, actual model evidence, spend/budget alerts |

## SECTION 26 — Custom implementation versus native Microsoft services

| Capability | Existing custom / why | Native service already integrated? | Preservation and limitation |
|---|---|---|---|
| Planning, orchestration, context | TS fixture catalog, outcome rules, template role sequence (`simulation.ts`), chosen for isolated EBC demo | None | Keep explicit Simulation; a production runtime must not silently return stubs |
| Memory and tools | Browser case storage; `AgentNetwork` evidence labels; `services.py` synchronous checked reads/writes | None | Conversation memory, tool manifests or transport not present |
| Event/workflow | HTTP/system event adapter, SQL state/checkpoint and transactional outbox; local reproducibility | None | SQL owns truth; event delivery/restart/retries unimplemented |
| Data and retrieval | Faker/random seed, SQLite and SQLAlchemy comparisons/aggregates; fixed JS browser inputs | None | Distinguish files, runtime records and analysis; no Fabric/Dynamics/Search ground truth |
| Human approval / policy | Bound exact snapshots, expiry, roles, budgets and server service exceptions; UI invokes confirmations | None | Preserve deterministic business validation and dedup; no LLM authorization |
| Secret/identity/security | Loopback principal, local-origin guard, conditional SQL, pinned CI | GitHub Actions only as engineering CI; no runtime Entra/Key Vault | Separate enterprise identities/auth from business rules |
| Observability/registry | SQL audit, execution-schema reads/stub history, illustrative fleet table and static diagram | None | Avoid fabricated traces; real runtime needs integrated observability/ownership |
| Models/guardrails | No inference; policy scope is business | No | Require real invocations and truthful status before claiming model protection |

The original target keeps backend deterministic and externalizes model
reasoning, authentication, durable execution and analytics where justified.
The current state supports an assessment of those seams; it is not approval
of a modernization or a required Azure SKU.

## SECTION 27 — Testing and quality assessment

Fresh local verification at the recorded snapshot:

| Command / check | Outcome | Coverage / caveat |
|---|---|---|
| `.venv/bin/ruff check backend migrations`; `.venv/bin/ruff format --check backend migrations`; `.venv/bin/mypy backend/src` | Passed; 16 files formatted, mypy 10 source files | Static style and typing |
| `.venv/bin/pytest -q` | **22 passed**, 0 failed/skipped reported | HTTP, seed cardinality and repeat, cost choice, role/approval/digest/expiry/rejection, policy edge values, SQLite replay/race/stock/receipt |
| `cd frontend; npm run lint; npm test` (Node 24/npm 11) | Lint passed; **34 passed** in 3 files | All 72 industry/slot/level combinations in suite, source/failover contracts, diagrams/layout and related services, storage/guardrails |
| `npm run test:offline` | Build and **29 passed** (15 Gallery + 14 Simulation) | Production preview, source separation, full scripted case, L1–L4, failover/reset, contrast/connector/zoom/downloads/readability, 20 visual baselines |
| `npm run test:e2e` | **7 passed** | Chromium with loopback Vite and disposable SQLite. User-driven approval/order/receipt, explorer, themes, failures and layouts |
| Disposable `.venv/bin/alembic upgrade head`, `alembic check`, `downgrade base` | All passed; no new migrations detected | SQLite only; no enterprise data used |
| Source-run fixture inventory + seed count + screenshot run | 18 case calculations verified; 29 SQL tables counted; 50 actual PNGs, exact sizes | Documentary evidence, not benchmarks or cloud validation |
| GitHub CI for `3c21886` | Both PR and push succeeded | Runtime npm audit, runner image build and boot/smoke, frontend/backend validation. No resources provisioned. |

Total **92 local tests passed** (22 + 34 + 29 + 7), with no failures or skips
reported in those four suites. No new Python/full dev dependency audit or
Docker run on this machine; use CI evidence only. Syntax and container CI
from actual workflows; no Bicep/ARM deploy validation, agent evaluation
or cloud smoke. Gaps: real model/tool grounding and policy around untrusted
documents, AuthN/Z/tenancy, Azure SQL isolation/driver, concurrency/queue
replay and restart, cross-browser accessibility, load/latency/retention,
cost and controlled live customer data. Docs in this handover are
non-implementation artifacts.

## SECTION 28 — Performance, scalability and cost

**Measured** local production build: Vite transform **3,354 modules**, build
stage about **416 ms** on the observed warmed machine (not CI/customer SLA).
Main JS **1,124.94 kB** minified/**346.32 kB** gzip; lazy gallery JS
**201.24/49.40 kB**; main CSS **64.62/12.55 kB**, gallery CSS **10.70/2.80 kB**.
Ten SVG assets ~4.7–18 kB each emitted for thumbnails and raw definitions
in gallery chunk. Existing chunk-size and dependency `use no memo` warnings;
no claim of runtime latency. Offline browser suite ~1.2m, Connected 31.2s
this run (harness times, not application response times). Main bundle
includes app, chart/network libs; gallery lazy but workflow landing loads
static asset bundle. No performance traces, cold/warm request profiling,
actual model cost or browser memory benchmark collected.

**Known bounds and trade-offs:** browser role clock 850ms×5 nominal (an
illustrative ~4.25s plus poll), not inference time; every request loads/
saves JSON and may advance runs, no arbitrary environment queue. Retail
virtual explorer materializes up to 50k rows before filtering. Connected
body resources ordered/paginated ≤100 and recent events/execute lists
bounded; analysis computes per-market DB reads and repeated queries during
polling. SQLite timeout 30s and tested conditional order, not a load suite
or Azure SQL SLA. No worker autoscaling, contention/replica evaluation,
caching policy beyond UI query state, supported live user count or cold-start
measurement. Actual licensing, model charges, region pricing, Azure/Fabric
capacity and data-plane costs **Unknown**. Proposed consumption and
**$150/month alert** in ADR-008 is not a measured cost, budget deployment or
hard cap; separate approved region/SKU/licensing and baseline needed.

## SECTION 29 — Technical debt, limitations and architectural constraints

| Category | Observed gap and impact | Evidence |
|---|---|---|
| AI intelligence and harness | No authenticated model/provider/task context, dynamic planning, grounding, safety evaluator, or meaningful inference envelope. Demo is illustrative only. | `health`, `config.py`, `AgentResult`, absent runtime imports |
| Agent collaboration/connectivity | Fixed roles/time/evidence; no durable agents, native tools, MCP/A2A, event dispatch, cancellation/resume. | `simulation.ts`, `models.py`, `services.py` |
| Data/enterprise grounding/Fabric | Fixed cases and SQLite Retail; no import/provenance validation for live records, analytical feed, semantics/OneLake/Fabric items. | `seed.py`, `analysis()`, Gallery 04–05 |
| Governance/identity/security | Local Administrator, no real AuthN/Z/scope/model tool permissions, no production audit/DLP, digest version absent; browser not concurrent-safe. | `security.py`, `services.py:169+`, `localStorage` |
| Agent 365/lifecycle | Illustrative inventory; no roles independently deployed or registered, telemetry unknown. | `BriefingEvidence.tsx`, Gallery 06 |
| Observability | No actual model traces, token latency/cost, exports, SIEM or policy proofs; simulation and confirmed local audit only. | `Operations.tsx`, `api.py`, DB schema |
| Azure infrastructure and DevSecOps | No IaC, provisioned resources or cloud acceptance, OIDC dev environment absent; no verified advanced scanning or deployment eval gates. | Current workspace, GitHub/Azure evidence |
| Design / visualization | Doc nominal layout/docs disagree with real assets in places; dense portrait art and conceptual connectors require narrative; no universal responsive/a11y verification. | CSS/Gallery source and captures |
| Customer demo and reliability | Browser samples independent of entity counts, repeated case resets input stock, static templates; no enterprise workflow, shared failures or transaction replay playback. | Simulation engine, gallery origin route, demo caveats |
| Tests / cost | Good SQLite/Chromium coverage, no multi-tenant/cloud/regression beyond browser fixtures, no latency/load/price/budget proof. | §27–28, ADR-008 |

**Explicit specification mismatches.** `docs/agent-design.md` predates the
ADR-009 exception for browser stubs: its “test fakes only” restriction still
applies to Connected inference, not explicit Simulation. `bootstrap.md`
and `docs/architecture.md` name durable event routing/states and approval
version binding as acceptance goals; runtime persists only the custom
subset and exact payload digest, with no background agent, auth or version
in the digest. `design.md` names unshipped navigation pages and a different
default rail/grid; actual layouts are in §22. The Gallery's reference
services and `services.ts` maturity terms are not verified tenant features
and do not revise the no-provisioning or design approval boundaries.

Constraints to carry forward: preserve independent Simulation route with
explicit source choice/no replay; retain per-industry isolation and level
semantics; never replace deterministic money/policy/authorization with
model discretion; server owns budget/approval/dedup; no broad tools or
private reasoning; keep verified deployment separate from reference;
GitHub Actions OIDC/protected release only after approval. ADR-002 hosting
is a proposal subject to capability verification; APIM/Fabric and other
reference SaaS are not blanket infrastructure approval. Do not read
scope or principle documentation as executable code.

## SECTION 30 — Project handover summary

| Fully working | Simulated | Partial / planned | Not verified / absent |
|---|---|---|---|
| Static EBC application, all industry routes, scenario/approval/receipt UX, local Retail database/manual rehearsal, deterministic SQL governance, Gallery SVG/presentation and CI/container validation | Four role types, browser evidence and time, 18-case local workflows, L1–L4 authority, recovery and KPI estimates | Shape of agent/workflow/outbox SQL, unused SDK settings/contracts, manual OIDC preflight definition, planned Foundry/Azure with proposed ADRs | No Azure deployment/integrations, no actual AI agents/model calls, no real enterprise data, no authenticated cloud API, no Fabric/A365/Teams or native runtime safety |

**Ten largest gaps** for an incoming architect: (1) real Entra authentication
and tenant/role scoping; (2) qualified Foundry model/host/runtime and bounded
role/tool contracts; (3) enterprise read data and traceable grounding;
(4) durable worker, outbox publishing/consumption, retries and resumable
state; (5) Azure SQL isolation/DDL/provider and real approver identity;
(6) telemetry/correlation, eval and responsible AI evidence; (7) cloud IaC,
OIDC, cost and approved region/resources; (8) Fabric data integration
with secure analytical boundaries; (9) Agent 365/Entra Agent ID ownership/
registration; (10) enterprise delivery security, resilience and non-local
acceptance. These are findings, not proposed infrastructure changes.

**Read first**: `bootstrap.md`, `design.md`, `docs/progress.md` (intent vs
evidence), `docs/decisions/ADR-009-dual-mode-demo.md`, ADRs 002–004 and 007;
`App.tsx`, `services/{api,simulation,simulation-scenarios,simulation-industries,simulation-story}.ts`
for behavior; `backend/src/aurora/{api,services,security,models,seed}.py`
and migration for authority; `frontend/src/features/architecture/` for the
status surface; browser/pytest suites, then `.github/workflows/` and
`docs/deployment.md` for current validation versus future release gates.

**Do not regress** the explicit testable mode switch, four browser levels
and named industry flows, seeded evidence integrity, deterministic server
authorization/receipt separation, user confirmation, and honest view of
what is local versus visual. Keep tests and locally runnable assets so a
failed cloud dependency does not compromise the briefing.
