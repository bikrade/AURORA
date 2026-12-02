# Deployment and local operations

## Current boundary

Source control is hosted in the [AURORA repository](https://github.com/bikrade/AURORA),
which the owner made public on 2026-12-02.
[Launch the verified Azure Static Demo](https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io)
and select **Launch Simulation**. The app does not deploy Connected Core.
Never change shared resources.

Initial read-only discovery found no dedicated AURORA resource group or Foundry
project. The [2026-12-02 live gate check](progress.md#cloud-deployment-gate-check-2026-12-02)
instead found an Enabled subscription and an existing
`rg-aurora-dev` in `swedencentral` containing Foundry and monitoring resources.
The user subsequently approved the Sweden target. Only group metadata was
adopted by merging `Project=AURORA` and `ManagedBy=GitHubActions`; existing
resource configurations and tags were preserved. The local Foundry prerequisite
check did not pass; existing resource metadata does not verify AURORA model
deployment, hosting, quota or pricing.

The private-repository reviewer restriction has been resolved. `dev` requires
`bikrade`, permits only the `main` branch, and disallows admin bypass. The
[protected preflight](https://github.com/bikrade/AURORA/actions/runs/46824192920)
passed after human approval. The [first foundation run](https://github.com/bikrade/AURORA/actions/runs/46825691797)
timed out because the deployer could not read the registry's async operation
status. Azure created the foundation resources. After correcting that
permission, the stale orchestration was cancelled without deleting resources.
The [incremental retry](https://github.com/bikrade/AURORA/actions/runs/46839997876)
passed after human approval and ARM published the expected foundation outputs.
The scoped registry and runtime identity grants are verified.
[Deploy App](https://github.com/bikrade/AURORA/actions/runs/46840799840)
passed after separate human approval, including all 34 public browser tests.

The following non-secret target coordinates are persisted in `dev`:

```text
AZURE_SUBSCRIPTION_ID=f4174c61-23f2-4e12-b3dd-b449020a99e3
AZURE_TENANT_ID=16b3c013-d300-468d-ac64-7eda0820b6d3
AZURE_ENV_NAME=aurora-dev
AZURE_RESOURCE_GROUP=rg-aurora-dev
AZURE_LOCATION=swedencentral
```

The user subsequently approved full Connected Core implementation, `bikrade`
as owner/reviewer, a USD 500 monthly estimated-cost ceiling, public HTTPS with
Azure's hostname, and scoped identity bootstrap. Verify actual Sweden pricing,
runtime behavior and reviewer protections before provisioning. The Bicep
templates already accept the location parameter; do not recreate or relocate
the group.

The user explicitly authorized direct, non-force publication of this work to
`main`. Preserve remote protection rules and deployment approvals; source
publication is not authorization to approve a protected job as the human.

## Browser-only demo (recommended)

Use Node.js 24 and npm 11:

```bash
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5173, pick an industry and choose **Launch Simulation**. No Python, backend,
database, Docker, Azure resources or credentials are needed. Initial dependency
installation needs network access; the running browser simulation makes no API
or external service requests. This is not a service-worker/PWA offline install.

If the shared machine has a different default Node, leave it unchanged and use:

```bash
cd frontend
npm exec --yes --package=node@24 --package=npm@11 -- npm ci
npm exec --yes --package=node@24 --package=npm@11 -- npm run dev
```

In VS Code run **Tasks: Run Task -> AURORA: Install frontend**, then choose
**AURORA: Browser demo (no backend required)** and press F5. The launch uses
the Node/npm on the VS Code terminal PATH; select Node 24 first if necessary.
**AURORA: Build portable demo** builds without starting any cloud services.

### Presenter journey and failover

1. Pick an industry, launch Simulation, and select L1, L2, L3 or L4 on Executive Overview.
2. Choose a Scenario and select Run Simulation on any scenario card.
   The selector on this page can change the next run's level before you start.
3. Follow the colour-coded agent handoffs in the centre column. Read each
   **Key takeaway** first and expand it when asked for the evidence. Then read
   the **Simulation outcome** on the right, or use **View outcome** on narrow
   screens. L1 closes with stock or capacity cover and estimated exposure.
   L2 closes with the recommended supplier or runbook and compared cost.
   Neither creates an approval or executes an action.
4. For L3, Review Approval -> Approve -> Confirm Action -> View Incident &
   Evidence. The simulated agent places the order or applies a response after
   policy revalidation. L4 acts only within the $5,000 cap and available budget.
5. After execution, select **Simulate Goods Received**, **Simulate Capacity
   Activation**, or **Simulate Recovery Check**. Compare stock or capacity
   before and after. **Back to Home** returns to the overview without clearing
   your run.

Try Supplier Disruption at L3 for a $42,000 executive approval or Promotion
Demand Surge at L3 for a $14,700 manager approval. Warehouse Stock Discrepancy
at L4 shows the $2,400 automatic purchase. Use Warehouse Stock Discrepancy
at all four levels to compare what each does with the same starting facts.
Connected mode still provides just the human-led supplier-disruption rehearsal.

For an executive briefing:

- **Banking:** Run **Payment Cutoff at Risk** at L1 to quantify the exposure,
  then L3 to show the approval and activation of standby capacity. No payment
  is released. Use **Regulatory Evidence Deadline** for L4.
- **Healthcare:** Run **Operating Room Readiness** at L1 to show the operational
  risk from released-tray transfer delays, then L3 to approve logistics cover.
  Use **Claims Backlog & Cash Flow** for L4. No clinical or claim decisions move.
- **Engineering:** Run **Release Go/No-Go** at L2 to show the recommendation
  to hold the rollout and verify the fix. Run **Production Checkout Recovery**
  at L3 for approval and verification, or **Cloud Spend Guardrail** at L4 for
  a bounded response to tagged idle preview capacity. Nothing executes live.

Use Executive Overview to explain the autonomy levels and review demo progress.
**Estimated sales protected** (Retail) and **Estimated delay cost avoided**
(other profiles) compare estimated exposure with and without the selected
response. These measures change on execution, not at recommendation. The
baseline is separate and does not change with a scenario.

The source ribbon shows the active industry. Refresh asks for the source again
and preselects the industry from a saved simulation URL. **Change Industry**
keeps progress for later. **Reset Demo** clears only the selected industry's
records, budget, derived stock or capacity, and failure settings. An active
Simulation returns to its Executive Overview with L3 selected. Reset never
changes other industries or connected data.
Do not use separate tabs as a test of production concurrency.

Choose Connected Data to use the API instead. Network errors/timeouts, HTTP 5xx,
missing API health endpoints and invalid responses offer **Switch to Simulation**.
Failover is explicit; it clears query state, resets navigation and never copies
real data or replays an uncertain transaction. Verify an uncertain connected
purchase against its backend before retrying there.

## Optional connected local API

```bash
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements-dev.lock
.venv/bin/python -m pip install --no-deps -e .
.venv/bin/alembic upgrade head
.venv/bin/python -m aurora.seed
.venv/bin/uvicorn aurora.api:app --host 127.0.0.1 --port 8000
# A separate terminal:
cd frontend
npm ci
npm run dev -- --host 127.0.0.1
```

Select **Check Readiness & Connect**, then **Launch local Retail rehearsal** when
the [required checks](connected-readiness.md) pass. Development and preview proxy `/api`
to loopback port 8000. Local seed data remains labeled synthetic, not actual
customer data.

For existing actual data, set `AURORA_DATABASE_URL` to a database populated with
the AURORA schema and `AURORA_DATA_SOURCE=enterprise` before starting the API.
Do not run the synthetic seed or reset against that database. The source setting
changes provenance labels, not records or authentication. There is no generic
ERP/CSV ingestion connector; importing enterprise records and validating the
schema is a separate integration task. Only SQLite has been verified locally.

For a different hosted API, set public `VITE_API_BASE_URL` in the frontend build
environment (see `frontend/.env.example`), including its `/api` prefix. Vite
values are build-time, not runtime container settings. Rebuild after changing.
The hosted API needs production authentication and supported same-origin/CORS
configuration; the current local-only backend must not be used as that service.

Local development identity is explicit and only accepted on loopback with
development mode; it is not a cloud authentication mechanism. Deployment is
disabled until Entra authentication is implemented and validated. Never bind a
development-auth API to a public interface.

```bash
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/mypy backend/src
.venv/bin/pytest
cd frontend
npm run lint
npm run test
npm run build
npx playwright install chromium
npm run test:offline
npm run test:e2e
```

The offline browser suite tests the production build with no API process and
blocks backend/external requests during all three full journeys. The connected
suite starts and cleans up its own isolated synthetic database. The test
frontends use ports 4174 (offline) and 4173 (connected), not the demo's development
port 5173. Both capture major
pages at 1440x900, 1920x1080, 1280x800 and 390x844.

The seed CLI accepts only local SQLite configured for synthetic data. Use
`python -m aurora.seed --reset --confirm AURORA_LOCAL_RESET` only for the
isolated rehearsal database. Cloud seeding requires a separate reviewed
empty-only initialization job. Reset is never part of routine deployment.

## Portable frontend and Azure hosting

```bash
cd frontend
npm run build
npm run preview
# Optional, when a working Docker daemon is available:
docker build -t aurora-demo:local .
docker run --rm -p 127.0.0.1:8080:8080 aurora-demo:local
```

The production output is `frontend/dist/`; serve those files over HTTP(S), with
SPA fallback to `index.html` for application routes. Simulation works entirely
from this output. No backend URL, Azure SDK configuration, secret or model
deployment is required.

The non-root nginx frontend container supplies SPA fallback, port 8080 and
`/healthz`. That health check proves only frontend availability. Its default
`/api` responds 503 with an actionable explanation, so choosing Connected Data
on a standalone host offers simulation rather than fake success.

The Static Demo profile targets this standalone frontend container on Container
Apps and a dedicated registry. Foundry, SQL, Service Bus, a worker and backend API are unnecessary
for it. Retain the startup choice. Configure ingress access controls before
sharing; do not attach the loopback development identity to cloud ingress.

The approved Azure deployment includes a Basic registry, a Consumption
environment, a pull identity and the `ca-aurora-static` app. The separate
GitHub OIDC identity has scoped ARM permissions. Existing Foundry and
monitoring resources were preserved and do not participate in this release.
The deployed revision accepts public HTTPS and serves the exact registry
digest recorded in the [deployment plan](../.azure/deployment-plan.md).
The [regional cost estimate](cost-estimate.md#sweden-central-static-demo)
is not an actual bill or a spending cap.

## Prepared CI and read-only preflight

`ci.yml` runs offline Bicep compilation and guard checks, frontend lint/unit tests,
production browser-only tests, runtime
dependency audit, container checks, backend Ruff/format/mypy/pytest and connected
browser tests. It uploads the portable frontend build. Action versions are pinned
to verified official commit SHAs. Workflow syntax passed actionlint locally.
The portable container check waits for `/healthz`, including transient
connection resets at startup, and reports container logs if it cannot start.
It then checks the incident and Architecture Gallery deep links and confirms
the default API still fails with an actionable 503. The offline Playwright
suite runs against that container, including the actual 503 in the browser,
not just a stubbed failure. The protected release workflow reuses the suite
against the returned public HTTPS origin in a separate job without Azure
credentials. The local suite still defaults to Vite preview. To target an
already running standalone container on loopback or an approved HTTPS host:

```bash
cd frontend
AURORA_STATIC_TEST_URL=https://YOUR-APP.azurecontainerapps.io \
  npx playwright test --config playwright.offline.config.ts
```

Keep the npm lockfile registry-neutral so local mirrors are not required on
GitHub runners. After changing frontend dependencies, use
`npm install --package-lock-only --omit-lockfile-registry-resolved` in `frontend/`.

[`azure-preflight.yml`](../.github/workflows/azure-preflight.yml) is a manual
OIDC job gated to `main` and the `dev` environment. It checks subscription,
tenant, group location/ownership and provider registration, then runs ARM
validate and what-if for the Static foundation only. It never writes Azure
resources. Missing group, permissions or unsupported changes fail the check.
Source publication does not run Azure preflight.

The existing Static Demo provisioning/deployment definitions are now on
`main`, following the user's explicit direct-publication authorization.
Historical local branches were consolidated without replacing current source.
Passing source CI is not deployment approval; the `dev` protection and OIDC
gates still apply before any workload workflow can run.

Local compile without a cloud session or writes:

```bash
bash -n scripts/azure-static.sh
./scripts/azure-static.sh compile
```

## GitHub-first release gates

1. Publish reviewed source to the authorized repository.
2. Observe CI on the exact release commit on `main`; use pull requests for
   follow-up changes. Once supported, verify required human review and a
   `main`-only allowlist on `dev` before enabling Azure trust. Disable admin
   bypass and use an eligible human reviewer for each release.
3. Authorize dedicated Entra OIDC bootstrap; no permanent client secret.
4. Retain the adopted Sweden target; approve workload inventory, the Sweden
   estimate and bootstrap roles.
   Configure non-secret `dev` variables `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`,
   `AZURE_SUBSCRIPTION_ID`, `AZURE_ENV_NAME=aurora-dev`,
   `AZURE_LOCATION=swedencentral`, `AZURE_RESOURCE_GROUP=rg-aurora-dev`, `AURORA_OWNER`, and
   `AURORA_DEPLOYMENT_PROFILE=static-demo`. Stop if GitHub cannot enforce the
   required review.
5. Run read-only preflight. Compare its preview with the recorded approval.
6. Only after approval, set `AURORA_STATIC_APPROVAL` in the protected
   environment. Dispatch [Provision Azure](../.github/workflows/provision-azure.yml)
   from `main` with that specific change reference. Review the scoped pull and
   push role assignments on the new registry separately and grant the
   release identity permission to attach only the dedicated pull identity.
7. Approve public HTTPS for synthetic data explicitly before setting
   `AURORA_PUBLIC_STATIC_INGRESS=approved`. Dispatch
   [Deploy App](../.github/workflows/deploy-app.yml) from `main` with the same
   approval reference. It checks the source commit, smokes the local
   container on the runner, pushes it and deploys an ACR digest after ARM
   validation and preview. The workflow uploads the sanitized release
   manifest only after HTTPS health, deep links, browser journeys and the
   real host API 503 pass. This does not claim cloud agent capabilities.

The workflows are manual and serialized. No automatic release on merge,
cross-tenant configuration or deletes are enabled. A routine app-only release
to the unchanged, approved foundation needs only the `Deploy App` review;
do not rerun foundation provisioning for a frontend-only update. Build,
rollout and smoke tests run automatically after approval. Retain the release
manifest and keep its immutable image in ACR. If a later release fails,
do not publish its URL as verified. Restore the last healthy source via a
reviewed revert and redeploy through the same protected workflow; an
exact-digest rollback needs its own approved operation and smoke checks.

### Recover a timed-out foundation run

A cancelled or timed-out runner does not cancel ARM. Check the named
`aurora-static-foundation` deployment and its operation states with
`az deployment group show` and `az deployment operation group list` in the
approved resource group. Verify the registry, managed environment and identity
separately. Do not rerun or delete resources just to clear a GitHub error.

The foundation job reports ARM operation progress every 30 seconds, stops on
terminal failure or `Forbidden`, and ends its wait after 45 minutes (the job
allows 60 minutes). A retry finding the named deployment active monitors it
without submitting a new one. On `Succeeded`, verify the outputs and move on.
If the ARM record is terminally failed or cancelled, recheck What-If and use
the protected incremental workflow against the same resource names. A frozen
orchestration can be cancelled by an administrator only after confirming the
underlying operations are no longer changing resources; cancellation does
not roll back resources already created.

## Future deployment commands (GitHub runner only, not yet enabled)

Use official `Azure/setup-azd`, `azure/login` OIDC and `microsoft.foundry`
extension. `azd provision --no-prompt` / `azd deploy --no-prompt` run only inside
approved GitHub jobs against one coherent Bicep/azd project. Choose actual model,
hosted protocol and supported template after regional verification.
Never generate a guessed hosted-agent manifest.

Use commit-SHA images, deployment concurrency, migration job serialization,
empty-only seed, health and isolated real-inference smoke tests. Roll back
Container Apps to last healthy image; forward-fix migrations unless a tested
reversible migration and backup restore plan exist. Never auto-reset data.
Manual teardown requires typed confirmation, ownership inventory and protected
approval; do not create an unsafe deletion workflow before ownership exists.
