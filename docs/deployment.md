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

## Isolated Connected release

Connected uses `rg-aurora-connected`, the protected `connected` GitHub
environment, separate Container Apps/registry/identities/SQL and a separate
HTTPS origin. The original `dev` environment, deployer and all Static Demo
resources are untouched. Only the existing Foundry **account** is reused;
the planned project and regional model are distinctly named child resources.
Do not grant roles to the Static Demo identity or use it for Connected.

1. Compare live Simulation with `.venv/bin/python -m connected.preserve_simulation --live`.
   It checks the original Azure app, routing, environment, commit, image and
   public bytes without writes. The Connected workflow needs no Static Azure
   permission: it checks those public fingerprints and runs the frozen browser
   suite before and after a rollout. Run the authenticated ARM comparison
   independently before approval and again afterwards, including after failure.
   Stop if any mismatch is found.
2. Keep the existing Entra and GitHub bootstrap narrow: `connected` requires
   `bikrade`, forbids admin bypass, permits only `main`, and federates only
   the immutable repository subject with `:environment:connected`. The
   isolated deployment identity cannot assign Azure roles or delete resources.
   Read the [verified inventory and current gate](progress.md#connected-isolation-and-release-work-2026-12-02-in-progress).
3. Use a reviewed, merged PR and exact-commit
   [Connected CI](../.github/workflows/connected-ci.yml). The owner submits
   a GitHub **Files changed → Review changes** review on the exact head.
   When the owner is also the PR author, GitHub does not allow self-approval:
   use **Comment** as a review with the single line
   `Reviewed Connected release source: <full PR head SHA>`, then merge as
   the owner. A general PR comment, a bot, a different commit or a later
   requested change does not count. The protected job still requires separate
   human approval. If GitHub will not accept a missing review on an already
   merged PR, review the successor PR before merging and dispatch from its
   exact CI-verified merge instead. Do not edit away or impersonate the review.
   Before dispatching, run the read-only
   `python -m connected.azure source-check --commit <full-merge-sha>`.
   The foundation workflow also checks source review and CI before requesting
   environment approval, then rechecks them inside the protected job.
   The [first attempt](https://github.com/bikrade/AURORA/actions/runs/46877225973)
   was approved for the environment but lacked the source review; no ARM
   deployment was submitted.
   Then dispatch
   [Provision Connected Core foundation](../.github/workflows/connected-provision.yml)
   from `main` with the reviewed change reference. The owner approves the
   GitHub environment job. The runner checks source/CI, pricing, ARM validate
   and What-If before incremental deployment. Its receipt is **foundation
   only**, not a Connected URL, runtime acceptance or authority to seed data.
4. If a foundation job times out, inspect `aurora-connected-foundation-<sha12>`
   and its ARM operations. Retry the same reviewed commit to monitor an active
   deployment without submitting it again. Stop on unknown ownership,
   authorization failure, another active root deployment or a change outside
   the separate scope. No local deploy as a workaround.
   If a provider rejects only part of the foundation, inspect the failed
   nested operations and wait for the full rollout to finish. Revalidate
   and preview the reviewed fix against the partial inventory. The retry
   must use the same resource names and preserve existing owned resources.
   Keep Basic ACR on its default public networking with managed-identity
   authentication; explicit public access in the pinned module emits a
   Premium-only network rule. SQL S0 (Standard, 10 DTUs) uses the included
   250 GiB maximum (`268435456000` bytes) and retains Entra-only access,
   Private Link and local backups.
   Verify `Microsoft.AlertsManagement` is `Registered` in the approved
   subscription before retry. The deployer needs both
   `Microsoft.Sql/locations/connectionPoliciesAzureAsyncOperation/read` and
   `Microsoft.Sql/locations/connectionPoliciesOperationResults/read` to
   observe the SQL connection-policy operation in `rg-aurora-connected`.
   Plan the role repair with `python -m connected.bootstrap --sql-poll-read`;
   use `--apply-approved-bootstrap` only after review and approval of that
   exact scoped reads. It refuses role drift and changes no assignments,
   write privileges, or scopes. A partial-rollout preview permits tagless
   children only at known foundation paths with verified parent ownership.
5. After foundation succeeds, plan the exact post-foundation scopes with
   `python -m connected.grants --foundation-commit <foundation-merge-sha> --prepare-foundry`.
   Review that plan, then add `--apply-approved-bootstrap` in an authorized
   Azure admin session for the already approved isolated bootstrap. Dispatch
   the protected [Foundry child workflow](../.github/workflows/connected-foundry.yml);
   it validates/previews Bicep and can create only the two exact children
   on the adopted account. No deployment-write grant is needed or given
   in the Static resource group. Once the children are verified, replace
   `--prepare-foundry` with `--include-foundry` to plan and apply permanent
   scopes and retire only the two temporary setup role assignments.
   The deployer needs `AcrPush` on the Connected registry and the exact
   project-scoped permission to publish hosted versions; the pull identity
   and child project identity need pull on that registry only. The worker
   needs Service Bus send/receive on the specified topics/subscriptions,
   Durable Task Data Contributor on the task hub, and Foundry Agent Consumer
   scoped to the new child project, reserved for the four workloads.
   The protected candidate uses the project-scoped publisher role to create
   or verify the [managed-identity trace connection](https://learn.microsoft.com/en-us/azure/foundry/observability/how-to/trace-ingestion-entra-authentication)
   from the Connected project to `appi-aurora-connected` before publishing
   hosted versions. It refuses to overwrite a different App Insights
   connection, use key-based ingestion, or share the connection. Verify
   Monitoring Metrics Publisher at that Insights
   component for the project and each platform-created hosting identity
   before claiming trace ingestion. Keep the existing Kimi, project and
   monitoring configuration unchanged.
   The role containers run bounded native inference against the approved
   model and do not have SQL access. Validate real published endpoints and
   version identities; no local inference substitution.
6. Initialize only the pre-approved empty `aurora-connected` Entra-only database
   using the migration identity inside the Connected virtual network and a
   protected, serialized job. `aurora.connected.initialize` checks scope and
   provenance, holds a SQL application lock, migrates, seeds and creates exact
   DB users. It refuses unmarked nonempty data. Never use reset or apply
   migrations to shared data.

The [first-candidate workflow](../.github/workflows/connected-candidate.yml)
uses one dispatch of the reviewed, exact-CI-passing `main` commit and one
`connected` deployment approval. The unprivileged precheck verifies the
source review, exact CI and original Simulation before asking for approval.
After approval, the same run publishes immutable images and hosted versions,
initializes the isolated database, and deploys the separate app. It
refuses to overwrite an existing activation or retry unknown SQL jobs.
It then verifies the serving revisions, artifact metadata, anonymous API
401, and real HTTPS browser journeys (theme, mobile and keyboard). The
run summary shows the verified URL only after those checks and the second
Simulation check succeed. Only interrupted Simulation downloads are retried;
a complete response with a different hash still stops the rollout. This
candidate evidence is **not** signed-in Retail acceptance or a verified release.

For the [known first-candidate job template failure](https://github.com/bikrade/AURORA/actions/runs/46912601606),
the recovery uses the same protected candidate workflow with
`recover_prior_run=46912601606`. It requires the exact failed reviewed and
approved run, both successful Simulation checks, the recorded pre-migration
CPU template failure, and no existing app or job. The corrected template
uses the native jobs resource schema so Azure receives numeric CPU sizes;
the CPU and memory limits do not change. Recovery preserves the four previously
created versions, publishes and pins a new verified build on the same
four agent names, and never starts another migration if one already ran.
If a later operation has an uncertain outcome, reconcile it before any
retry; this recovery does not cover it.

For the [SQL migration failure](https://github.com/bikrade/AURORA/actions/runs/47639914703),
dispatch the reviewed successor with `recover_prior_run=47639914703` and the
original successful foundation commit. Both known failed executions and their
immutable images must match reviewed rollout evidence; the owned jobs must
match the last failed candidate, with no verification execution or Connected
app. The isolated registry still needs ARM-audience authentication for
[managed-identity image pulls](https://learn.microsoft.com/azure/container-apps/managed-identity-image-pull).
No registry admin access, credentials or RBAC changes are needed.

Recovery updates only the two owned jobs. Under its SQL lock, the initializer
refuses an existing schema or seed marker and uses one transaction for
migrations, seed data and contained users. The initializer binds the three
contained users to managed identity client IDs, not Entra object IDs. The
reviewed source must first pass CI on disposable SQL Server using the same
migration, seed, rollback and retry code; SQLite alone cannot cover SQL Server
migration behavior. That check does not establish Azure Entra connectivity.
If a new failure occurs, collect logs for the exact execution with
`az containerapp job logs show --container migrate --execution <execution>`
before the replica is cleaned up. Reconcile it rather than dispatching again.
Only real HTTPS smoke can establish a serving candidate.

#### Recover a missing frozen Simulation app before the Connected retry

Connected's original Simulation interlock must remain enabled. If Azure
reports the original app missing while its registry, environment and original
image still exist, dispatch [Restore frozen Static Demo](../.github/workflows/restore-static-baseline.yml)
from exact-owner-reviewed, CI-passing `main`. Approve the separate `dev` job.
It refuses an existing app and requires ARM What-If to show only the original
app create. It reuses the original revision suffix, image digest, source
commit, identity and origin, then checks the unchanged public fingerprints
and original browser suite. Do not retry Connected until restoration passes.

After the candidate is verified, use `python -m connected.demo_access` with
the candidate receipt and two distinct approved Entra Member object IDs.
It previews the exact SPA redirect and direct app assignments. Its explicit
`--apply-approved-test-access` mode configures only the owned applications.
No guest, customer, group, privileged directory role or credential is created.

For signed-in browser proof, run the manual acceptance harness from
`connected/web` with the candidate's actual `candidate-activation.json`:

```bash
AURORA_MANUAL_RETAIL_ACCEPTANCE=1 \
  AURORA_CLOUD_ACTIVATION_FILE=/absolute/path/to/candidate-activation.json \
  npx playwright test --config playwright.acceptance.config.ts
```

It verifies the exact immutable build and serving revision first, then opens
two independent local browser contexts. Two approved internal humans sign in,
create the two synthetic L3 cases, and issue all approval, denial and receipt
actions themselves. No CI secret, credential fixture, token export, recorded
browser session, screenshot or trace is used. Use the resulting approved and
rejected incident IDs to run SQL release acceptance. Do not rerun after an
uncertain transaction until its original event or order has been reconciled.
To exercise restart at the approval pause, use the protected
[worker restart workflow](../.github/workflows/connected-restart-check.yml)
from reviewed source **included in the candidate build**. Submit the activation
run, incident ID and pending approval ID shown by the acceptance harness.
Keep that approval undecided until the exercise succeeds. It takes a SQL
write fence only if the exact L3 proposal is pending with at least eight
minutes before expiry, no order, all four executions, and no unrelated
active incident or undelivered outbox event. It then verifies a replacement
process on the **same Connected worker revision** and the same SQL checkpoint
before reopening writes. If the run is interrupted after the fence, keep its
operation ID and inspect the reconciliation artifact; do not retry an uncertain
restart or force the gate open. Use the same incident for subsequent human
approval and receipt; check purchase and reservation separately in SQL.
Neither browser nor restart observations establish Azure SQL concurrency or
an Azure rollback.

The `aurora.connected.acceptance` job checks two real L3 incident
IDs from the same commit: human approval plus one received order and exact
budget accounting, and rejection with no order. It checks all four hosted
execution results/tool evidence plus SQL broker receipts. It does not replace
real Entra browser, Azure SQL concurrency, pause/restart, dependency failure,
telemetry or rollback acceptance. The protected
[release publication workflow](../.github/workflows/connected-publish.yml)
requires a successful candidate workflow with both Simulation checks and live
browser smoke, re-verifies current Azure metadata, and passes the two actual
post-activation incident IDs to the SQL job. The row is inserted only after
the evidence is validated. It binds the build ID, serving revision, three
app image digests, ARM timestamp and successful candidate run. This records
the verified release activation, not full architecture readiness.
No verified Connected release row exists yet.
For a supported rollback between verified immutable builds, use the protected
[rollback workflow](../.github/workflows/connected-rollback.yml) with the
currently serving activation run and the target's successful publication run.
It verifies both artifacts against Azure/SQL, pauses writes in SQL only if
all work is drained, selects the four previous hosted role versions and
reactivates the prior image digests as new revisions. Do not reverse schema
or reset data. If a step fails after writes pause, preserve the operation ID
and inspect the exact ARM, Foundry and SQL job evidence; do not unlock or
retry as a different operation until the serving versions are reconciled.
Re-run actual signed-in acceptance and publication with `activation_kind=rollback`.
That keeps the old build ID but records the new verified activation run and
ARM deployment time. No Azure rollback has been executed.

Presenter access remains unavailable until release and role assignments pass.
Use the **unchanged public Simulation** today. When Connected passes, present
the release badge, authenticate with assigned Entra access, run Supplier
Disruption at L3, inspect the recorded role/tool evidence, use a separate
approver, and demonstrate exactly one authorization/purchase and a separate
goods receipt. Explicit Simulation failover transfers no transaction or data.

### Connected spending alert

After foundation deployment, review the additional group-only alert grant
using `python -m connected.grants --foundation-commit <foundation-merge-sha> --enable-budget`.
Use `--apply-approved-bootstrap` only for the approved role. Set
`AURORA_BUDGET_ALERT_CONTACT` as a secret in the protected `connected`
environment to the explicitly intended internal recipient; never put the
address in a workflow input, commit, receipt or console log.

Dispatch [Configure isolated Connected spending alerts](../.github/workflows/connected-budget.yml)
from exact CI-verified, human-reviewed `main` and approve its `connected`
job. It reads billing currency, checks Azure validate/What-If, and refuses
unproven USD or changes to any existing budget. If Azure throttles the billing
query or returns no group usage yet, wait for trustworthy billing evidence
rather than forcing a USD amount. Confirm the observed thresholds are
50/80/100% actual and 100% forecast. Configuration is not proof of alert
delivery. Do not induce charges just to test email.

The alert only covers `rg-aurora-connected`; it excludes charges attributed
to the adopted Foundry account and does not enforce a cap. No alert has been
deployed or sent.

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
