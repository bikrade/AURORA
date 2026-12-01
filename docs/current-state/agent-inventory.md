# Agent inventory and harness boundary

**Four logical roles, zero AI-powered agents, zero hosted or registered agents
verified.** Source: `frontend/src/components/AgentNetwork.tsx:10-79`,
`frontend/src/services/simulation-story.ts:5-80`,
`frontend/src/services/simulation-industries.ts:53-240`,
`frontend/src/services/simulation.ts:207-275`, `backend/src/aurora/schemas.py:31-44`,
`backend/src/aurora/models.py:192-220`, and `docs/agent-design.md`.

| Stable role | Default display and responsibility | Evidence/tool labels in the workforce drawer | Script inputs → outputs |
|---|---|---|---|
| `chief-operating` | Chief Operating Agent, scopes and coordinates response | Incident context; Specialist findings | Profile plan, incident window, market scope and role state → observation/response plan and later consolidated finding, recommendation or proposal via application rules. |
| `supply-chain` | Supply Chain Agent, checks stock and demand | Inventory; Demand forecasts; Pending orders | Fixed stock, horizon and forecast → per-market evidence, units of cover and shortage; failure injection applies here. |
| `procurement` | Procurement Agent, compares eligible alternatives | Approved suppliers; Contracts; Supplier quotes | Fixture options with lead and eligibility → cheapest/fastest evidence (speed is a takeaway, total business cost sets recommendation); L1 only records the signal. |
| `finance` | Finance Agent, estimates costs and sales at risk | Available budget; Financial scenarios; Product margins | Exposure, quote costs, eligible routes → trade-offs and gap to next-best, or recent-usage observation in L1. Operational profiles use spend, delay-cost and delivery wording. |

### Industry-specific evidence

| Industry | Supply role and labels | Sourcing/control role and labels | Financial role and labels |
|---|---|---|---|
| Banking | Banking Operations: Queue forecasts, Processing capacity, Cutoff schedule | Operational Risk & Controls: Approved providers, Service agreements, Control checklist | Financial Impact: Delay exposure, Contingency costs, Available budget |
| Healthcare | Care Flow Operations: Service readiness, Turnover forecast, Operations queue | Service Continuity: Approved providers, Coverage options, Service constraints | Revenue Cycle & Cost: Delay exposure, Billing operations, Available budget |
| Engineering | Service Reliability: Service health stub, Capacity forecast, Recovery objective | Release Assurance: Approved runbooks, Release criteria, Response options | Cloud Economics: Response budget, Cloud cost estimate, Delay exposure |
| Retail / Manufacturing / Telco | Supply Chain, default stock labels | Procurement, default labels | Finance, default or cost/delivery wording |

Every tool label is static UI metadata, not an independently callable tool
or an RBAC grant. An internal TypeScript function generates findings
using an `IncidentDetail`, `SimulationScenario` and `SimulationIndustry`.
Four `AgentExecution`-shaped records have `id`, `incident_id`, `agent_id`,
`status:'COMPLETED'`, `model:'simulation-stub (no model call)'`, `created_at`
and `result:{findings:string[],evidence:string[],source:'browser simulation'}`.
The timeline additionally uses `agent:{id,takeaway}`. Evidence IDs such as
`SIM-INVENTORY-1` and `SIM-QUOTE-1` point to logical stubs. The UI shows
the following 850 ms slot when the case is queried; no worker executes steps
while the page is idle. Persisted runs keep epoch, completed steps and fault
flag; no conversation, short/long-term model memory or skill store exists.

**Representative role contract**, summarized from the design, not an active
system prompt: the operating lead should return a bounded plan and synthesis
using the specialist evidence; the supply role should quantify coverage; the
sourcing role should return eligible options, not purchase them; finance
should compare deterministic cost. No role should approve its own proposal,
change policy, or run arbitrary SQL. Current behavior is the templates inside
`roleFindings()` and case `plan` strings, not prompts consumed by an LLM.
No runtime system prompt files, model settings per role, dynamic delegates,
context window/compaction, token budget or evaluations exist.

**Connected evidence:** `AgentResult` is an unused Pydantic contract with
agent/incident/task IDs, COMPLETED status, findings/evidence/recommendations/
risks/next-actions arrays, optional quote ID and timestamp. The SQL tables
for executions, messages and tool evidence have no runtime writers; the
`/api/agents/executions` route reads at most 100 records. The seed contains
zero and the connected origin is human. Config has optional Foundry endpoint,
model and 60-second timeout values, but health only checks string presence
and always sets `foundry_verified=false`. The Agent Framework Foundry provider
in the lockfile is never imported by the application. No `hosted-agent/`
package, Foundry service deployable, native tool calling, agent card, MCP,
A2A, Toolboxes, independent agent identity, or live evaluations are shipped.

## Microsoft Agent 365 and enterprise identities

The target controls and example inventory are in the Gallery's
`06-agent-365.svg`, not tenant records. `BriefingEvidence.tsx` adds an
industry-specific HTML table for logical roles with **Illustrative / Not
connected** status; no Graph or Agent 365 query occurs. `services.ts` cautions
that supported publication, provisioning, licensing, consent and telemetry
configuration would be required. No deployed independently permissioned
workload or multi-role application, blueprint, Entra Agent ID, published
Foundry agent, owner assignment, agent registration, lifecycle operation,
Microsoft 365 agent experience, Copilot Studio/Teams integration or Microsoft
Graph access was found. Tenant settings outside the examined evidence remain
unknown. The existing stable role IDs and incident audit/timestamp shapes
could be mapped to future telemetry, but they are not Agent 365 trace data.
