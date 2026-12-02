# Agent execution contract

Four independently publishable roles share implementation, not permissions
(see [ADR-010](decisions/ADR-010-connected-platform-boundaries.md)):

| Role | Read tools | Output |
|---|---|---|
| Chief Operating | incident context, specialist results | bounded plan, synthesis |
| Supply Chain | inventory, sales velocity, pending orders | cover, shortage, affected markets |
| Procurement | supplier profile, contracts, quotes, capacity | eligible alternatives, draft parameters |
| Finance | margins, budgets, deterministic comparisons | financial trade-offs |

No role can approve, commit a purchase, change policy, or execute arbitrary SQL.
Proposals are untrusted until Pydantic and policy validation. Native callable
tools first; authenticated MCP later reuses the service layer.

Persist agent/incident/task IDs, status, findings, evidence record references,
recommendations, risks, next actions and timestamp. Store concise decision
summaries, not private reasoning. Version prompts alongside code.

Runtime bounds: at most 4 role tasks for the initial scenario, per-task timeout,
bounded tool iterations/output tokens, no recursive delegation. Record actual
model deployment, duration and usage; never report estimated token usage as actual.

The [role runner](../backend/src/aurora/agents/runtime.py) uses the installed
Agent Framework Foundry client, typed read-only tools over shared domain
services, versioned prompts and validated structured reports. Each role has
at most two attempts, a 60-second timeout, four model/tool iterations, four
function calls and 1,200 output tokens per model call. Reports must cite tool
records actually written for that incident and role. A committed result is
returned on resume without another model call; conditional leases exclude
concurrent workers. No role has a purchase or approval tool.

Store the configured model deployment, actual response ID, measured duration
and usage returned by the SDK. Absent usage stays absent. Persist concise
reports and tool evidence, never raw model messages or private reasoning.

Foundry must be explicitly configured. Offline test fakes are test-only, never
an application mode. The runner is not wired to a durable coordinator or a
published hosted endpoint yet, and no real inference was executed. The local
manual rehearsal is unchanged. Hosting, cloud tracing, model support and
evaluations remain gated by verified resources.
