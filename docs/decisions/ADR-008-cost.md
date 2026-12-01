# ADR-008: Cost controls
Status: Accepted principles; pricing pending verification.

Context: Low-volume customer demo, initial USD 150 monthly alert target.
Decision: Consumption compute, modest configurable model capacity, bounded calls,
short telemetry retention, warm-up checklist and regional cost approval.
Alternatives: Always-on large compute, speculative model quota (rejected).
Rationale: Control cost without hiding cold starts.
Consequences: Budget alerts are not hard caps; fixed SQL/Service Bus/ACR/log
costs and 10/100/1,000-demo usage estimates must be shown before approval.
