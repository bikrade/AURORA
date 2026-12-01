# ADR-005: GitHub-first deployment
Status: Accepted; initial source publication authorized.

Context: VS Code auth does not transfer to runners.
Decision: GitHub Actions OIDC, protected dev environment, exact commit images,
PR validation, serialized migrations and explicit initial cloud approval.
Alternatives: Local azd up (not the normal control plane), client secrets
(unnecessary long-lived credential).
Rationale: Reproducible audited deployment.
Consequences: The initial remote is the private
[AURORA repository](https://github.com/bikrade/AURORA). Base new work on its
`main`. Dedicated identity bootstrap, provisioning, and ownership-safe teardown
need separate explicit authorization.
