# Architecture

## Target

React on Container Apps calls an authenticated FastAPI service. A separate
event worker consumes Service Bus and coordinates durable SQL workflow state.
One Foundry hosted application contains four distinct Agent Framework roles;
application-owned checkpoints survive model process restarts and human pauses.
Typed tools use the same domain services as REST. Deterministic policy and a
transaction gateway protect budget and inventory independently of the models.

```mermaid
flowchart LR
  User[Authenticated user] --> UI[React command centre]
  UI --> API[FastAPI and authorization]
  API --> SQL[(Azure SQL)]
  SQL --> Outbox[Transactional outbox]
  Outbox --> Bus[Service Bus topics]
  Bus --> Worker[Durable coordinator]
  Worker --> Agents[Foundry: supervisor + specialists]
  Agents --> Tools[Typed business tools]
  Tools --> SQL
  Worker --> Policy[Deterministic policy]
  Policy --> Approval[Bound human approval]
  Approval --> Gateway[Transaction gateway]
  Gateway --> SQL
```

## Local implementation boundary

Read [progress](progress.md) before assuming any target component is deployed.
Local SQLite, explicit API-driven operational controls and polling are valid
development adapters, not evidence that Service Bus/Foundry/cloud identity work.
Unavailable model configuration in connected mode must produce a visible error,
never a fake run.

## Independent browser simulation

At launch the user chooses the source. A typed transport dispatches Simulation
requests to a browser adapter, bypassing fetch entirely. Local storage contains
only isolated synthetic demo state. Four scripted role steps lead to a proposal,
approval pause, simulated purchase and idempotent receipt/recovery. Reset removes
only that simulation key. This is not a security or concurrency boundary.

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
