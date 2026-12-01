# AURORA 2.0 modernization

The Microsoft Agentic Enterprise Experience is an incremental upgrade of the
existing Executive Briefing Centre demo. The [handover](../AURORA-CURRENT-STATE.md)
assessed `3c21886`. The starting branch at `a344349` only added handover material
relative to that application revision. All 92 baseline tests were rerun before
editing. The modernization branch starts there to preserve the unmerged
Architecture Gallery.

## What is demonstrable

- Browser Simulation: all six industries, 18 scenarios and L1–L4 using the
  same fixtures, persisted state and deterministic engine. No dependencies
  on a backend, model or tenant at runtime. The Gallery opens with the approved
  Platform Overview pair. The ten original canvases and their visual baselines
  remain in place.
- Local Connected Retail: read-only readiness checks and the human-led
  Supplier Disruption scenario using real local API/database records. It
  demonstrates authorization and purchase/receipt, not inference.
- Both modes: business view, Microsoft Technology Lens and technical evidence
  on the same incident URL. The Lens distinguishes participation from the
  Microsoft reference architecture.
- The [six-act EBC briefing](ebc-presentation-guide.md#the-six-act-executive-briefing)
  ties the scenario, operational data, approval, Microsoft architecture and
  verification steps to one presenter journey. Act VI distinguishes the local
  rehearsal from unverified cloud evidence.
- Azure: an offline-compiled Static Demo template and protected workflow
  definitions. A workflow or template in Git is not a deployment. There is
  no verified Connected Core or tenant integration.

## Target architecture

| Plane | Target and responsibility |
|---|---|
| Experience | Shared React command centre; explicit mode; contextual Lens, readiness and EBC presentation. Teams is optional, not part of transaction authority. |
| Intelligence | Four independently published Retail roles share Agent Framework code and bounded, typed tools. Native harness supports planning and context; use verified authenticated invocation or compatible A2A for handoffs. |
| Operational data | Azure SQL owns incidents, approvals, budget, authoritative inventory and writes. Audited typed operations and current operational records govern decisions. |
| Analytical data and knowledge | Fabric Mirroring/OneLake, approved additional ingestion, ontology and Fabric IQ for governed reads. Foundry IQ for versioned synthetic contracts, policies and evidence. Work IQ and public signals are optional and cannot authorize writes. |
| Connectivity | Role-scoped REST/MCP over the same services. Use Toolboxes and APIM only for supported invocation paths. Verify who called each endpoint and what was allowed. |
| Execution | Service Bus delivers business events, SQL outbox/consumer receipts prevent repeated effects, and Durable Task Scheduler stores orchestration progress. A bounded worker runs I/O in activities; a human approval resumes via its validated persisted event. |
| Trust and assurance | Entra user roles, separate agent and runtime identities, Key Vault where needed, configured network and redaction controls. Agent 365 governs eligible published agents. OpenTelemetry/Monitor, Foundry traces and evaluations require measured evidence. |
| Delivery | Bicep and reviewed GitHub Actions OIDC. Exact commit/digest, separately authorized bootstrap, protected environment, no local rollout or routine data reset. |

Model plans and retrieved text are untrusted. Only the deterministic policy
engine, exact-parameter approval and transaction gateway can authorize a write.
Keep integer cents, atomic reservations, idempotency and separate recovery.
Keep the local adapter off cloud ingress. Success in SQLite does not prove
Azure SQL or broker semantics.

## Implementation backlog

| Phase | Status and next acceptance gate |
|---|---|
| 0. Baseline | Baseline verified; use this plan, [progress](progress.md), [profile gates](deployment-profiles.md) and [ADR-010](decisions/ADR-010-connected-platform-boundaries.md). |
| 1. Experience | Landing, grouped navigation, platform panel, readiness, incident views and the six-act executive briefing implemented. Add any remaining technical deep-dive paths and three fixed diagrams without replacing the ten original canvases. |
| 2. Contracts and governance | One shared v1 scenario catalog and typed readiness response. Next: server-owned L1–L4, policy-version binding and migration, Entra tenant/app-role validation and Azure SQL driver/transaction tests. Keep local rehearsal behavior. |
| 3. Delivery | Static Demo templates, preflight and manual workflows only. Pending approved scope, resource group, Enabled subscription, protected OIDC, private-repo reviewer support and deployment verification. Add Connected modules once the runtime contracts and regional prerequisites are known. |
| 4. Foundry | Verify supported model, four workload versions and official hosting adapters. Validate a bounded, structured, recorded Retail run with actual model/tool evidence. |
| 5. Durable execution | Add durable orchestrator, scoped event consumer/outbox dispatcher, retries, cancellation and dead letters. Test restart during human pause and idempotent fulfillment in Azure SQL. |
| 6. Fabric | Verify dedicated capacity, region, license and admin settings. Mirror selected synthetic tables, add an approved ingestion path, and measure replication with authorized reads. |
| 7. Knowledge and tools | Ground on versioned synthetic contracts/policies. Verify authorized retrieval, role-scoped tool authorization and applicable gateway enforcement. Do not query enterprise tenant content without permission. |
| 8. Agent 365 and assurance | Publish eligible agents, prove registry and actual telemetry. Build Control Centre, Trust and AI Assurance views only when evidence and visibility permissions are defined. |
| 9. Connected industries | Extend beyond Retail with the same contract and business-safe workflows. Require scenario-specific cloud acceptance before listing readiness. |
| 10. Briefing release | Rehearse recovery, themes and EBC presentation on actual displays; prove cloud acceptance, costs and rollback. Keep Simulation able to present the whole story without a network. |

New deployment, intelligence, data and security work should have focused
functional tests before it is added to readiness. Never mark a capability
ready based on a package, URL, screenshot, diagrams or an env variable.

## Verified references for implementation decisions

Reviewed 2026-12-01; published product support is not tenant eligibility.
The [Gallery service registry](../frontend/src/features/architecture/services.ts)
owns display vocabulary, maturity, docs and reference status.

| Reading | Decision / remaining verification |
|---|---|
| [Native Harness](https://learn.microsoft.com/en-us/agent-framework/concepts/harness), [Foundry hosted agents](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/hosted-agents) | Python exposes `create_harness_agent`; harness is not a hosting service. Pick compatible version, hosted protocol, model, quota and region before wiring adapters. Do not include shell or unrestricted filesystem/network access. |
| [Durable Task Scheduler](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler) | SDK supports separate Container Apps workers; confirm SKU, task hubs, identity and regional availability. Test recovery independently of model sessions. |
| [Fabric IQ](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/fabric-iq) | Item-specific preview endpoint discovery and audiences. Do not assume delegated Foundry connection works unattended. Direct published data-agent MCP documents a service-principal path; use it only with explicit item/source permissions and supported capacity. |
| [SQL Mirroring](https://learn.microsoft.com/en-us/fabric/mirroring/azure-sql-database-tutorial), [Fabric licensing](https://learn.microsoft.com/en-us/fabric/enterprise/licenses) | Confirm SQL tier, identity/network and admin settings. Use a selected-table mirror; do not mirror security artifacts or turn the analytical copy into a write path. |
| [Agent 365 integration](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-365-integration) | Supported publishing can synchronize registry; license, administrator terms/enablement and hosted telemetry permissions are separate. |
| [AI Gateway](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities) | Policies and network access differ by tier. Verify the actual model/tool traffic path; the gateway does not replace business approval. |
| [Azure OIDC](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect), [GitHub environment protection](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) | Environment federation and reviewer protection must both be verified. GitHub required reviewers on private repositories depend on plan. No fallback to a broad secret or unprotected workflow. |
