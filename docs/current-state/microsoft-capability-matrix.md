# Microsoft ecosystem capability matrix

Status describes **AURORA**, not the vendors' product maturity. Look up
release stages, licenses, region and interoperability independently before
committing to a design. The code at `3c21886`, the scoped inventory and the
verified CI run are the evidence boundary. No row implies a deployed Azure
runtime. `Gallery` below refers to `frontend/src/features/architecture/`
(`services.ts`, `diagrams.ts`, authored SVGs); `Deploy` refers to
`.azure/deployment-plan.md` and `docs/deployment.md`; `ADR` refers to
`docs/decisions/`. Resource details are in [Azure inventory](azure-resource-inventory.md).

| Microsoft capability | Actual implementation status | Current implementation technology | Relevant files or evidence | Current limitation |
|---|---|---|---|---|
| GitHub | Implemented and verified | Private source remote, feature branches and PRs | PR `#1`, checked `main` and feature SHAs | `main` API reported not protected; PR open, not merged |
| GitHub Copilot | Implemented and verified (developer workflow) | VS Code/SDK collaboration and repository conventions | `AGENTS.md`, `.github/copilot-instructions.md`, copilot trailers | Not an app runtime, data source or user channel |
| GitHub Actions | Implemented and verified | Portable and Connected CI jobs, manual read-only preflight definition | `.github/workflows/ci.yml`, successful `46651156486` and `46651151533` | No Azure delivery, published registry image or eval gate |
| GitHub Advanced Security | Unknown (repo enablement) | Reference only; runtime npm audit is separate | Gallery 01/08/10; repository security status not returned | No GHAS configuration or use observed |
| GitHub Code Security / CodeQL | Unknown (platform settings); workflow not implemented | Gallery “Code Scanning” label | Gallery 10; `.github/workflows/` no CodeQL | Lint is not code scanning |
| GitHub Secret Protection | Unknown (platform settings) | Gallery “Secret Scanning” label | Gallery 10; no dedicated workflow | No coverage/alerts or push protection verified |
| GitHub dependency review / Dependabot | Not implemented in repository | npm audit only; checked-in npm/Python pins | `ci.yml`, manifests, no `dependabot.yml` | No dependency review gate; no full dev or Python audit in CI |
| Bicep | Planned | None | Deploy, GitHub reference diagram | No templates, build or what-if |
| Azure Developer CLI | Planned | No installed azd found | Deploy, `docs/references.md` | No `azure.yaml`, azd binding or release |
| Microsoft Foundry | Planned | Settings surface only; no client or invocation | `config.py:7-15`, `api.py:64-77` | Configuration presence is not connectivity; `foundry_verified:false` |
| Foundry Models | Not implemented | None | `health`, agent design, no inference call sites | No deployed model/version/token/cost evidence |
| Foundry Agent Service | Planned | No service adapter | ADR-002, Gallery | No account/project or agent object verified |
| Foundry hosted agents | Planned | One proposed multi-role hosted app | `docs/agent-design.md`, Deploy, no `hosted-agent/` | Four logical roles, zero deployed agents |
| Microsoft Agent Framework | Partially implemented (dependency/contract only) | `agent-framework-foundry` lock, Pydantic `AgentResult` | `pyproject.toml`, `requirements.lock`, `schemas.py:31` | No framework imports, tool registration, loop or SDK call |
| Agent Framework Harness | Not implemented | Browser demonstration uses custom orchestration | Gallery 03; `simulation.ts:233` | Figure is not native harness usage |
| Foundry Toolboxes | Not implemented | Static tool labels and reference tiles | `AgentNetwork.tsx`, Gallery | No tool host, credentials, per-role authorization |
| Agent Skills | Not implemented | Role findings/templates, not native skills | `simulation.ts:207`; Gallery 03 | No skills repository/runtime or discovery |
| Agent Memory | Not implemented (agent memory) | Browser case storage and SQL case states only | `simulation.ts:18-77`, `models.py:183-220` | Business persistence does not imply conversation/project memory |
| Model Router | Not implemented | Reference title | Gallery 02 | No model selection, deployment client or router |
| MCP | Planned | Future shared-service exposure; no protocol code | `bootstrap.md`, `docs/agent-design.md`, Gallery 07 | No server, client, tool manifest or invocation |
| A2A | Not implemented | Reference connectivity/role collaboration | Gallery 01/03/07 | No transport, agent cards or independently addressable agents |
| Foundry IQ | Not implemented | Knowledge quadrant and reference service metadata | Gallery 05 | No knowledge bases, ingestion, retrieval or identity |
| Foundry Evaluations | Planned | None; app checks are deterministic validation | `bootstrap.md`, Gallery 08/10 | No datasets, evaluator artifacts, scores or CI gate |
| Foundry tracing | Planned | No instrumentation | `pyproject.toml`, Gallery 09 | No provider trace, tokens, latency or cost |
| Foundry guardrails | Not implemented | Deterministic business safeguards only | `services.py`, Gallery 08 | No runtime safeguard policies or output assessment |
| AI red teaming | Not implemented | None | Gallery 08 | No model risk exercise or score |
| Microsoft Fabric (workspace/capacity/APIs) | Not implemented | Gallery/reference and doc inventory only | Gallery 04, Deploy | No workspace, capacity, connectors, client, product or tenant verified |
| OneLake | Not implemented | Analytical design label | Gallery 04 | No item, access or deployed analytical store |
| Fabric Mirroring / Azure SQL Mirroring | Not implemented | Reference paths | Gallery 02/04/09 | No SQL source deployment or current mirrored database |
| Open Mirroring | Not implemented | None | No landing zone or API/install | No feeds/parquet/change reconciliation |
| OneLake Shortcuts | Not implemented | Reference block | Gallery 04 | No configured sources/credentials |
| Fabric Data Factory | Not implemented | Reference ingestion lane | Gallery 04 | No pipelines, endpoints or replication guarantees |
| Fabric Real-Time Intelligence / Eventstreams | Not implemented | Reference ingestion and sense steps | Gallery 04/09 | No event stream, connector or live signal |
| Fabric Lakehouse | Not implemented | Reference engine | Gallery 04 | No lakehouse items/storage |
| Fabric Warehouse | Not implemented | Reference engine | Gallery 04 | No warehouse DDL/connectivity |
| Fabric Eventhouse | Not implemented | Reference engine | Gallery 04 | No KQL database or stream analytics |
| Fabric IQ | Not implemented | Context/property and connection examples | Gallery 04/05/07 | No grounding implementation or enabled integration |
| Fabric Ontology | Not implemented | Reference ontology tile | Gallery 04/05 | SQL schema is not a Fabric ontology |
| Fabric Data Agents | Not implemented | Reference tiles | Gallery 04/05 | No publishing, identity or query |
| Power BI | Not implemented | Frontend charts are Recharts | `Overview.tsx`, Gallery 04 | No report, embed credentials, DAX or BI workspace |
| Semantic Models | Not implemented | SQL and TypeScript data models only | `models.py`, Gallery 04 | Not a Power BI semantic runtime |
| OneLake Catalog | Not implemented | Reference governance text | Gallery 04 | No searchable project catalog or lineage |
| Fabric MCP / identity-aware access | Not implemented | Reference read API/tool context | Gallery 04/07 | No MCP connection, tenant permissions, auth or workspace roles |
| Microsoft Agent 365 | Not implemented | Illustrative fleet canvas/HTML inventory | Gallery 06, `BriefingEvidence.tsx` | No tenant/publisher, service registration or telemetry |
| Microsoft Entra Agent ID | Planned/reference | No runtime identities | Gallery 01/06/07, ADR-007 | No blueprints, consent, ownership or delegated role auth |
| Microsoft Entra ID / Microsoft Entra | Planned | Loopback dev principal; OIDC design only | `security.py`, `.github/workflows/azure-preflight.yml` | No user login, app roles/claims, federation verify or SQL user |
| Agent registry | Not implemented | Example logical role list | `BriefingEvidence.tsx`, Gallery 06 | IDs are display/workflow keys, not agent object IDs |
| Agent lifecycle management | Not implemented | Reference tiles | Gallery 01/06 | No publish, registration, retire or ownership control |
| Agent observability | Simulation only (fleet not implemented) | Local browser execution/timeline stubs and SQL read-only table | `Operations.tsx:84`, `api.py:302`, `models.py:192` | No real executions or Agent 365 telemetry |
| Work IQ | Not implemented | Reference work context quadrant | Gallery 05 | No M365 graph/grounding permissions |
| Web IQ / web grounding | Not implemented | Optional external context reference | Gallery 05 and slide notice | No live web retrieval/tool; never authorize from public signals |
| Microsoft 365 Copilot | Not implemented | Reference channel | Gallery 01/06 | No packaged experience, licensing or connector |
| Microsoft Teams | Not implemented | Optional human-decision channel in target | Gallery 01/09 | Approvals are the AURORA page, no Teams integration |
| Copilot Studio | Not implemented | Reference low-code source | Gallery 01/06 | No Studio environment or agent config |
| Microsoft Graph | Not implemented | No client/auth/scopes | `pyproject.toml`, runtime imports, agent inventory | No user, file, registry or tenant enumeration |
| Dynamics 365 | Not implemented | Example source system | Gallery 04 | No Dynamics/Dataverse connector |
| Power Platform | Not implemented | Reference Studio naming only | Gallery, no integration config | No Power Apps/Dataverse project |
| Power Automate | Not implemented | None | Workflows and package inventory | No flow, approval bridge or connector |
| Azure Container Apps | Planned | nginx image smoke-tested in CI | `frontend/Dockerfile`, Deploy | No app/environment provision, URL or cloud smoke |
| Azure Functions | Not implemented | None | No Functions project | No triggers, bindings or identity |
| Azure Service Bus | Planned | SDK dependency, local outbox rows | `pyproject.toml`, `models.py:303`, ADR-003 | No SDK call, queue dispatch or consumer; health disconnected |
| Azure Event Grid | Not implemented | None | `activate()` is a local HTTP action | No topics, subscriptions or trigger |
| Azure Durable Task Scheduler / Durable Functions | Not implemented | SQL `workflow_runs` in custom app, reference label | `models.py:183`, Gallery 02 | No cloud task runtime, retries or history |
| Azure SQL | Planned | SQLite verified; optional generic URL | `db.py`, migration, ADR-004 | No SQL server/dialect acceptance, driver, auth, concurrency or real records |
| Azure Storage | Not implemented (conditional target) | None | Deploy | No blobs, queues, accounts, file I/O or assignments |
| Azure Cosmos DB | Not implemented | Not selected | `bootstrap.md`, ADR-004 | Do not infer use from hosted service prerequisites |
| Azure AI Search | Not implemented | Reference knowledge source | Gallery 05 | No index, document loader or API |
| Azure API Management | Not implemented | Reference integration band | Gallery 02/07 | No endpoint, routing, policy or app requirement approval |
| AI Gateway | Not implemented | Azure API Management capability reference | Gallery 07, `services.ts` | No model/tool routing, quotas, policies or verified preview use |
| Azure Container Registry | Planned | Local runner image tagged by SHA | `ci.yml`, Deploy | No registry or publisher; static artifact is not image deployment |
| Azure RBAC | Planned | CLI read permission for examined scope only | ADR-007, Deploy, scoped read | No workload assignments or authorizations verified |
| Managed identities | Planned | `azure-identity` dependency | `pyproject.toml`, Gallery 02 | No workload credential use; separate SQL users required |
| Azure Key Vault | Planned/conditional | Reference control | Deploy, Gallery 08 | No vault or policy/resource config |
| Microsoft Purview | Not implemented | Reference lineage/security | Gallery 04/06/08 | No scan, catalog linkage, DLP or data classification |
| Microsoft Defender for Cloud | Not implemented | Reference posture | Gallery 08 | No project plans or alerts verified |
| Microsoft Defender XDR | Not implemented | Reference risk controls | Gallery 06/08 | No connector/server or operator policy |
| Microsoft Sentinel | Not implemented | Reference SOC controls | Gallery 01/08 | No workspace or export from audit |
| Microsoft Security Copilot | Not implemented | Reference security tool | Gallery 01/08 | No licensing, session or auth |
| Azure Policy | Not implemented | Reference infrastructure rules | Gallery 08 | No project assignment; local policy engine is separate |
| Azure Firewall / Virtual Network | Not implemented | Local network binding only | Gallery 08, `vite.config.ts` | No VNet, private DNS or Azure Firewall |
| Private Link / Private Endpoints | Not implemented | Reference controls | Gallery 02/08 | No private endpoint or hosting isolation |
| Azure AI Content Safety | Not implemented | Reference guardrail | Gallery 08 | No invocation or threshold policy |
| Prompt Shields | Not implemented | Reference security control | Gallery 08 | No protection configured/tested against model input |
| Azure Monitor | Planned | SQL audit and basic application logs only | Deploy, Gallery 01/08 | No exporter, logs, metrics, dashboards or resources |
| Application Insights | Planned | No SDK/exporter wiring | Deploy, Gallery 09 | No connection or sampling/configuration evidence |
| Log Analytics | Planned | None | Deploy | No workspace, retention or KQL query verified |
| OpenTelemetry | Partially implemented (dependency only) | `opentelemetry-api` locked | `pyproject.toml`, runtime import scan | No instrumentation, SDK/export, sampling or trace propagation |
| Azure Cost Management | Planned | Design target $150 monthly alert | ADR-008, Deploy | No budget alert, pricing, billed usage or enforceable cloud cap verified |
