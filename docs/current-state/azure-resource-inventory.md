# Azure resource and tenant inventory

**Verified AURORA Azure integrations: 0. No deployed AURORA application or
resource was verified.** This is a bounded finding, not a claim about all of
the user's subscriptions, organizational resources, permissions or tenants.

## What was actually checked

| Scope | Read-only evidence | Result and limit |
|---|---|---|
| Workspace at `3c21886` | Tracked files, `.azure/deployment-plan.md`, `docs/deployment.md`, `.github/workflows/` | Draft target environment and manual preflight; no `azure.yaml`, `.bicep`, Terraform, cloud release pipeline, hosted-agent manifest, Azure SQL driver/integration module, or resource inventory mapping an application to an actual deployment. |
| Azure CLI | Existing login, `az account show --query state -o tsv`, then `az group exists --name <documented-target> --only-show-errors -o tsv`. Identifiers and credentials were not collected for the handover. | Selected subscription's documented AURORA dev group was **not present** in the successful read. No tenant-wide, cross-subscription, provider-data-plane or unrelated-resource inspection was made. Azure MCP CLI-generator initialization failed; the direct read was sufficient for this scope. |
| Private GitHub repository | Environment list projected to existence of `dev` and rule types; manual preflight history projected to count/status | `dev` absent and **0 runs** for `.github/workflows/azure-preflight.yml`. OIDC workflow definition is not proof of federation, resource access or environment protection. No secrets/variable values were fetched. |
| Microsoft 365 / Fabric tenant | Repository, gallery, dependency and workflow evidence only | No linked Fabric tenant/workspace/capacity or M365/Agent 365 integration was identified. Tenant configuration, licensing, consents and other environments were not inventoried. |

Target region in the draft = **Southeast Asia**, not a verified hosted-agent
region, deployed site, selected subscription or pricing commitment. The table
omits private names and IDs: there are no verified named resources to report.
Where a tier is explicit, it is a proposal only. No local `azd`
binary was found; Azure CLI availability is not deployment readiness.

## Resource-class status

| Resource/class | Intended function, proposed region/tier | Status and deployment mechanism |
|---|---|---|
| Foundry account and project | Host the agent and provide model/data connections. Candidate region Southeast Asia; project/model quota unspecified. | Planned in ADR-002, no actual provisioned project in scoped evidence. Future approved IaC/azd; current settings are empty defaults for endpoint/name. |
| Foundry model deployment | Model for the four roles; no verified provider deployment, version, quota, capacity or SKU. | Planned; no model client or verified inference. |
| Foundry hosted application | One target multi-role deployment, not four apps; region/support unresolved. | Planned; no deployable project/container/entry point or provision operation. |
| Container Apps environment/frontend | Serve the portable static demo. Consumption philosophy; no SKU or region verified. | Planned. `frontend/Dockerfile` is a validated local/CI nginx image, not a Container App. |
| Container Apps API/worker | Authenticated API and event processing. | Planned; no worker code and API is local-only. No approved release pipeline. |
| Azure Container Registry | Deliver immutable commit images. | Planned; CI builds a temporary job-local image and uploads static files, not a registry image. |
| Azure SQL server/database | Transactional state with Entra-only database auth. | Planned; SQLAlchemy/SQLite and migrations are verified locally, but dialect/driver, users, SKU, collation, locking, failover and regional validation are missing. |
| Azure Service Bus | Standard proposed; `business-events`, `workflow-events`, `enterprise-actions` logical topics. | Planned. SDK installed, no producer/consumer/actual queue/topic/subscription found; outbox `published_at` never advanced. |
| Event Grid / Functions / Durable Functions | Alternative event/worker patterns, not adopted in code. | Not implemented; no trigger/binding/functions project. |
| Azure Durable Task Scheduler | Target/reference recoverable workflows. | Reference; Azure dependency not implemented; custom SQL row is not Durable Task. |
| Azure Storage / Blob | Optional only if a verified need. | Not implemented; no account/blob/queue I/O. |
| Azure Key Vault | Optional secret protection. | Planned/conditional; no vault use, access policy, secrets or production credential resolution in repo. |
| API Management / AI Gateway | Reference managed inference/tool/API access. | Not implemented; gallery label does not override original architecture requirement for separate authorization/adoption. |
| Azure AI Search | Reference for authorized knowledge grounding. | Not implemented; no service, index, ingestion or queries. |
| Application Insights / Log Analytics / Azure Monitor | Correlated operational traces and retention. | Planned; no resource/app connection or exporter. |
| Managed identities / Azure RBAC | Distinct workload principals and minimum roles; SQL database users separate from resource RBAC. | Planned; identity SDK dependency only. No verified identity grants. |
| VNet / Private Endpoints / Private Link / Azure Firewall | Reference network isolation. | Not implemented as AURORA integration; local loopback is not a private Azure network. |
| Azure Policy / Defender for Cloud | Reference governance/posture. | Not implemented as project integration; no assignments/plans verified. |
| Fabric capacity | Capacity is separate from the Fabric workspace, data items and their identities. | No AURORA capacity verified, no SKU or region validated; tenant workspace access not queried. |
| Microsoft Entra / Microsoft 365 / Agent 365 / Purview | Tenant identities, policy, channels, fleet governance and lineage. | No tenant objects or deployments verified. Registry examples in SVG/HTML are illustrative. No Graph, account lists or personal identity records queried. |

The only Azure authentication **configuration** here is a manual GitHub
Actions identity/inventory job with `id-token: write`, Azure Login and five
non-secret variable *names* for client, tenant, subscription, resource group and
location. It cannot deploy. A developer CLI login is not GitHub OIDC. No
environment protection, federation, role assignments, real resource region,
cost or quota was assumed or tested. To evaluate future readiness, establish
approved scope, pricing/availability, ownership and least-privilege
separately. This assessment did not run preflight, edit any tenant state,
provision, deploy or publish an image.
