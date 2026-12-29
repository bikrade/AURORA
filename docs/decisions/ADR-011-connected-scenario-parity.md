# ADR-011: Connected scenario parity with the Simulation

Status: Accepted - user requested the Simulation demos on real Azure services.

Context: The Simulation shows six industries, three scenarios each, at L1–L4.
The Connected Experience ran only Retail Supplier Disruption, so customers could
not see the same stories backed by Azure.

Decision:
- `connected/generate_catalog.mjs` runs the frozen Simulation TypeScript and
  writes `backend/src/aurora/industries.json`. The Simulation is never edited.
  A test fails if its source hashes change without regenerating the catalog.
- All 18 scenarios use the existing Connected path: Azure SQL, outbox and
  Service Bus, Durable Task, four Foundry roles, deterministic policy, approval,
  order and receipt. No scripted role output is added to Connected.
- Each industry has its own demo budget. A run can restore its scenario's
  synthetic stock readings first and replenish that budget's allocation
  (reservations backing recorded orders are kept); this is refused while that
  scenario has an open run. The presenter can inject a supply-chain tool failure
  that exercises real retry and safe stop. A failed run with no undelivered
  order does not block release maintenance.
- Parity tests compare each scenario and level against the Simulation's recorded
  analysis and outcomes.

Consequences: Scenario facts stay in one source. All data remains synthetic.
Acceptance evidence still has to be collected on Azure; parity tests prove
deterministic behavior, not inference or cloud operation.
