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

For a simulation-only Azure deployment, the proposed minimum is frontend
Container Apps hosting plus an approved image delivery path and ingress access
controls. It requires no API, SQL, Foundry, Service Bus or worker. Exact service
inventory/SKUs, existing-resource suitability, region and price remain unapproved.

The separate connected autonomous target remains:
React/TypeScript command centre, FastAPI service, durable SQL-backed worker,
four distinct Microsoft Agent Framework roles in one Foundry hosted application,
Azure SQL, Service Bus Standard, Container Apps, ACR and telemetry.

## Release gates

1. Local deterministic business and governance tests, frontend build and browser tests.
2. Explicit private repository creation approval; push and observe GitHub CI.
3. Read-only Azure preflight and verified regional cost estimate.
4. Separate approval of subscription, resource inventory, region and cost.
5. OIDC bootstrap authorization and protected `dev` environment.
6. GitHub Actions provisioning, deployment and real cloud smoke tests.

No Azure deployment has been executed.
