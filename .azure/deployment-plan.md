# AURORA deployment plan

Status: Static Demo public release verified. Connected Core implementation and validation pending.

## Boundaries

- Implement and validate the local application first.
- GitHub Actions is the only normal provisioning and deployment control plane.
- No remote repository creation, privileged identity changes, shared-resource changes,
  or billable provisioning without the required explicit approval.
- Approved target: `aurora-dev`, existing `rg-aurora-dev`, `swedencentral`.
- On 2026-12-02 the user approved full Connected Core implementation, a
  USD 500 monthly estimated-cost ceiling, public HTTPS with Azure's hostname,
  and narrowly scoped OIDC identities and role grants. The group is dedicated
  to AURORA; use the repository owner alias `bikrade` for accountability.
- The user authorized direct, non-force source publication to `main` and is
  the human reviewer. This does not disable protected-environment requirements
  or authorize the assistant to approve deployment jobs as that human.
- Foundry hosting support, model quota, regional pricing and OIDC identity remain
  discovery items, not assumed capabilities.

## Initial cloud readiness check (2026-12-02)

- The user explicitly selected the subscription and requested creation of
  missing AURORA prerequisites. Live ARM confirms Enabled; local CLI
  subscription-state metadata is stale.
- The user subsequently approved adopting the existing Sweden target.
  `Project=AURORA` and `ManagedBy=GitHubActions` were merged into the resource
  group's tags and verified. Existing Foundry and monitoring resource
  configurations were not changed or recreated.
- GitHub rejected required reviewers with HTTP 422. The partially created
  `dev` environment is disabled with an empty deployment branch/tag allowlist;
  no identity federation or Azure role grants were configured. Its five
  non-secret target variables now identify the approved subscription, tenant,
  environment, group and `swedencentral` region; no deployment approval or
  client identity was added.
- Feature CI passed and the user-authorized source was subsequently published
  directly to `main`. All named branches were consolidated while preserving
  the newer application tree; GitHub listed no open PRs. No ARM validate,
  what-if or workload deployment was performed.
  See the [recorded gate check](../docs/progress.md#cloud-deployment-gate-check-2026-12-02).

## Planned components

The user approved independent Simulation / Connected Data operation. Browser
simulation and a portable frontend build are implemented and tested locally.
A standalone frontend container is prepared; local Docker runtime validation
is blocked by the missing daemon. A portable build alone does not authorize
Azure workload provisioning.

The [Static Demo profile](../docs/deployment-profiles.md) has Bicep and
workflow definitions for a Consumption frontend, Basic registry and pull
identity. It requires no API, SQL, Foundry, Service Bus or worker.
The [Sweden Static Demo estimate](../docs/cost-estimate.md#sweden-central-static-demo)
is USD 5.00 idle and USD 14.04 at 1,000 monthly demos, before free grants,
egress, storage overages and tax. Do not use it as a Connected Core estimate
or provisioning approval. Public ingress is approved for the synthetic demo;
an authenticated API is mandatory for Connected. The environment must be
reviewer-protected for both profiles.

The separate connected autonomous target remains:
React/TypeScript command centre, Entra-authenticated FastAPI service, a
Durable Task worker with SQL-owned business state, four independently
published Foundry workloads sharing Agent Framework code, Azure SQL,
Service Bus Standard, Container Apps, ACR and telemetry.

## Release gates

The safety foundation now has offline tests for Entra verification, SQL
managed-identity authentication, connected autonomy and the bounded Foundry
role runner. The migration and local connected browser regression also pass.
The Linux backend image includes the native SQL driver and defaults to
fail-closed cloud configuration.

This is not a validated full Connected Core implementation. Browser sign-in,
durable orchestration/outbox delivery, independently hosted roles, telemetry,
Connected infrastructure and real Azure SQL/security smoke checks remain
incomplete. Do not mark the plan `Validated` or deploy the development adapter.

1. Local deterministic business and governance tests, frontend build and browser tests.
2. Explicit private repository creation approval; push and observe GitHub CI.
3. Separate approval of subscription, resource inventory, region, ingress
   and costs; OIDC bootstrap authorization and protected `dev` environment.
4. Read-only Azure preflight in the approved environment. Local ARM validation
   is separate from GitHub Actions OIDC validation.
5. Approved GitHub Actions provisioning, deployment and real smoke tests.

## Validation proof (2026-12-02)

- Bicep compilation and the non-workflow write rejection passed. Initial
  ARM validation rejected `destination: 'none'`; the template now omits
  that property rather than configuring a paid log destination.
- The local read-only preflight and full ARM What-If passed with live
  subscription state `Enabled`; the cached CLI state is `Warned`. The
  preview would add one Basic ACR, one Consumption environment and one
  pull identity. All five existing resources were ignored. The separate
  public app has not been validated against a provisioned foundation.
- Node 24 production build, ESLint, 35 Vitest tests and 33 local offline
  Playwright tests passed. The hosted-only real API refusal case requires
  the standalone image. Ruff, strict mypy and 98 pytest tests passed;
  the 8 local Connected browser tests passed in the readiness rehearsal.
- An isolated SQLite schema upgraded, checked, downgraded and re-upgraded.
  Running the seed CLI twice preserved cardinality on the disposable
  synthetic database. The CLI now rejects Azure and enterprise targets.
- The owner changed the repository to public and enabled required review.
  Verified `bikrade` as reviewer, `main` as the only deployment branch and
  no admin bypass. `id-aurora-static-gha` has exact immutable federation for
  `dev` and a custom deployment role scoped only to the adopted group.
  The non-secret client ID and `static-demo` profile are configured in `dev`.
- The [protected preflight](https://github.com/bikrade/AURORA/actions/runs/46824192920)
  for `1ff066d` passed after human review. The runner signed in using OIDC
  and previewed three foundation creates with no changes or deletions.
  The approved [foundation run](https://github.com/bikrade/AURORA/actions/runs/46825691797)
  reached the 30-minute runner timeout. The Container Apps environment,
  registry and pull identity were created. ARM had no outputs because the
  deployer could not read the registry's asynchronous operation status.
- Added the registry operation-status read action to the existing group
  role. The workflow now logs ARM state and resource operations, detects
  `Forbidden`, and avoids overlapping an active deployment. Mocked new
  submission, resume and permission failure tests, Bicep compilation and
  workflow syntax validation passed.
- Cancelled only the stale ARM orchestration after verifying all three
  resources were created. Resource identities were unchanged and What-If
  reported no creates or deletes. The
  [protected retry](https://github.com/bikrade/AURORA/actions/runs/46839997876)
  for CI-verified `0584b2b` passed after human review. ARM published all six
  foundation outputs with the expected resource IDs.
- Verified registry-only `AcrPush` for `id-aurora-static-gha` and `AcrPull`
  for `id-aurora-static-pull`. The deployer can attach only the dedicated pull
  identity through Managed Identity Operator at that identity's scope.

## Verified Static Demo release (2026-12-02)

- [Public HTTPS endpoint](https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io)
  serves the ready `ca-aurora-static--zm5tzxx` revision in `swedencentral`.
- [Protected release and manifest](https://github.com/bikrade/AURORA/actions/runs/46840799840)
  record commit `0584b2bc2ffe2b9e5234c6c80d8307b63cd45708` and digest
  `sha256:da4688af239466d4366820ac65eeb9eaade557dd9256a206732ad54bae94f0a3`.
  The ACR tag, manifest and live ready revision matched.
- All 34 Playwright tests passed against the public origin at 08:30 UTC.
  Independent HTTPS requests confirmed `/healthz`, SPA deep links and the
  actual `/api/readiness` 503. No Azure database was seeded and no model
  inference, hosted agent or Connected API was deployed.
- The `dev` environment continues to allow only `main`, require human review
  and disallow admin bypass.
