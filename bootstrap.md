# AURORA 2.0 — The Microsoft Agentic Enterprise Experience

## Mission and audience

AURORA Enterprise Command Centre demonstrates **Sense. Think. Collaborate. Act.**
to Asia enterprise executives, architects and developers. It demonstrates
fictional industry operations, not a chatbot. The user has approved a
fully scripted browser simulation alongside connected operation. Local seed and
simulation data are synthetic; connected operation uses the configured backend.
Business impact is explicitly estimated or simulated, never customer ROI.
The 2.0 target shows how Microsoft development, intelligence, data, execution
and governance services work together without transferring business authority
to a model. See [implementation status](docs/progress.md) and the phased
[modernization plan](docs/aurora-2.0-modernization.md).

## Demo independence and source choice

Offer six industry profiles for Simulation and the same six industries and 18
scenarios in the Connected Experience (see ADR-011). Retail, Banking, Manufacturing, Healthcare (non-clinical),
Telco and Engineering have three industry-relevant scenarios each. Reuse the
autonomy workflow and UI; vary typed fixture data and terminology instead of
forking the engine. Simulation runs using only
the hosted static frontend: no Python, database, Docker, credentials, Azure, model
service or external CDN at runtime. Simulate all four roles, tool evidence,
approval, purchase, receipt, recovery and controlled failure; persist isolated
browser state and provide a confirmed reset. Scripted activity is never claimed
as actual inference or production transaction assurance.

Every Simulation scenario takes an explicit per-run autonomy level: L1 Observe
(inventory/sales only), L2 Recommend (advice, no executable proposal), L3 Act
with approval (always pause for a human decision), or L4 Act autonomously within
limits (eligible purchase at or below $5,000 and within budget). L3 places the
order after approval and revalidation; L4 places it only when policy allows.
Out-of-limit L4 purchases stop instead of silently changing level. Goods receipt
remains separate from purchase; service capacity is activated in place of
receiving physical goods. Reset restores the selected industry's original data,
clears only that browser workspace, and defaults the next run to L3. Connected
behavior is unchanged.

Connected mode never substitutes stubs silently. Report unavailable services and
offer an explicit switch to simulation. Clear source-specific caches and never
copy/replay an uncertain connected transaction into the simulated enterprise.
The same frontend must run from VS Code and a standalone Azure-compatible host.
The [Connected Readiness Centre](docs/connected-readiness.md) distinguishes
local human-led Retail, future Azure execution on synthetic data and future
authorized enterprise data. A ready local API is not proof of AI or cloud access.
See [ADR-009](docs/decisions/ADR-009-dual-mode-demo.md).

## Durable scope

Supplier disruption remains the connected flagship. Browser Simulation also
supports a promotion demand surge and a warehouse stock discrepancy, using the
same four roles and distinct policy paths. Six markets: Singapore, Malaysia,
Indonesia, Thailand, Vietnam and Philippines. Four roles: Chief Operating Agent
(bounded planning, delegation,
consolidation), Supply Chain (inventory and demand), Procurement (approved
suppliers, contracts, quotes, proposed orders) and Finance (deterministic financial
evidence and contextual recommendations). A supervisor cannot approve its own
restricted action. No agent can change permissions, policy or approval limits.

The flagship event is a Vietnam supplier disruption lasting 14 days. Singapore
and Malaysia have roughly 3 days' cover. Seed alternative quotations of USD
42,000/2 days (Malaysia), 38,000/5 days (Thailand), 35,000/8 days (Indonesia).
Compare total procurement plus expected lost revenue, not price alone. Values
must come from database records in connected mode, or visibly labeled fixed
scenario stubs in simulation. Goods receipt, not order creation, adds stock.

## Stack and boundaries

- Python 3.13, FastAPI, Pydantic, SQLAlchemy 2, Alembic, pytest, Ruff, mypy.
- React, TypeScript, Vite, Tailwind, shadcn-compatible Radix primitives, Lucide,
  Recharts, React Flow, TanStack Query, React Router, Motion, Vitest, Playwright.
- Microsoft Foundry, Agent Service and Microsoft Agent Framework. Native typed
  function tools first; authenticated MCP over the same services later.
- SQLite for local tests, Azure SQL with Entra-only authentication for cloud.
- Azure Service Bus Standard; topics `business-events`, `workflow-events`,
  `enterprise-actions`. SQL transactional outbox and durable consumer deduplication.
- Container Apps frontend/API/worker, ACR, four independently publishable
  Foundry workloads sharing Agent Framework code, managed identities and
  Application Insights. Use native Harness capabilities with an explicit
  allowlist and no shell, arbitrary network or standing write approval.
- Azure Durable Task Scheduler owns orchestration checkpoints; SQL owns
  approval, audit and transaction state. Agent sessions own working context only.
- Azure SQL remains authoritative when Fabric Mirroring, OneLake, Fabric IQ
  or analytical adapters are enabled. Foundry IQ grounds authorized knowledge
  retrieval; Agent 365 and Entra Agent ID govern eligible published workloads.
- Enable APIM, AI Search, storage, Key Vault and private networking only when
  required for the selected, separately approved profile.
- Modular Bicep, azd where supported, Docker, GitHub Actions OIDC. GitHub is the
  source of truth and deployment control plane.

## Architecture

Presentation -> typed FastAPI -> shared domain services -> SQL repositories.
Scenario event -> durable workflow coordinator -> Foundry roles/tools -> proposed
action -> deterministic policy -> human approval -> transaction gateway ->
purchase order + atomic budget reservation + outbox -> goods received -> recovery.
SQL, not conversation history, owns workflow state and approval checkpoints.
The hosted application reuses agent code; never duplicate agent implementations.

Workflow states: DETECTED, ASSESSING, PLANNING, POLICY_VALIDATION,
AWAITING_APPROVAL, APPROVED, EXECUTING, MONITORING, RESOLVED, REJECTED, FAILED,
CANCELLED. Persist task results, evidence, correlation IDs, limits and errors.
Resume after approval/restart without repeating finished tasks or purchases.
Bound iterations, tokens, steps, timeouts, retries and cancellation.

Event envelopes carry ID, type, schema version, correlation/incident IDs, source,
timestamp and typed payload. At-least-once delivery requires unique consumer
receipts, transactional outbox, bounded retries, observable dead letters and
execution-time concurrency control. Local adapters must be labeled local.

## Architecture Gallery and EBC presentation

The [Architecture Gallery](docs/architecture-gallery.md) opens with the
AURORA 2.0 Platform Overview, followed by the ten existing reference diagrams.
The overview is also the first EBC slide. Light is the website default;
dark remains selectable in the same workspace and presentation.

The AURORA 2.0 Platform Overview uses the approved dark and light SVG assets
supplied in `AURORA-architecture-svg/diagrams/`. These assets are the
authoritative visual source of truth. React provides navigation, presentation
and interaction, but must never regenerate or rearrange the approved diagram.
The industry picker, app navigation and completed outcomes all lead to the
gallery. EBC presentation retains the current industry, mode, autonomy level
and originating incident. The viewer is read-only and makes no service calls
in guest or Simulation mode; Connected mode can read an existing outcome.

The reference separates Foundry models from the Agent Framework harness and
places Agent 365 fleet governance alongside, not in, runtime request paths.
Fabric OneLake is an analytical foundation: use supported source-specific
Mirroring, shortcuts, pipelines and streams, never direct writes from agents
into analytical copies. Only deterministic policy and the transaction gateway
can authorize consequential writes. Identity, network, data, AI runtime
protection, audit and DevSecOps controls are distinct layers.

**Current Implementation** is separate from the reference, with actual browser
simulation, local backend behavior and explicit deployment limitations. Product
maturity, AURORA implementation and any future verified Azure deployment are
independent facts. Architecture walkthroughs do not activate services or
execute business transactions. Industry labels and actual outcome evidence
appear alongside the reference SVGs without changing their authored text.

## Data requirements

Reproducible seed, fixed random seed and reference date, 180 historical days:
6 countries, 30 stores, 6 warehouses, 50 suppliers, 500 products, 5,000 customers,
50,000 sales, 2,000 purchase orders, 50 supplier contracts and 10 policies.
USD reporting; realistic categories, seasonality, margins, lead times,
reliability, capacity, budgets and status.

Entities: countries, stores, warehouses, products, suppliers, supplier_products,
supplier_contracts, supplier_performance, inventory, customers, sales_transactions,
sales_forecasts, purchase_orders, purchase_order_items, supplier_quotes,
procurement_budgets, business_policies, business_events, incidents, workflow_runs,
agent_executions, agent_messages, tool_executions, proposed_actions,
approval_requests, executed_actions, audit_logs, business_impact, outbox_events.
Use foreign keys, checks, indexes and immutable transaction identifiers.
Cloud concurrency must be tested on Azure SQL, not inferred from SQLite tests.

## Governance and identity

USD <=5,000: autonomous within policy/budget. >5,000: Manager Approver.
>25,000: Executive Approver. Approved, unrestricted suppliers only; valid
contract, enough capacity/budget, positive quantity and no negative inventory.
Policy returns ALLOWED / APPROVAL_REQUIRED / DENIED with identifiers, reasons
and required role. Denials override model recommendations.

Approval binds a digest of exact supplier, quote, product, quantity, price,
incident and proposal version; expires and is single use. Revalidate at execution.
Use conditional writes and unique keys for replay/concurrency safety. Audit
identity, timestamp, decision and exact parameters. Monetary calculations use
integer cents and Decimal, never binary floating point.

Human roles: Viewer, Operator, Manager Approver, Executive Approver,
Administrator. Authenticate server-side; never trust a client-supplied role.
Separate GitHub, API, worker, hosted-agent and user identities. SQL resource RBAC
does not create SQL database users. Use Entra database administration and users.
No secrets in Git or frontend. Treat contracts, tool results and model outputs
as untrusted. Never expose private chain-of-thought. See [security](docs/security.md).

## Product and APIs

[design.md](design.md) is authoritative for tokens, layouts and accessibility.
Implement live-data overview, workforce, incident three-region command centre,
approval review with confirmation, paginated enterprise explorer, observability,
scenario control and presentation mode. Do not present roadmap pages as working.
Every page needs loading/empty/error/retry states. SSE or WebSocket later;
bounded polling is an acceptable initial real-time fallback.

APIs: enterprise products/stores/warehouses/inventory/suppliers/quotes/sales/
orders/budgets; analysis of inventory, demand, risk and supplier economics;
operations incident/workflow/agent/health; governance proposal/policy/approval/
audit; demo activation/receipt/reset/failure injection. REST and MCP must share
authorization and business logic. Never provide arbitrary SQL/shell/network tools.
Generate OpenAPI and typed frontend clients. Every KPI has a documented formula.

## Repository and collaboration

`backend/src/aurora/`: API, data, services, agents, governance, orchestration.
`frontend/`: app, reusable UI, pages, API types and browser tests.
`simulation/`: reproducible data CLI. `migrations/`: versioned SQL schema.
`hosted-agent/`: hosting adapter only. `infra/`: approved Bicep modules.
`evaluations/`: versioned datasets/evaluators. `scripts/`: operational checks.
`docs/decisions/`: numbered ADRs. `.github/workflows/`: CI/preflight/deploy/smoke/
teardown. Create directories with functionality rather than empty placeholders.

Keep `main` reviewable; use `feature/*`, `feat/*` or `fix/*`, coherent conventional commits and
PRs for substantial changes. Never force-push or bypass protection. A new private
remote requires owner approval. Do not assume a VS Code session authenticates
GitHub runners.

## CI/CD and environment

Target `aurora-dev`, adopted `rg-aurora-dev` in `swedencentral`, project `aurora`,
deployment `aurora-reasoning`. Model/version/capacity/owner are configurable.
The user approved the Sweden target on 2026-12-02. Preserve existing Foundry
and monitoring resources; adoption does not verify model hosting or inference.
Verify model quota, data residency and regional price before workload approval;
another geography needs explicit approval.

CI is offline: Ruff/format/mypy/pytest, TypeScript/ESLint/Vitest/build,
Playwright, container builds, dependency checks and Bicep when templates exist.
Preflight is read-only: OIDC, inventory, regional capability/quota, what-if, cost.
Deploy only from GitHub Actions after approved inventory and protected `dev`
environment. Use exact commit images and serialized migrations/deployments;
seed only an empty database. Never reset data on routine deployments.
Smoke tests must prove actual inference, MI, SQL, Service Bus, idempotency,
telemetry and browser availability in an isolated scenario.
Teardown is manual, separately approved and limited to owned resources.

OIDC variables: AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID,
AZURE_ENV_NAME, AZURE_LOCATION, AZURE_RESOURCE_GROUP. Use environment-specific
federation, job-scoped id-token write, no permanent client secrets. Separately
authorize privileged bootstrap; no ongoing subscription Owner grant.
See [deployment](docs/deployment.md) for executable commands and current gates.

## Milestones and acceptance

Preserve the 1.x baseline and progress through the
[2.0 implementation phases](docs/aurora-2.0-modernization.md#implementation-backlog),
with separate Static Demo, Connected Core and Enterprise Ecosystem
[deployment profiles](docs/deployment-profiles.md). Update progress after tasks,
run relevant checks, commit coherent validated work and observe remote CI when
an authorized remote exists. Do not mark planned or partially built work complete.

Mandatory acceptance: real four-role Foundry inference/tool evidence, durable
event activation, correct financial choice, policy pause and authenticated
approval, exactly one PO/reservation, receipt/inventory/recovery, actual UI data.
Test unauthorized approvals, replay, mutations, restricted supplier, duplicate
events, prompt injection, model/tool/DB failures, restart and limits.
Capture every major page at 1440x900, 1920x1080, 1280x800 and mobile. Cloud tests
must pass from GitHub Actions before claiming a deployed application.

The acceptance above applies to the connected autonomous/cloud target. It is
not a prerequisite for the independently runnable Simulation demo. Simulation
acceptance is a production frontend build completing the entire scenario with
all backend/external requests blocked, source labels, approval pause, persistence,
failure injection, isolated reset and explicit connected-outage failover.

## Cost, observability and roadmap

Low-volume consumption compute, scale-to-zero where suitable, Service Bus-aware
worker scaling, bounded inference, caching and configurable telemetry retention.
Warm up before demos. Estimate idle / 10 / 100 / 1,000 demos/month using verified
regional prices. USD 150 monthly budget alert is NOT a hard cap; application
usage limits are also required. SQL, messaging, registry, logs and hosted compute
can incur idle cost. Material cost/security/region changes require approval.

Correlate events, API, model/tool runs, approval and SQL execution. Capture model
deployment, token/latency/cost, tool outcome, policy and workflow status with
redaction. Evaluate groundedness, completion, tool selection, supplier choice,
policy, injection resistance and transaction correctness. Never invent eval
scores or traces. Future: additional connected scenarios, authenticated MCP,
richer evaluations.

## References and resuming

Verified official references and version caveats: [references](docs/references.md).
Start a new session by reading this file, [design](design.md),
[progress](docs/progress.md), [architecture](docs/architecture.md),
[deployment](docs/deployment.md) and relevant ADRs. Inspect actual code and run the
documented checks. Progress is authoritative for changing implementation status;
this file is authoritative for durable requirements. Keep both truthful.
