# AURORA deployment plan

Status: Draft - cloud scope not approved.

## Boundaries

- Implement and validate the local application first.
- GitHub Actions is the only normal provisioning and deployment control plane.
- No remote repository creation, privileged identity changes, shared-resource changes,
  or billable provisioning without the required explicit approval.
- Preferred target: `aurora-dev`, `rg-aurora-dev`, `southeastasia`.
- Foundry hosted-agent region, model quota, regional pricing, subscription and OIDC
  identity remain discovery items, not assumed capabilities.

## Planned components

The user approved independent Simulation / Connected Data operation. Browser
simulation and a portable frontend build are implemented and tested locally.
A standalone frontend container is prepared; local Docker runtime validation
is blocked by the missing daemon. No Azure provisioning is authorized by this.

The [Static Demo profile](../docs/deployment-profiles.md) has Bicep and
workflow definitions for a Consumption frontend, Basic registry and pull
identity. It requires no API, SQL, Foundry, Service Bus or worker.
The [public-rate estimate](../docs/cost-estimate.md) is not an approval or a
test of subscription availability. Ingress and environment approvals remain.

The separate connected autonomous target remains:
React/TypeScript command centre, Entra-authenticated FastAPI service, a
Durable Task worker with SQL-owned business state, four independently
published Foundry workloads sharing Agent Framework code, Azure SQL,
Service Bus Standard, Container Apps, ACR and telemetry.

## Release gates

1. Local deterministic business and governance tests, frontend build and browser tests.
2. Explicit private repository creation approval; push and observe GitHub CI.
3. Separate approval of subscription, resource inventory, region, ingress
   and costs; OIDC bootstrap authorization and protected `dev` environment.
4. Read-only Azure preflight in the approved environment; no ARM validation
   was run locally against an unapproved or missing group.
5. Approved GitHub Actions provisioning, deployment and real smoke tests.

No Azure deployment has been executed.
