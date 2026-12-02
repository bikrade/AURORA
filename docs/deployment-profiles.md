# AURORA deployment profiles

These are separate approval scopes. A built frontend, Bicep compilation or a
workflow file does not establish a deployed profile. See [cost](cost-estimate.md)
and [operations](deployment.md) before approving any resources.

| Profile | Scope | Current status |
|---|---|---|
| Static Demo | Existing nginx image; one Consumption Container Apps environment and app, Basic ACR, dedicated image-pull identity. No API, tenant data, Log Analytics, model, SQL or queue. | [Public HTTPS release verified](https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io) in Sweden Central. All 34 hosted browser tests passed. |
| Connected Core | Static frontend plus authenticated API, isolated synthetic Azure SQL data, Service Bus, durable worker and task hubs, four independently published Foundry workloads, model, managed identities, Monitor and budget alerts. | Safety foundation tested offline; durable delivery, hosted endpoints, browser sign-in, cloud templates and live acceptance incomplete. Not deployable yet. |
| Enterprise Ecosystem | Connected Core plus explicitly selected services: Fabric capacity/workspace, mirrored tables and approved ingestion, IQ, APIM/Toolboxes, knowledge search, Agent 365, security and private connectivity. | Target only. Each feature needs separate scope/cost/security evidence. |

## Adopted regional target: Static Demo scope remains gated

Use `aurora-dev`, existing resource group `rg-aurora-dev`, and
`swedencentral`, adopted by the user on 2026-12-02. Live ARM reports the
selected subscription as Enabled, despite stale local CLI `Warned` metadata.
Merged and verified `Project=AURORA` and `ManagedBy=GitHubActions` on the group
only. Preserve its existing Foundry and monitoring resource configurations and
tags; they are not provisioned or managed by the Static Demo templates.

The protected GitHub `dev` environment holds the non-secret target
coordinates documented in [operations](deployment.md#current-boundary).
This does not approve a workflow run. See the [verified Sweden Static Demo
meters](cost-estimate.md#sweden-central-static-demo).

The user subsequently selected full Connected Core implementation, confirmed
the group is dedicated to AURORA, and approved scoped identity bootstrap and
public HTTPS under a USD 500 monthly estimated-cost ceiling. Use `bikrade`
as owner/reviewer and Azure's hostname. That approval does not establish
implementation, supported reviewer protections, regional price or cloud
acceptance. Optional Enterprise Ecosystem services remain out of scope.

The owner made the repository public after GitHub rejected required reviewers
for the private repository. `dev` now requires human review by `bikrade`,
allows only `main` and disallows admin bypass. If visibility or policy changes,
verify those protections again before retaining Azure trust.

Approve or reject public HTTPS for synthetic demo assets before releasing the
app. The default container refuses all `/api` requests. If public ingress is
not approved, choose and review a different ingress design before proceeding.
Require an enforced reviewer and branch restriction on `dev` before federating.
Approval variables are audit guards, not substitutes for reviewer protection.

An authorized administrator bootstraps a deployment identity for the adopted
group, not a subscription-wide Owner grant. Do not recreate the group.
Use the immutable GitHub `sub_claim_prefix` followed by `:environment:dev`
as the exact Entra federation subject. Give the deployment identity
only the resource-group permissions required for ARM validation, what-if
and deployment, including the registry's `operationStatuses/read` for
asynchronous creation. After provisioning the dedicated registry, separately grant
it `AcrPush` on that registry and the dedicated runtime identity `AcrPull`.
Scope Managed Identity Operator for the release identity to the pull identity.
Keep RBAC assignment writes out of routine workflows. Do not set up the
federation or dispatch deployment from an unprotected environment.

## Future scope gates

- **Connected Core:** approve model/version, hosting region/data residency,
  quota and bounded inference budget, SQL SKU and Entra database users,
  Service Bus and Durable Task SKU, app roles, worker identity and telemetry
  retention. Validate network paths for SQL migrations, agent invocation and
  smoke tests. Azure RBAC does not create database permissions.
- **Enterprise Ecosystem:** Fabric workspaces, connections and items use
  supported Fabric APIs or documented admin setup; Bicep is for Azure
  resources such as capacity, not tenant configuration. Confirm active
  capacity and scoped item/source access. Mirror only allowlisted synthetic
  tables. Separately approve Agent 365 licensing, registry publishing, Entra
  Agent ID, observability permissions and any Defender/Purview/Sentinel
  feature. Never authorize a workflow to alter shared tenant policy or buy
  a capacity as an incidental dependency.
- **Lifecycle:** preserve operational data when upgrading. Use verified
  immutable image digests, migration ordering and explicit rollback. Deletion
  requires separate ownership verification and approval. No teardown
  automation is supplied for resources not yet owned.
