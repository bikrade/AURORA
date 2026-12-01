# AURORA deployment profiles

These are separate approval scopes. A built frontend, Bicep compilation or a
workflow file does not establish a deployed profile. See [cost](cost-estimate.md)
and [operations](deployment.md) before approving any resources.

| Profile | Scope | Current status |
|---|---|---|
| Static Demo | Existing nginx image; one Consumption Container Apps environment and app, Basic ACR, dedicated image-pull identity. No API, tenant data, Log Analytics, model, SQL or queue. | Templates, preflight and manual workflow code. Not provisioned or ARM-validated. |
| Connected Core | Static frontend plus authenticated API, isolated synthetic Azure SQL data, Service Bus, durable worker and task hubs, four independently published Foundry workloads, model, managed identities, Monitor and budget alerts. | Target only. Do not deploy the local API to cloud ingress. |
| Enterprise Ecosystem | Connected Core plus explicitly selected services: Fabric capacity/workspace, mirrored tables and approved ingestion, IQ, APIM/Toolboxes, knowledge search, Agent 365, security and private connectivity. | Target only. Each feature needs separate scope/cost/security evidence. |

## Proposed first approval: Static Demo only

Use `aurora-dev`, dedicated resource group `rg-aurora-dev`, and
`southeastasia` as a proposal. Confirm an **Enabled** approved subscription
and that the group is dedicated, provisionable and tagged
`Project=AURORA, ManagedBy=GitHubActions`. The latest discovery did not find
that group in the selected subscription and reported `Warned`; it did not
inspect or change other subscriptions. No `dev` GitHub environment was listed.

Approve or reject public HTTPS for synthetic demo assets before releasing the
app. The default container refuses all `/api` requests. If public ingress is
not approved, choose and review a different ingress design before proceeding.
Review the private repository's entitlement to required reviewers and branch
restrictions, and require a protected `dev` environment before federating.
Approval variables are audit guards, not substitutes for reviewer protection.

An authorized administrator bootstraps the dedicated resource group and a
deployment identity, not a subscription-wide Owner grant. Use Entra federation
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
