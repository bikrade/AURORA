# Implementation progress

## Current milestone

Local enterprise, command centre and independent dual-mode demo implemented.
Cloud autonomous operation and Azure deployment remain separate, incomplete
milestones. No hosted agent or deployed URL is claimed.

## Implemented

- Durable requirements/design, onboarding, instructions and nine ADRs.
- 29-table SQLAlchemy schema and initial Alembic migration.
- Reproducible enterprise: six countries, 30 stores, six warehouses, 50 suppliers,
  500 products, 5,000 customers, 50,000 sales, 2,000 purchase orders, 50 contracts
  and ten policies, with 180 days of synthetic history.
- FastAPI overview/explorer/incident/proposal/approval/purchase/receipt APIs,
  deterministic supplier economics, policy and transaction revalidation,
  concurrency/idempotency controls, audit and persisted outbox records.
- React command centre, workforce, incident details, approvals, enterprise
  explorer, simulator, observability and architecture; themes/presentation mode.
- Mandatory Simulation / Connected Data startup choice and persistent provenance.
  Connected failures offer explicit failover; no replay or silent data mixing.
- Browser-only simulation: four scripted roles/tools, financial stubs, approval
  pause, purchase/budget reservation, receipt/recovery, persistence, confirmed
  isolated reset and controlled tool failure. No model calls are claimed.
- Three runnable browser cases with separate forecasts, quotes and recovery
  measurements. Every case can run in L1 Observe, L2 Recommend, L3 Act with
  approval or L4 Act autonomously within limits. Approval and execution enforce
  the selected level as well as policy; old runs retain their original workflow.
  Connected mode retains the single supplier-disruption rehearsal.
- Executive Overview and Scenario Simulator share the autonomy selector. Recent
  runs show their stored levels. Dashboard definitions, approval links and
  projected impact remain separate from the historical business baseline.
- Simulation incidents show colour-coded agent handoffs and one key takeaway
  per agent step with expandable evidence. Outcome cards explain observed stock
  risk, the recommendation and its cost advantage, approval status, automatic
  purchase, spending stops and changes to stock cover after receipt. The
  simulator and simulation incidents link back to Executive Overview.
- Confirmed Reset Demo returns active Simulation to Executive Overview, restores
  original stock and budget, clears browser-only history and fault injection,
  and selects L3 for a fresh run. It does not change connected data.
- Node-only quickstart, VS Code launch/tasks, standalone frontend Dockerfile and
  nginx SPA hosting configuration.
- Pinned-action CI with static build artifact/container checks and manual OIDC
  read-only Azure inventory workflow. Workflows are prepared, not remotely run.

## Executed validation

Local validation on 2026-12-01:

- Backend: Ruff check and format check, strict mypy, **22 pytest tests passed**.
- Frontend: ESLint, TypeScript/Vite production build, **15 Vitest tests passed**.
  The unit suite covers all 12 scenario/level combinations, budget exhaustion,
  older saved workflows and inventory/budget restoration.
- Production browser-only suite: **11 Playwright tests passed**, covering all
  four autonomy behaviors with API/external requests blocked, both L3 approval
  roles, L4 spending limits, outcome figures, keyboard disclosure of evidence,
  reduced motion, home navigation, persisted run data, explicit 503/404 failover,
  and confirmed reset after an injected failure.
- Connected browser suite: **7 Playwright tests passed** with an isolated seeded
  backend, purchase/receipt flow, explorer, themes, presentation and errors.
- Both suites capture eight main pages at 1440x900, 1920x1080, 1280x800 and
  390x844 and assert no horizontal viewport overflow. Additional screenshots
  capture simulation startup, an active handoff, the mobile observation
  outcome, the light-theme recommendation at 1280px, pending approval,
  an autonomous order and recovery. The recommendation test verifies the
  outcome is right of the timeline at 1280px.
- `actionlint` passed both GitHub workflow definitions.
- Runtime frontend audit: **0 vulnerabilities**. Full dev audit has an unresolved
  Windows-only cross-spawn advisory propagated through eight package entries;
  patched-version registry requests returned 404. See [security](security.md).

Browser screenshots were inspected for desktop/mobile hierarchy and source
distinctions. The new tinted text surfaces were checked for at least 4.5:1
contrast in both themes. This does not claim full WCAG/keyboard acceptance or approved
visual regression baselines. Build warnings remain for the large bundled
chart/network dependency chunk and a dependency's `use no memo` directive.

## Remaining work and explicit gates

- Local Docker daemon is unavailable: container build/runtime verification has
  not run here. CI contains real checks but cannot be claimed until remote runs.
- User approval of private repository/account is required before creation/push;
  no GitHub remote or observed CI run exists.
- Simulation-only Azure hosting still requires approved inventory, ingress,
  region and verified price. No provisioning/deployment has occurred.
- Connected cloud deployment requires Entra authentication/authorization, managed
  identity, SQL users/drivers/concurrency tests and cloud-specific security checks.
  Current API identity is loopback-only development Administrator.
- Genuine four-role Agent Framework/Foundry inference and hosting are not
  implemented; endpoint/model settings do not enable a working agent runtime.
- Durable event worker, Service Bus delivery/outbox dispatch, cloud telemetry and
  evaluations are not implemented. Local outbox persistence is not dispatch.
- Actual customer data requires a schema-compatible populated database; no
  generic enterprise data-ingestion connector is implemented.
- `azd` is missing and Docker is unavailable locally. No Foundry project/model,
  hosted runtime, model quota, region, price or OIDC bootstrap is verified.

## Resume

Use [README](../README.md) for the independent demo and
[operations](deployment.md) for exact commands. Preserve the approved mode/source
separation in [ADR-009](decisions/ADR-009-dual-mode-demo.md).
Do not infer cloud completion or real inference from passing simulation tests.
