# ADR-003: Event-driven workflows
Status: Accepted design; cloud adapter pending.

Context: Delivery is at least once; approval can outlive worker processes.
Decision: SQL checkpoints, transactional outbox, unique consumer receipts,
bounded retries and observable dead letters. Service Bus Standard with three
topics; local development uses explicit local operations.
Alternatives: In-memory conversations (lose state), exactly-once broker assumption
(does not protect transactions).
Rationale: State and side effects must be recoverable independently of inference.
Consequences: More persistence, explicit versioning and restart/concurrency tests.
