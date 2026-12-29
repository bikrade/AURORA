# AURORA Connected web · 2.1.0

Independent React/TypeScript/Vite application. No imports, assets, routes, data
or storage keys are shared with the frozen `frontend/` Simulation. Colours use
the repository's AURORA semantic tokens. Light is the default.

## Local checks

From `connected/web`, use the session-local Node/npm toolchain; do not change
global installations:

```sh
npm exec --yes --package=node@24 --package=npm@11 -- npm ci
npm exec --yes --package=node@24 --package=npm@11 -- npm run lint
npm exec --yes --package=node@24 --package=npm@11 -- npm run typecheck
npm exec --yes --package=node@24 --package=npm@11 -- npm test
npm exec --yes --package=node@24 --package=npm@11 -- npm run build
npm exec --yes --package=node@24 --package=npm@11 -- npm run preview
```

An unconfigured preview intentionally has no valid `/runtime.json` and cannot
sign in. The release badge remains usable. No development identity exists.
The exact-version independent lockfile includes `tldts`/`tldts-core` 7.5.5
overrides: initial registry resolution of 7.5.6 failed with `ETARGET`.

Browser tests start their own previews on 4311/4312. If Chromium is missing,
install it using the package's Playwright version, then run:

```sh
mkdir -p .cache
TMPDIR="$PWD/.cache" npm exec --yes --package=node@24 --package=npm@11 -- playwright install chromium
TMPDIR="$PWD/.cache" npm exec --yes --package=node@24 --package=npm@11 -- npm run test:browser
```

Connected CI passes `--workers=2` to the same test command. The two
Playwright projects use separate preview origins, and mutable API fixtures
are scoped to each test's browser context. No test shares a database.
The local default, protected deployment checks and frozen Simulation CI
are unchanged.

`dist/` is the production artifact. **Never deploy `dist-e2e/`.** Only the
separate `vite.e2e.config.ts` aliases authentication to a test-only module.
That artifact has a persistent TEST ONLY banner and `verification: test-only`.
API responses in those tests are explicitly browser-test fixtures, not cloud
acceptance. Screenshots are written to `test-results/screenshots/`.

## Artifact provenance

Vite embeds the same metadata into the JavaScript and `/build.json`:

```text
schema_version: 1
environment: connected
version: package.json version
commit: exact lowercase 40-character Git HEAD, or null when unverified
source_ref: exact GITHUB_REF in Actions, otherwise symbolic Git ref or null
build_id: gha-{GITHUB_RUN_ID}-{GITHUB_RUN_ATTEMPT}, otherwise local-{sha|unverified}
run_id, run_attempt: immutable artifact-build workflow values or null
summary: release scope, or an explicit local/unverified statement
verification: github-actions | local-clean | local-dirty | unverified | test-only
source_dirty: boolean or null
source_tree_sha256: SHA-256 of exact independent app inputs
```

Actions builds refuse a dirty checkout, missing workflow coordinates, or
`GITHUB_SHA` that differs from Git HEAD. No browser GitHub API, current branch
lookup, current date or runtime environment can overwrite the artifact version.
Local changes are honestly labelled. `npm run metadata` writes ignored
`.build-input.json` in the checked-out app. The root-context Docker build uses
this manifest because `.git` is deliberately not copied; Vite checks its source
fingerprint and complete provenance tuple before using it. Generate it after
the final source changes, in the exact verified checkout. It is workflow-bound
provenance, not a cryptographic signature.

PR builds accept the real `GITHUB_REF=refs/pull/42/merge` and detached merge
checkout, provided `GITHUB_SHA` exactly matches that merge commit (not the PR
head commit). `verification: github-actions` means verified build provenance,
not a verified deployment. PR builds are never accepted as verified release
records; those source refs must be `refs/heads/...` or `refs/tags/...`.

```sh
# In connected/web, after the source has been committed/verified by the owner:
npm exec --yes --package=node@24 --package=npm@11 -- npm run metadata
# Then from the repository root; this builds only, and does not deploy:
docker build -f connected/web/Dockerfile -t aurora-connected-web:local .
```

## Container runtime contract

The image runs nginx as UID/GID 101, port 8080, with `/healthz`, SPA fallback,
no-store metadata/API responses and no API mutation retry. Startup validates
all configured inputs before atomically publishing `/runtime.json`:

| Environment variable | Purpose |
|---|---|
| `CONNECTED_TENANT_ID` | Nonzero single-tenant UUID; public |
| `CONNECTED_CLIENT_ID` | Nonzero Entra SPA application UUID; public |
| `CONNECTED_SCOPE` | One delegated `api://{api-app-uuid}/{scope-name}` scope |
| `CONTAINER_APP_REVISION` | Actual Azure-injected serving revision |
| `CONNECTED_API_HOST` | API Container Apps FQDN, no scheme, port or path |
| `CONNECTED_API_ALLOWED_HOSTS` | Comma-separated **exact** allowed FQDNs; must include the host |

Hosts are additionally restricted to the approved Sweden Central
`azurecontainerapps.io` suffix, including internal ingress FQDNs. DNS suffix
lookalikes, addresses, injection, other regions and unlisted hosts are refused.
For the Connected integration, use
`ca-aurora-connected-api.internal.<environment-defaultDomain>` for
`CONNECTED_API_HOST` and include that identical full hostname in
`CONNECTED_API_ALLOWED_HOSTS`; the frontend app is `ca-aurora-connected-web`.
The fixed HTTPS proxy verifies its upstream certificate/SNI, forwards bearer
authorization, omits cookies and disables upstream retries.

No client secret, connection string, role grant or token is written to runtime
configuration. With all identity settings absent, runtime JSON stays absent and
the app explicitly refuses sign-in. Missing API settings return 503.

Register **`https://{connected-origin}/redirect.html`** as an Entra **SPA**
redirect URI, with the delegated API permission and required administrator/user
consent. MSAL Browser 5 requires the separately built redirect bridge; it does
not initialize React, call the API or receive COOP headers. nginx permits its
same-origin silent iframe only. See Microsoft's
[MSAL 5 redirect bridge guidance](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/redirect-bridge).
App role authorization remains entirely server-side. MSAL tokens are in memory.
No actual Entra sign-in is established by local tests.

## Release history contract

Public metadata is read only from
`/api/connected/releases?build_id={artifact-build-id}&revision={runtime-revision}`
with credentials omitted. The response is:

```text
{schema_version:1, environment:"connected", current:ReleaseRecord|null,
 releases:ReleaseRecord[]}
ReleaseRecord = {
 id:"{deployment-run-id}-{deployment-attempt}", environment:"connected", version, source_ref,
 commit, build_id:"gha-{original-build-run-id}-{build-attempt}", frontend_revision,
 images:{frontend,api,worker}, deployed_at, verified_at, run_id, summary
}
```

Commit is 40 lowercase hex; timestamps must be ISO with timezone in deployment/
verification order; run IDs are decimal strings; images must be immutable ACR
digest references. A release record's `id` must identify its own deployment
`run_id`, independently of the artifact's build workflow. Promotion or rollback
creates a new `id`, `run_id`, `deployed_at` and `verified_at` while preserving the
old artifact's `build_id`, commit, version, ref and serving revision.
The UI validates shape, field lengths, bindings and identifiers.
Only fixed-repository workflow/commit links are constructed. Notes and image
references are plain text. Current requires the artifact's build ID, commit,
version and ref **and** actual runtime `frontend_revision`. Deployment `run_id`
never has to equal artifact-build `run_id`. Among exact artifact/revision
matches, the latest activation by `deployed_at` (then `verified_at`) wins over
an older `current` hint or history ordering. The Current deployment panel
shows that activation's actual deployment/verification times and its verified
deployment workflow link, not the original artifact's deployment time/run.
An older serving artifact is correctly marked current after rollback. Missing/invalid history
keeps the immutable artifact version visible with an explicit retry.

## Transaction boundary

All six industries and their 18 scenarios are exposed to authenticated users.
The backend advertises availability; `acceptance-required`, absent inference and failed dependencies are
displayed honestly. L1/L2/L3/L4 are explicit event parameters. Money and supplier
comparison totals come from server records; the browser only formats cents.
The worker owns model execution, proposal and purchase. No direct execute,
reset, cloud seed, model, SQL or role-grant endpoint exists here.

Approval/rejection and goods receipt use focus-trapped confirmation dialogs over
exact server snapshots and digest bindings. Decision POST responses use the
existing bare approval-record contract, not the enriched approvals GET shape;
the returned ID, digest and decision must match before confirmation.
Commands are never retried. Network
errors, server 5xx/408 and invalid command responses are uncertain outcomes.
Only event/reference IDs and command kind/status are retained in the app's own
session key for reconciliation; never payloads, money, digests or access tokens.
Reload restores a pending reference as uncertain and blocks another command.
Read-only reconciliation must find the matching server outcome before the
warning can be cleared. Automatic GET polling stops after 12 successful reads
or the first error; manual refresh remains available.

Simulation is only a user-initiated external link to the original public URL,
with no referrer, query, transaction, event or record transfer. No automatic
fallback or mutation replay occurs. Cloud deployment and acceptance belong to
the parent delivery workflow; this package does not provision or deploy.

## Live signed-in acceptance

The [manual acceptance runbook](../../docs/deployment.md#isolated-connected-release)
uses a verified candidate activation receipt and separate ephemeral browser
contexts for the two approved Entra users. The test only observes human-issued
commands and server responses, and never saves authentication state. It is
disabled by default, rejects Simulation/other origins, and cannot run in CI.
It is not a substitute for Azure SQL, worker-restart or rollback acceptance.
