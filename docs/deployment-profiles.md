# AURORA deployment profiles

These are separate approval scopes. A built frontend, Bicep compilation or a
workflow file does not establish a deployed profile. See [cost](cost-estimate.md)
and [operations](deployment.md) before approving any resources.

| Profile | Scope | Current status |
|---|---|---|
| Static Demo | Existing nginx image; one Consumption Container Apps environment and app, Basic ACR, dedicated image-pull identity. No API, tenant data, Log Analytics, model, SQL or queue. | Static foundation passed read-only ARM validation and What-If from the developer machine. Protected GitHub OIDC preflight, app validation and cloud release remain blocked. Not provisioned. |
| Connected Core | Static frontend plus authenticated API, isolated synthetic Azure SQL data, Service Bus, durable worker and task hubs, four independently published Foundry workloads, model, managed identities, Monitor and budget alerts. | Safety foundation tested offline; durable delivery, hosted endpoints, browser sign-in, cloud templates and live acceptance incomplete. Not deployable yet. |
| Enterprise Ecosystem | Connected Core plus explicitly selected services: Fabric capacity/workspace, mirrored tables and approved ingestion, IQ, APIM/Toolboxes, knowledge search, Agent 365, security and private connectivity. | Target only. Each feature needs separate scope/cost/security evidence. |

## Adopted regional target: Static Demo scope remains gated

Use `aurora-dev`, existing resource group `rg-aurora-dev`, and
`swedencentral`, adopted by the user on 2026-12-02. Live ARM reports the
selected subscription as Enabled, despite stale local CLI `Warned` metadata.
Merged and verified `Project=AURORA` and `ManagedBy=GitHubActions` on the group
only. Preserve its existing Foundry and monitoring resource configurations and
tags; they are not provisioned or managed by the Static Demo templates.

The disabled GitHub `dev` environment now holds the five non-secret target
coordinates documented in [operations](deployment.md#current-boundary).
This does not approve workloads, bootstrap roles or public ingress. See the
[verified Sweden Static Demo meters](cost-estimate.md#sweden-central-static-demo).

The user subsequently selected full Connected Core implementation, confirmed
the group is dedicated to AURORA, and approved scoped identity bootstrap and
public HTTPS under a USD 500 monthly estimated-cost ceiling. Use `bikrade`
as owner/reviewer and Azure's hostname. That approval does not establish
implementation, supported reviewer protections, regional price or cloud
acceptance. Optional Enterprise Ecosystem services remain out of scope.

GitHub rejected required reviewers for the private repository with HTTP 422.
The partially created `dev` environment has a selected-branch policy with no
allowed branches or tags and is disabled. It must not receive federated Azure
trust until real reviewer protections are supported and configured. GitHub
Free, Pro and Team do not support
[required reviewers on private repositories](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments#required-reviewers).
To keep the source private, the owner must arrange an authorized Enterprise
Cloud organization that supports the feature before enabling the release.
No transfer, visibility change or license purchase is authorized by this plan.

Approve or reject public HTTPS for synthetic demo assets before releasing the
app. The default container refuses all `/api` requests. If public ingress is
not approved, choose and review a different ingress design before proceeding.
Review the private repository's entitlement to required reviewers and branch
restrictions, and require a protected `dev` environment before federating.
Approval variables are audit guards, not substitutes for reviewer protection.

An authorized administrator bootstraps a deployment identity for the adopted
group, not a subscription-wide Owner grant. Do not recreate the group.
Use Entra federation
with subject `repo:OWNER/REPO:environment:dev`. Give the deployment identity
only the resource-group permissions required for ARM validation, what-if
and deployment. After provisioning the dedicated registry, separately grant
it `AcrPush` on that registry and the dedicated runtime identity `AcrPull`.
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
