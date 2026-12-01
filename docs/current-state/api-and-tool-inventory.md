# API and tool inventory

The implemented backend boundary is FastAPI 0.165 (`backend/src/aurora/api.py`).
Default framework-generated `/openapi.json`, `/docs` and `/redoc` describe the
HTTP API; no separately maintained OpenAPI specification or generated client
is checked in. `frontend/src/services/api.ts` handwrites request and response
types. Most API responses are dictionaries built from SQL columns; only
enterprise paging has an explicit `Page` response model. For other endpoints
the TypeScript interfaces are not runtime schema checks.

`Local` below means `local_principal()` checks the request peer and returns
a development Administrator. TrustedHost and a local-origin write guard apply.
The `require()` roles are enforced by the domain methods, but stock deployment
does not authenticate distinct users or issue distinct credentials. `R`/`W`
is read/creates or modifies persistent state. Paths are not model tools.

| Method and actual route | R/W | Request schema | Response / effect | Auth and source |
|---|---|---|---|---|
| GET `/api/health` | R | none | `status`, `environment:'local'`, DB dialect from connection, data provenance, Foundry configured flag, `foundry_verified:false`, `service_bus:'not connected'`. Executes `SELECT 1`. | Host middleware; no principal dependency; `api.py:64` |
| GET `/api/me` | R | none | `id`, `role`, loopback authentication label | Local; `api.py:80`. No matching page/menu. |
| GET `/api/enterprise/{resource}` | R | resource enum below; page ≥1, size 1–100 default 20, `q` ≤100, `sort` mapped field default id, `direction` asc/desc | `{items,total,page,page_size}`; literal wildcard-escaped term, id/name/sku/category allowlist, SQL count/order/limit | Local; `api.py:85-135` |
| GET `/api/overview` | R | none | cents revenue/profit/protected, bps margin, counts, market sums, month/year trend, formula labels, period and `refreshed_at` | Local; `api.py:138-220` |
| POST `/api/scenarios/supplier-disruption` | W | `{event_id}` alphanumeric/hyphen, length 8–36, no extras | Existing or new incident; checkpoint, event, outbox, audit | Operator plus Administrator, `api.py:223`, `services.py:58` |
| GET `/api/incidents` | R | none | At most 100 sorted latest `Incident` columns | Local, `api.py:228` |
| GET `/api/incidents/{incident_id}` | R | incident string | Incident plus `{analysis,proposal,order,workflow,timeline}`; 404 if missing; analysis recomputed | Local, `api.py:236`, `services.py:91` |
| POST `/api/incidents/{incident_id}/proposals` | W | `{quote_id:positive int,budget_id?:positive int=1}`, no extras | Human proposal DB record, decision/approval/outbox/audit; one per incident | Operator plus Administrator; `api.py:261`, `services.py:239` |
| POST `/api/proposals/{proposal_id}/execute` | W | proposal path; API declares no body (frontend sends `{}`) | Existing or new purchase order; valid state/approval, revalidated criteria, atomic budget and capacity; no ERP call | Operator plus Administrator; `api.py:266`, `services.py:361` |
| POST `/api/incidents/{incident_id}/goods-received` | W | incident path; API declares no body (frontend sends `{}`) | Order; idempotent fulfillment updates inventory/impact/audit/state/outbox in SQL | Operator plus Administrator; `api.py:271`, `services.py:455` |
| GET `/api/approvals` | R | none | Up to 100 approval rows joined with proposal, supplier and incident title, not a pending-only filter | Local, `api.py:276` |
| POST `/api/approvals/{approval_id}/decision` | W | `{decision:'APPROVED'|'REJECTED',digest:string length 64}`, no extras | Claimed pending, unexpired exact proposal; approval and workflow records; no transaction in Connected | Executive for Executive; Manager or Executive for Manager; development Administrator permitted. `api.py:297`, `services.py:316`. |
| GET `/api/agents/executions` | R | none | At most 100 `{id,incident_id,agent_id,status,model,result,created_at}`, ordered recent; no model writer | Local, `api.py:302` |

Collections: **products, stores, warehouses, suppliers, inventory, sales,
purchase-orders, budgets, quotes, policies, countries, contracts, audit,
outbox**. `countries` is backend-only in the standard explorer menu.
Explorer renders at 20 rows per page and only ID direction sorting; the API
supports other validated model columns. Explorer hides `digest`, `payload`
and `schema_version` from its table, not by server-side redaction. Connected
`record_dict()` is not a field-level authorization boundary. Key models:
`ProposalInput`/`ScenarioInput`/`DecisionInput`/`PolicyResult`/`Page` in
`backend/src/aurora/schemas.py`. Impact amounts are integer cents; computed
coverage uses string two-decimal values. `analysis` includes `product`,
`markets[{country_id,country,code,stock,daily_demand,coverage_days}]`,
`options[{quote_id,supplier_id,supplier,country,total_cents,lead_days,quantity,
reliability_bps,lost_revenue_cents,business_cost_cents,eligible}]`,
`recommended_quote_id`, `at_risk_cents`, `methodology`.

### Internal capabilities, not callable agents

| Capability | Input → output | Authority and availability |
|---|---|---|
| Case plan/evidence assembly | `(IncidentDetail, SimulationScenario, SimulationIndustry)` → template findings and role takeaways | `simulation.ts:207`, `simulation-story.ts:43`; local JS only. No auth or SDK registration. |
| Browser Inventory / Capacity + Usage | Fixture site readings `{country_id, stock, daily_demand, recent_sales_per_day}` → market coverage, shortfall and evidence IDs | Scripted reads for all roles through shared analysis, L1 excludes quotes. |
| Browser Supplier / Runbook / Governance checks | Case option ID, fixture vendor/lead/cost/runbook and state → ranked options, eligibility & L-tier decision, audit | No isolated agent permission; simulation state only. |
| Browser finance | Time horizon, cover, forecast unit exposure, cost and budget → combined comparisons, relevant estimate, policy/approval outcome | Imported calculator and engine; no model, cloud finance or user permissions. |
| Connected analysis | SQLAlchemy `Session` plus `Incident` → structured comparison above; no model | `services.py:91`; invoked by normal API reads and execution; not a separately registered tool. |
| Connected policy/transaction services | Domain `Proposal` / IDs plus `Principal` → policy result, approval, PO/receipt | `services.py:169-515`; separate write locks/validation, no permission inherited from analysis or a recommendation. |

The Browser API facade mirrors the route shapes for
`/health`, `/overview`, `/incidents`, `/incidents/:id`, `/enterprise/:resource`,
`/approvals`, `/agents/executions`, writes for scenario/decision/execute/receipt,
and a legacy manual-proposal path restricted to old saved incident shapes.
It adds **client-only** `GET /simulation/controls` and body `{enabled}` for
`/simulation/failure`, and new cases require `autonomy_level`. No such endpoints
are implemented server-side. The facade uses a placeholder base only to parse
URLs; it performs no network request. Reset is a local component action.

**Not implemented**: registered function tools/model invocation, agent
permissions at a tool host, MCP client/server, Foundry Toolboxes, agent
cards/A2A endpoints, APIM/AI Gateway or model routing, rate or token quotas,
cross-tenant access, tool-level networking/telemetry, execution or credentials
for any remote enterprise system. The diagram of those services is reference
only. Reuse typed deterministic services to separate reads, proposals and
authorized writes in a future integration.
