# Agent execution contract

Four roles share one eventual hosted deployment, not permissions:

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

Foundry must be explicitly configured. Offline test fakes are test-only, never an
application mode. The local manual policy rehearsal is not an autonomous agent.
Hosted runtime, cloud tracing and evaluations remain gated by verified resources.
