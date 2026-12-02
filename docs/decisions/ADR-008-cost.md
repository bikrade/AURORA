# ADR-008: Cost controls
Status: Accepted principles; pricing pending verification.

Context: Low-volume customer demo. The user approved a USD 500 monthly
estimated-cost ceiling for Connected Core on 2026-12-02; Sweden pricing
and actual budget alerts still require verification.
Decision: Consumption compute, modest configurable model capacity, bounded calls,
short telemetry retention, warm-up checklist and regional cost approval.
Alternatives: Always-on large compute, speculative model quota (rejected).
Rationale: Control cost without hiding cold starts.
Consequences: Budget alerts are not hard caps; fixed SQL/Service Bus/ACR/log
costs and 10/100/1,000-demo usage estimates must be shown before approval.
