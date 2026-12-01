---
applyTo: "backend/src/aurora/agents/**,hosted-agent/**,evaluations/**"
---
Read `docs/agent-design.md`. Keep role prompts, schemas and tool allowlists
separate. Verify current official SDK docs. Bound runs and validate all output.
No authorization, arbitrary SQL/shell tools, fake inference or private reasoning.
