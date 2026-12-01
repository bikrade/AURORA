---
applyTo: "infra/**,.github/workflows/**,azure.yaml"
---
Read `docs/deployment.md` and `.azure/deployment-plan.md`. Use GitHub Actions
OIDC, immutable images and serialized migrations. Never deploy locally by
default. No billable provisioning, new region or privilege increase without
approval. Azure SQL uses Entra-only authentication and explicit DB users.
