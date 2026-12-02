# AURORA deployment plan

Status: Approved scope - Connected Core implementation and validation pending; cloud release blocked by GitHub reviewer protections.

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

## Latest deployment attempt (2026-12-02)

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
The [historical Singapore estimate](../docs/cost-estimate.md) is not a Sweden
quote. Verify the complete Sweden workload estimate against the approved
USD 500 ceiling before provisioning. Public ingress is approved for the demo;
an authenticated API and genuinely protected environment remain mandatory.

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
4. Read-only Azure preflight in the approved environment; no ARM validation
   or what-if has been run for the adopted target.
5. Approved GitHub Actions provisioning, deployment and real smoke tests.

No Azure workload deployment has been executed.
