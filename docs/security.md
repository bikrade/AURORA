# Threat model and security gates

Assets: approval integrity, synthetic business state, budget, identity, inference
quota and audit trail. Trust boundaries: browser/API, external contracts/model
output/tools, worker/queue and SQL, GitHub/OIDC/Azure.

| Threat | Required control |
|---|---|
| Browser role spoofing | server-validated Entra issuer/audience/signature/roles |
| Approval replay or changed amount | exact parameter digest, expiry, conditional one-use claim |
| Prompt-injected supplier contract | untrusted evidence, read-only allowlisted tools, deterministic gate |
| Duplicate/retried event | unique consumer receipt and proposal/order key |
| Overspend race | atomic conditional budget reservation inside transaction |
| Duplicate receipt | conditional order state update inside stock transaction |
| Model runaway | bounded roles, tool rounds, tokens, timeouts and budget |
| Data leakage | synthetic-only seed, no tokens/contracts in unnecessary logs |
| CI privilege escalation | protected environments, OIDC, least privilege, reviewed infrastructure |

Local development authentication is a conspicuous loopback-only adapter. It must
fail closed outside local development. Production cannot be enabled before Entra
verification and ingress authorization exist. Do not treat local identity as a
customer-access solution or reuse it in a public deployment.

The Azure API path verifies Microsoft Entra v2 bearer tokens against a fixed
tenant JWKS/issuer and exact API audience, validates signature and lifetime,
and requires the `access_as_user` delegated scope and actual assigned app roles.
App-only tokens cannot become human
approvers. Cloud mode never uses loopback authentication, role headers or
forwarded identity assertions. Explicit HTTPS origins and hostnames are
required. The unauthenticated `/healthz` reports process liveness only.

Azure SQL connections reject passwords, insecure TLS options and SQLite cloud
configuration. Each physical connection receives a fresh managed-identity
SQL access token. The Linux backend image includes Microsoft ODBC Driver 18;
SQL database users and data-plane permissions still require separate setup.
These controls have offline tests, not live tenant/database acceptance.

Browser Simulation contains only synthetic data and scripted role/tool outputs.
It is not a production authorization boundary: users control local storage, and
multiple tabs are not transaction-isolated. Connected records/credentials are
never persisted into that storage. Confirmed reset affects only the simulation
key. Never replay a real purchase automatically when switching sources.

Cloud release additionally requires managed identity, SQL Entra users, Service
Bus RBAC, hosted-tool authenticated networking, secret/dependency scanning,
rate limits, telemetry redaction and Azure SQL concurrency tests.

## Development dependency advisory

On 2026-12-01, `npm audit --omit=dev` reported **0 vulnerabilities**.
The full audit reported 8 critical dev-tool-chain package entries caused by
[GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)
in cross-spawn, reached through ESLint tooling. The advisory affects spawning
Windows batch files with untrusted arguments; macOS/Linux are not affected by
that reported issue, and these development tools are not in the served static
frontend or final nginx image.

Upstream identifies 7.1.0 as patched. Exact-version checks against both the
configured registry and npmjs returned 404 during validation. No forced downgrade,
unverified override or global configuration change was made. Do not treat the
full dependency audit as clean or run affected Windows tooling on untrusted
arguments. Recheck availability, update the compatible transitive dependency,
rerun all checks and reassess before supporting Windows development or approving
a connected production release. The prepared CI uses Linux and audits runtime
dependencies; it does not claim the development advisory is resolved.
