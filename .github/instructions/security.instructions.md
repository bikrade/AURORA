---
applyTo: "backend/src/aurora/security/**,backend/src/aurora/governance/**,backend/src/aurora/services/**"
---
Read `docs/security.md`. Never trust browser roles or model authorization.
Bind expiring single-use approval to exact parameters; revalidate supplier,
contract, capacity, budget and policy at execution. Audit every consequential
decision. Test replay, unauthorized access, mutations and duplicate execution.
