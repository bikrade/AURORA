# AURORA repository instructions

Read `bootstrap.md` for requirements/architecture, `design.md` for UI standards,
`docs/progress.md` for current status, `docs/deployment.md` for CI/CD and cloud
gates, and relevant `docs/decisions/` before substantial changes.
Use `docs/aurora-2.0-modernization.md` for the phased backlog. Only checked
readiness and runtime evidence can establish a connected capability.

Use existing domain services for REST and agent tools. Keep money, policies,
approval binding, budget reservation and idempotency deterministic.
Do not fabricate model calls, traces, test results or deployment status.
Explicit Simulation mode is permitted: keep all data, role executions and
outcomes visibly labeled stubs. Never silently substitute it for connected data
or replay a connected transaction after failover. See ADR-009.
Run focused validation and update progress. Never commit secrets.
Deploy normally through GitHub Actions OIDC only; preserve approval gates.
