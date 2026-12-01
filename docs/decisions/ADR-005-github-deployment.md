# ADR-005: GitHub-first deployment
Status: Accepted; remote approval pending.

Context: VS Code auth does not transfer to runners.
Decision: GitHub Actions OIDC, protected dev environment, exact commit images,
PR validation, serialized migrations and explicit initial cloud approval.
Alternatives: Local azd up (not the normal control plane), client secrets
(unnecessary long-lived credential).
Rationale: Reproducible audited deployment.
Consequences: No push without authorized remote; dedicated identity bootstrap
and ownership-safe teardown need explicit authorization.
