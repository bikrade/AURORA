# Architecture evidence and diagram inventory

The following Mermaid views describe different scopes. Solid lines in
**current** diagrams are observed/local call paths or stored data. The
**target** view is a proposal, not a deployed system. Interactive Gallery
diagrams are also reference artifacts and are not topology probes.

## Current: standalone browser Simulation

```mermaid
flowchart LR
  Static["Loopback Vite or CI-verified static nginx host"] --> SPA["Browser: React shell, picker, scenario and approval UI"]
  SPA --> Facade["TanStack Query + source-bound API facade"]
  Facade --> Sim["TypeScript simulationRequest: read/advance/save"]
  Fixtures["18 fixed scenarios / 6 industry profiles"] --> Sim
  Sim --> Roles["Scripted Chief → Supply → Sourcing → Finance"]
  Roles --> Gate["Browser policy, approval, budget and order check"]
  Gate --> Store[("Origin-local simulated history")]
  Sim <--> Store
  SPA --> Gallery["Authored SVG gallery and EBC presentation"]
  Gate --> Recovery["Separate simulated receipt, capacity or recovery confirmation"]
  Recovery --> Store
```

No Azure, backend, worker, out-of-process agent, LLM or network tool is
necessary once static assets are served. Query activity drives clock-based
script progress and the stored role findings. No managed workflow scheduler
runs in the background. See `App.tsx`, `services/api.ts`,
`services/simulation.ts`, `services/simulation-industries.ts`.

## Current: Connected Retail

```mermaid
flowchart LR
  User["Human operator and local development approver"] --> SPA["Browser React UI / loopback Vite"]
  SPA --> Proxy["Default /api proxy, 5173/4173 to 8000"]
  Proxy --> API["FastAPI: TrustedHost, local-origin guard and principal"]
  API --> Read["SQL-grounded analysis, explorer and overview"]
  API --> Write["Explicit activation, proposal, decision, execute and receipt"]
  Write --> Policy["Deterministic policy + exact approval checks"]
  Policy --> Tx["Conditional transaction/receipt and audit"]
  Read --> SQL[("SQLite: 29 business tables")]
  Tx --> SQL
  SQL --> Audit["Audit timeline / summaries"]
  SQL --> Outbox["Outbox rows only; no dispatcher or consumer"]
  SQL --> Empty["Agent execution read API; no writers in shipped runtime"]
```

The local database, not a model conversation, owns records and workflow
status. Vite proxy only targets a loopback service by default. A compatible
configured enterprise database is possible by contract; only the seeded
SQLite path was exercised. In standalone nginx, `/api` is deliberately 503
and no backend or model is bundled. AURORA can still switch explicitly to
Simulation without a copied or replayed transaction.

## Actual orchestration and state transitions

```mermaid
flowchart TD
  Run["Simulation run: fixed scenario and one level"] --> D["DETECTED + stub event"]
  D --> C["Chief role: intake and template plan"]
  C --> S["Supply role: fixed inventory or capacity"]
  S --> P["Procurement role: option evidence or L1 signal"]
  P --> F["Finance role: deterministic comparison or L1 usage"]
  S -. injected fault .-> Failed["FAILED; no action"]
  F --> L1["L1: OBSERVED"]
  F --> L2["L2: RECOMMENDED"]
  F --> L3["L3: AWAITING_APPROVAL"]
  F --> L4["L4: approved within limit, or LIMIT_BLOCKED"]
  L3 -->|valid approval| M["MONITORING with simulated action"]
  L4 -->|checks pass| M
  L3 --> R["REJECTED if rejected or policy denies"]
  M -->|separate fulfillment confirmation| Resolved["RESOLVED"]
```

`ASSESSING` / `PLANNING` are intermediate roles in Simulation. No true
delegation, model loop, retry actor or implicit side effects. Proposal and
order statuses provide additional checkpoints; not every aspirational state
from the design is emitted by either runtime.

### Representative Connected authorization sequence

```mermaid
sequenceDiagram
  actor U as Local operator
  participant API as FastAPI domain services
  participant DB as SQLite
  actor A as Local approver role
  U->>API: Activate Retail supplier disruption with event ID
  API->>DB: Store event, detected incident, workflow, audit and outbox
  U->>API: Read incident and choose eligible supplier
  API->>DB: Read stock, forecasts, supplier quotes and contracts
  U->>API: Propose the selected quote
  API->>DB: Save SHA-256-bound proposal and pending executive approval
  A->>API: Confirm explicit exact decision
  API->>DB: Claim pending unexpired approval; record decision
  U->>API: Explicit Execute Purchase
  API->>DB: Revalidate; atomically reserve budget and capacity; write unique order
  U->>API: Confirm simulated goods receipt
  API->>DB: Claim order once, add stock, resolve, write audit and outbox
```

Role actors in this diagram are conceptual; HTTP returns the same
development Administrator. No live purchase, physical receipt, external
dispatch or agent observation is implied.

### Representative non-Retail: Banking L3

```mermaid
sequenceDiagram
  actor Presenter
  participant Web as Browser Simulation
  participant LS as Local storage
  Presenter->>Web: Start Payment Cutoff at Risk at L3
  Web->>LS: Persist 8-hour synthetic outage and original inputs
  Web->>Web: Script Chief, Banking Ops, Risk and Financial Impact
  Web->>Web: Rank $38,000 / 2-hour standby; policy requires executive
  Web->>LS: Save pending exact-parameter decision and evidence
  Presenter->>Web: Confirm simulated approval
  Web->>LS: Revalidate and reserve standby slots; MONITORING
  Presenter->>Web: Confirm Simulate Capacity Activation
  Web->>LS: Add modeled slots and mark RESOLVED once
```

### Target only, not current Azure deployment

```mermaid
flowchart LR
  User["Future authenticated command centre user"] --> FE["Planned Container Apps UI/API"]
  FE --> SQL[("Planned Entra-authenticated Azure SQL")]
  SQL --> O["Planned dispatch of SQL outbox"]
  O --> SB["Planned Service Bus topics"]
  SB --> Worker["Planned durable worker"]
  Worker --> Foundry["Proposed one Foundry app with four logically separated roles"]
  Foundry --> Tools["Proposed allowlisted typed tools"]
  Tools --> SQL
  Worker --> Gate["Retain deterministic server policy + expiring human approval"]
  Gate --> SQL
  Foundry -. future configured traces .-> Monitor["Azure Monitor / App Insights target"]
  SQL -. separately assessed analytics .-> Fabric["Fabric / OneLake reference"]
  Governance["Agent 365 / Entra Agent ID reference"] -. independent governance .-> Foundry
```

Current Azure deployment is not shown as a running topology, because no
deployment was verified. The preferred narrow standalone design would need
approved public/private ingress and no connected services. Cloud release
needs separate resource, identity, security, cost and region approval.

### Actual GitHub CI, not a deployment

```mermaid
flowchart LR
  Push["Push main/feat/fix, PR, or manual CI"] --> CI["Validate AURORA"]
  CI --> FE["Portable: npm ci, runtime audit, lint, Vitest"]
  FE --> Play["Chromium + production build + offline browser/visual tests"]
  Play --> Artifact["Upload frontend dist as Actions artifact"]
  Artifact --> Docker["Build commit-tagged nginx image on runner"]
  Docker --> Smoke["Loopback health, incident and gallery deep links; API 503"]
  CI --> Local["Connected: Python 3.13 venv, Ruff, mypy, pytest"]
  Local --> CTest["Chromium against disposable SQLite fixture + Vite"]
  Manual["Separate manual Azure preflight"] --> Gate["dev env and explicit vars; currently absent"]
  Gate -. if approved and configured .-> ReadOnly["OIDC login and read-only inventory"]
```

Checked workflow files: `.github/workflows/ci.yml` and
`.github/workflows/azure-preflight.yml`. Latest inspected commit validation:
both CI jobs passed in PR run `46651156486` and push run `46651151533`.
Manual preflight has zero runs. No artifact was pushed to Azure or a registry.

## Interactive Gallery: actual implementation

`Gallery.tsx` maps `/architecture`, `?tab=current`, `/:diagramId`,
`/presentation` and `/presentation/:diagramId` within that prefix, also
inside `/demo/{industry}`. Entry from picker, sidebar or completed incident;
`state` carries a validated incident ID or industry preview. Only execution
slide in active mode looks up a completed incident; guest does not call an API.
Current Implementation is `Operations.tsx:100` (static five layers with status
and an invariant). Browser back works, and Return to incident retains context.
Guest deep links can preselect industry from basename; reloading the shell
does not silently restore Connected credentials or mode.

`diagrams.ts` contains order, slug, display title/subtitle, category, notes,
transition and scripted steps keyed to node IDs. `svg-assets.ts` loads
the ten bundled authored SVGs (`?raw`, `?url`) and derives the light-palette
source once; not a React Flow layout, raster or third-party renderer. The
project-root draft asset folder is untracked reference input only; the bundled
01, 02, and 05 were refined on the feature branch. `svg-bindings.ts` maps
authored aliases and flat label/shape sequences to `Node{id,service,label,
subtext,bullets}`. The drawer uses `services.ts` metadata, allowed icon assets,
official links, independent maturity and implementation status; curation date
is evidence for the catalog, not new deployment verification. SVG group
keyboard/click handlers, `aria-*`, CSS focus/mute and alternate browse-service
buttons do not move nodes. The SVG accessible label is not a continuous
hover tooltip.

The viewer scales the entire authored viewBox using CSS limits, sets
`--diagram-width/height` from the asset, and applies common pan/zoom (`0.5x`–
`4x` fit), pointer capture/gesture and wheel-with-Control. Toolbar includes
fit/reset, plus/minus, previous/next and browser Fullscreen API with error
feedback. EBC has progress and keyboard arrows/Home/End/F/+/-/0/ESC,
with focused forms/dialogs excluded. Walkthrough Play/Pause/step/Restart
uses a 3.5-second timer and focus/opacity, not a live graph animation.
`export.ts` writes theme-matched authored SVG or browser rasterization at
2× source units; no interactive metadata/case evidence. Theme switching
preserves fit/pan state and geometry; app session theme isn't persisted.
`ArchitectureViewer` displays role context/drawer labels and outcome
evidence **outside** the unchanged scene (e.g. original Retail labels).
Implementation Status reveals statuses in the services list, not in the
SVG itself. No node is marked as a verified Azure deployment.

## Inventory of all ten bundled compositions

Each path is under `frontend/src/features/architecture/assets/diagrams/`
in source and under `assets/diagrams/` in the portable archive. Sizes are
raw SVG units, not screen pixels. Every composition can open a viewer;
service details depend on the practical hotspots on that slide, not on
every printed brand phrase. [Captures](screenshot-index.md) show actual output.

| Asset / ID | Purpose and major groups | Connectors, interactions, and accuracy caveat |
|---|---|---|
| `01-microsoft-ecosystem.svg` (880×850) | The Microsoft Agentic Enterprise; seven Build/Experience/Govern/Intelligence/Connect/Ground/Execute bands plus Security foundation. | Dashed joins show layers, not a runtime pipeline; no arrow marker. 36 service tiles, layer walkthrough, broader white tiles. Portrait-ish density can require zoom. GA/reference labels don't prove deployment. |
| `02-solution-architecture.svg` (760×700) | Engineering, Azure application boundary, experience & fleet, workload/Foundry roles, APIM, policy/gate and data/events. | Authored 15 endpoint-bound routes include UI→API, Service Bus→worker, worker→Foundry and optional Durable Task, tools→Fabric/IQ, policy→approval/within-limits paths→SQL. Agent 365 uses a dashed parallel governance path. Endpoint/box clearance validated; still omits many production details and differs from observed local stack. |
| `03-agent-harness.svg` (700×565) | Model hub, eight harness functions, separate identity/tools/approval/limits band and enterprise control. | Dashed spokes around a model; **Model Only → Enterprise Agent → Operational Controls**, related-node highlight. Capability composition, not evidence that every framework has each feature out of the box. |
| `04-fabric-onelake.svg` (760×735) | Source systems, Mirroring/shortcuts/pipelines/RTI, OneLake and engines, Fabric IQ, source governance and agent workforce. | Shared ingestion bus and analytical read flow; not one-to-one connector eligibility. No actual persistence or event processing. Potential mismatch: flattened diagram can imply a universal replication path; choose mechanism per source. |
| `05-microsoft-iq.svg` (720×490) | Four context quadrants into governed retrieval and AURORA agents. | Bracket convergence and retrieval→agents arrow. Four product cards expose drawer details, shorter labels use a common fit scale. Web IQ is **optional external grounding**, not proof of enterprise IQ or product consumption. |
| `06-agent-365.svg` (760×585) | Agent sources, fleet control functions and illustrative registry. | One dashed governance attachment; actual HTML table uses profile names. No tenants, published agents, identities or live telemetry. The artwork's phrase “Registered agents” labels a potential source, not local records. |
| `07-governed-connectivity.svg` (720×565) | Four roles, APIM model/tool/A2A branches, separate write decision choices. | Branch hub at gateway and policy results, straight arrows. High/low/denied/read-only walkthrough. “Entra agent identity” describes target, and connectors should not imply every toolbox call requires APIM or reads require purchase policy. |
| `08-zero-trust-security.svg` (760×605) | Eight flat defense-in-depth bands. | No connected paths, keyboard/selectable layers expose relevant service records. Not certification or configured controls. |
| `09-autonomous-execution.svg` (760×620) | Sense/Plan/Ground/Collaborate/Govern/Approve/Execute/Mirror/Verify, continuous oversight, outcome. | Serpentine target flow plus feedback loop; highlights constrained by saved autonomy & result, read-only evidence below. Base SVG includes an approval path and illustrative recovery graphics even when actual level does not. No outcome is promoted to real ROI. |
| `10-github-devsecops.svg` (720×555) | Development, repository, delivery controls, proposed orchestrated deploy, Foundry/Azure/Fabric outputs and iteration. | Straight reference links and staged walkthrough. Actual CI does not deploy, register, run eval or prove GHAS; reference title and control tiles should not be read as shipped. |

### Printed service labels and subtexts

These are concise transcriptions of visible labels, not guarantees about
product maturity. Where a tile has no subtext, only the name is listed.

- **01:** GitHub Copilot (agentic development), GitHub (source/collaboration),
  Actions (continuous delivery), Advanced Security (software supply chain);
  AURORA (command centre), Teams (human collaboration), Microsoft 365 Copilot
  (AI productivity), Copilot Studio (low-code experiences); Agent 365 (unified
  governance), Entra Agent ID (trusted identities), Agent Registry
  (discovery/inventory), Lifecycle (provision/manage/retire); Foundry Agent
  Service (managed runtime), Agent Framework (orchestration), Foundry Models
  (multi-model intelligence), Harness & Toolboxes (skills/memory/tools);
  Azure AI Gateway (access/policies), MCP (tools), A2A (agents), Enterprise
  APIs (controlled actions); Fabric IQ (business semantics), Foundry IQ
  (enterprise knowledge), Work IQ (organization), Web IQ (external); Fabric
  OneLake (mirroring/lake), Container Apps (cloud execution), Durable Task /
  Service Bus (event-driven work), SQL (record); Entra (Zero Trust), Purview
  (protection/compliance), Defender (threat protection), Sentinel (SecOps),
  Policy (infrastructure governance), Private Networking (isolation), Monitor
  (observability), Security Copilot (AI security).
- **02:** GitHub Copilot + Actions (build/test/secure/deploy), AURORA
  Enterprise Command Centre (React/TS/Container Apps), Agent 365 (fleet
  governance), FastAPI (business APIs), Event Worker (activation), Durable
  Task Scheduler (recovery); Foundry Agent Service (Framework/Harness/Hosted
  Agents), Chief Operating/Supply Chain/Procurement/Finance, Foundry Models
  (router), Foundry Toolboxes (skills/memory); API Management (AI Gateway/
  MCP/policies), Business Tools (read/analyze), Policy Engine (authorize/
  deny), Human Approval (risk-based), Transaction Gateway (controlled writes),
  Entra/managed identities/Key Vault/private endpoints/Monitor; Fabric
  (OneLake/Mirroring/IQ), Foundry IQ (knowledge), Service Bus (events), Azure
  SQL (system of record).
- **03:** AI Model (Foundry model catalog); Planning (goals/decomposition),
  Context Engineering (retrieval/compaction), Memory (session/recall), Skills
  (reusable procedures), Tools & Actions (Toolboxes/MCP/APIs), Collaboration
  (workflows/A2A), Durability (checkpoints/recovery), Safety (guardrails/
  validation); agent identity, tool permissions, human approval, execution
  limits; Agent 365, Entra, Foundry Evaluations, Defender, Purview and Monitor.
- **04:** SAP (ERP/finance), Dynamics 365 (CRM/ERP), Oracle (DB), SQL Server
  (on-prem), Azure SQL (AURORA ERP), PostgreSQL (apps), Snowflake (data), Azure
  Databricks (lakehouse), S3 (object), SaaS/IoT (signals); Fabric Mirroring
  (replication), OneLake Shortcuts (references), Data Factory (pipelines/
  connectors), Real-Time Intelligence (Eventstreams); OneLake (Delta,
  mirrored databases and shortcuts), Lakehouse, Warehouse, Eventhouse, SQL
  analytics endpoint, Fabric IQ, Ontology, Power BI semantic models, Data
  Agents, Catalog, lineage, access and Purview; Fabric IQ/MCP/read APIs,
  Foundry and the four-role workforce.
- **05:** Fabric IQ (structured data, ontology, semantic models/Data
  Agents), Foundry IQ (contracts/policies/docs, AI Search, retrieval/
  knowledge bases), Work IQ (M365, people/work, permissions), Web IQ (market
  intelligence/public web/fresh signals), identity-aware retrieval/tools/
  evidence, AURORA agents (context + reasoning + authorized action).
- **06:** Foundry Agents (pro code), Copilot Studio (low code), Microsoft
  365 (productivity), External Agents (registered agents); Agent 365 control
  plane with Registry (inventory/owner/discovery), Identity & Access
  (auth/least privilege), Lifecycle (provision/review/retire), Observability
  (interactions/activity/health), Risk & Compliance (signals/protection),
  Interoperability (M365/tools); Entra Agent ID (identity/access), Purview
  (protection/compliance), Defender (threat response); four sample role rows.
- **07:** Chief/Supply/Procurement/Finance (Entra agent identity); Azure
  API Management/AI Gateway (auth, throttling, token quota, traffic);
  Model Access (inference) / Foundry Models (deployments), Foundry Toolboxes
  (tool discovery/guardrails) / Enterprise MCP Tools (Fabric IQ/Foundry IQ/
  APIs), Agent Connectivity (A2A) / Specialized Agents (endpoints);
  deterministic business policy (write operations) branches to Allowed,
  Approval Required, Denied. Authorized writes reference Transaction Gateway/SQL.
- **08:** Identity (Entra, Agent ID, PIM), network (Firewall, Private Link,
  VNet, Azure Policy), runtime (Foundry Guardrails, Content Safety, Prompt
  Shields), data (Purview, Fabric Security, Key Vault), business controls
  (Agent 365, AI Gateway, deterministic policy), threats (Defender for Cloud,
  XDR, Sentinel), supply chain (Advanced Security, Actions, OIDC), assurance
  (Foundry Evaluations, red teaming, Monitor).
- **09:** Supplier disruption (Service Bus/Fabric RTI), activation (Agent
  Framework), context (Fabric IQ/Foundry IQ), specialist collaboration
  (inventory/sourcing/finance), validate (AI Gateway/business policy),
  human decision (AURORA/Teams), purchase (authorized API/SQL), replicate
  (Mirroring→OneLake), recovery (Fabric IQ/Foundry agents), oversight
  (Agent 365/Entra/Defender/Purview/traces/App Insights), inventory/incident/
  revenue outcomes annotated as illustrative.
- **10:** Dev + Copilot (VS Code/coding/architecture/testing), repo
  (app/bootstrap/design/Bicep/instructions), GitHub Actions + GHAS (build/
  test, code/secret/dependency checks, IaC validation, evals, OIDC, gates),
  azd/Bicep/deployment APIs (provision & deliver), Foundry (agents), Azure
  (application), Fabric (data artifacts), improvement (smoke/telemetry/evals).
