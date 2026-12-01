# Scenario catalog contract

[`scenarios.v1.json`](../frontend/contracts/aurora_contracts/scenarios.v1.json)
is the shared source for stable industry and scenario IDs, display names,
event types and hour/day units. The JSON is inside the standalone frontend
build context and also shipped as Python package data. It requires no network
fetch. TypeScript joins it to the existing simulation fixtures; Python
validates it and uses the Retail event type for the actual local rehearsal.

The stable key is the pair `(industry, scenario)`. The historic slots
`supplier-disruption`, `demand-surge` and `stock-discrepancy` do not impose
Retail vocabulary on other industries. Preserve the keys to keep old browser
records, bookmarks and role/policy behavior intact. For incompatible fixture
changes, update that industry's browser storage revision independently of
the shared contract version.

Business rules, fixture quantities and supplier quotes are not wire metadata.
They remain in the existing Simulation and deterministic backend services.
Readiness is checked separately: only Retail `supplier-disruption` is supported
by the local backend. The full catalog is not a list of deployed scenarios.
