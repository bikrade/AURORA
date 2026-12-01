# ADR-002: Multi-agent hosting
Status: Proposed; regional capability not verified.

Context: Four distinct roles need predictable cost and shared domain code.
Decision: One Foundry hosted multi-role application, separate prompts/schemas/
allowlists. Keep durable state outside conversation history.
Alternatives: Four hosted apps (more overhead); Agent Framework on Container Apps
(only an explicitly approved fallback if hosted support is unavailable).
Rationale: Logical separation without four independent runtime footprints.
Consequences: Verify official hosting packages/template and region before build;
no silent simulated model fallback when configuration is absent. ADR-009 adds
an explicitly selected, labeled browser simulation, not an alternative hosted
agent runtime.
