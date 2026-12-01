# Architecture

## Target

React on Container Apps calls an authenticated FastAPI service. A separate
event worker consumes Service Bus and uses Durable Task Scheduler for durable
orchestration. Four independently publishable Foundry workloads share Agent
Framework and typed tool code. Business checkpoints and human approvals
persist in SQL independently of model sessions.
Typed tools use the same domain services as REST. Deterministic policy and a
transaction gateway protect budget and inventory independently of the models.

```mermaid
flowchart LR
  User[Authenticated user] --> UI[React command centre]
  UI --> API[FastAPI and authorization]
  API --> SQL[(Azure SQL)]
  SQL --> Outbox[Transactional outbox]
  Outbox --> Bus[Service Bus topics]
  Bus --> Worker[Durable Task worker]
  Worker --> Agents[Four independently published Foundry workloads]
  Agents --> Tools[Typed business tools]
  Tools --> SQL
  Worker --> Policy[Deterministic policy]
  Policy --> Approval[Bound human approval]
  Approval --> Gateway[Transaction gateway]
  Gateway --> SQL
  SQL -. approved replication .-> Fabric[Fabric and OneLake]
  Agents -. authorized analytical reads .-> Fabric
```

See the [2.0 plane boundaries, evidence gates and backlog](aurora-2.0-modernization.md)
and [ADR-010](decisions/ADR-010-connected-platform-boundaries.md).

## Local implementation boundary

Read [progress](progress.md) before assuming any target component is deployed.
Local SQLite, explicit API-driven operational controls and polling are valid
development adapters, not evidence that Service Bus/Foundry/cloud identity work.
Unavailable model configuration in connected mode must produce a visible error,
never a fake run.

## Independent browser simulation

At launch the user chooses an industry for Simulation or connects to the Retail
backend separately. Each launch binds a typed API client to its source. That
client keeps the same industry for the lifetime of a request, even if the user
switches elsewhere. Simulation bypasses fetch. Switching clears cached queries
and remounts the workspace. `/demo/<industry>/...` bookmarks preselect the right
workspace; Retail retains its original routes and browser storage key.

The [shared scenario catalog](scenario-catalog.md) fixes identity, labels and
time units independently of execution mode. The
[industry registry](../frontend/src/services/simulation-industries.ts)
builds typed profiles with a high-impact disruption, a surge or service target,
and a bounded low-value response. A profile owns the sites, assets, observed
usage, candidate quotes or runbooks, time unit, and specialist names and tools.
Retail's original fixtures and sales baseline remain intact. Other profiles
model delay cost per uncovered unit and use an operational baseline. The shared
transport retains the existing numeric fields; all durations and volumes for
an hourly fixture use hours throughout the calculation and presentation.

One [simulation engine](../frontend/src/services/simulation.ts) runs all four
agent roles and autonomy levels. Stable role IDs keep workflow behavior,
observability and timeline colors consistent while profiles define the display
names. The same approval binding, spending caps, budget reservation and
idempotent fulfillment apply across profiles. Recovery is recorded separately
from an order or simulated mitigation. Storage and Reset Demo are scoped to
one industry. Increment a profile's revision for incompatible fixture changes
so saved evidence never appears under a different scenario definition. This
is an offline demonstration, not a production security or concurrency boundary.

To add another industry, add an entry to the registry with realistic typed
fixtures and an entry icon in the [picker](../frontend/src/components/ModePicker.tsx).
Use stable scenario slots and keep decisions in the shared engine. Extend
the entry-page browser test with the new profile's scenario names. The
scenario/level service tests automatically include new registered industries.

Connected requests always use the configured API. Network/timeouts, server
errors, a missing health endpoint and non-JSON responses surface an error and
offer an explicit switch. Switching clears cached queries and never replays a
purchase or imports connected records. The frontend is a static build and can
run without any backend on an ordinary SPA host or its standalone container.
See [ADR-009](decisions/ADR-009-dual-mode-demo.md).

Money uses integer USD cents; rates use Decimal. Conditional budget updates,
unique proposal/order references and transactional outbox writes enforce local
transaction boundaries. Azure SQL isolation, locking and managed identity still
require cloud-specific tests.

## Workflow

Event -> DETECTED -> ASSESSING -> PLANNING -> POLICY_VALIDATION ->
AWAITING_APPROVAL -> APPROVED -> EXECUTING -> MONITORING -> RESOLVED.
Terminal alternatives: REJECTED, FAILED, CANCELLED. Audit transitions and
source event IDs. Human-created proposals must be visibly distinguished from
AI-created recommendations. Receipt is idempotent and only then adds inventory.

See [ADRs](decisions/ADR-001-technology-stack.md) and [agent design](agent-design.md).
