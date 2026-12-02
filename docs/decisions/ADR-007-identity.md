# ADR-007: Identity and authorization
Status: Local boundary accepted; cloud verification code tested offline, live integration pending.

Context: Approval and transaction execution must not trust the browser/model.
Decision: Server-side Entra app roles in cloud, separate workload identities,
loopback-only explicit development identity locally. Approval digest/expiry,
conditional single use and execution-time revalidation.
Alternatives: Browser role header (spoofable), model authorization (nondeterministic).
Rationale: Independent deterministic financial controls.
Consequences: Cloud mode fails closed until identity verification exists;
no public unauthenticated customer demonstration.
