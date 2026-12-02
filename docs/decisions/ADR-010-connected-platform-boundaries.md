# ADR-010: Evidence, identities and state in Connected Experience

Status: Accepted design; Connected Core scope approved, cloud implementation incomplete.

Keep [ADR-009](ADR-009-dual-mode-demo.md) unchanged. Supersede the one-container
target in [ADR-002](ADR-002-agent-hosting.md): four separately publishable
Retail Foundry workloads share reusable domain code, with separate deployment,
identity and tool grants where supported. The four Simulation roles are not
registered agents. No connected fallback emits scripted model/tool results.

Extend [ADR-003](ADR-003-events.md): Service Bus delivers messages; Durable Task
owns replayable orchestration scheduling. SQL retains business checkpoints,
single-use approvals, idempotency, exact transaction outcomes, audit and
outbox. Run I/O and model work in activities, not replayed orchestrator code.
Agent sessions are bounded working context, not an authority for business state.

Use the native Agent Framework Harness when supported by the selected SDK and
hosting environment. Do not grant the harness standing authority or arbitrary
execution tools. Every proposal crosses the same deterministic domain boundary
as the REST application. Analytical data can ground a recommendation; only
current transactional data authorizes the write.

Product maturity, configured capability, actual participation and verified
deployment are different claims. Require observed evidence before exposing any
cloud scenario as ready. Introduce infrastructure in independently approved
[profiles](../deployment-profiles.md); when an integration is not approved or
verified, keep it in reference architecture.
