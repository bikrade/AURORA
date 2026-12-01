# Deployment and local operations

## Current boundary

No Azure provisioning or application deployment has occurred. No GitHub remote
has been authorized. Existing interactive GitHub/Azure authentication is not
proof of GitHub Actions OIDC. Never change shared resources.

Read-only discovery on 2026-12-01: workspace was empty; Azure CLI authenticated;
active subscription `MCAPS-Hybrid-Bikramjit`. No AURORA resource groups or
Cognitive Services accounts returned in that subscription. Foundry Toolkit has
no selected project. `azd` is missing locally; the required Foundry dependency
check exits with that explicit error. Python 3.13 and Docker CLI are available.
No model name, hosted region, quota, pricing or cloud access is verified.

## Browser-only demo (recommended)

Use Node.js 24 and npm 11:

```bash
cd frontend
npm ci
npm run dev
```

Open http://127.0.0.1:5173 and choose **Launch Simulation**. No Python, backend,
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

1. Launch Simulation -> Choose a Scenario -> Run Simulation on a scenario card.
2. Observe the four scripted roles, market exposure and supplier trade-offs.
3. If prompted, Review Approval -> Approve -> confirm -> View Incident & Evidence.
4. Execute Purchase -> confirm -> Simulate Goods Received -> confirm.
5. Inspect recovery, inventory and the recorded simulated purchase.

Choose supplier disruption for executive approval, promotion demand surge for
manager approval or warehouse stock discrepancy to show a purchase within the
autonomous policy limit. That last path needs no separate approval; the presenter
still triggers the simulated purchase and receipt. Connected mode provides
only the supplier-disruption rehearsal.

Use Executive Overview to explain the four steps and review live demo progress.
**Estimated sales protected** compares the expected sales loss after a purchase
with taking no action. It changes only after execution, not on proposal or
approval. The **Business baseline** is separate and does not change with a
scenario purchase or receipt.

The source ribbon remains visible. Refresh asks for the source again while
retaining simulation records for that browser origin. Reset deletes only the
`aurora-simulation-v1` key, never connected data. The simulator can inject a
visible tool failure; disable it or reset before running a new scenario.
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

Select **Connect to Backend** at launch. Development and preview proxy `/api`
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

Use `python -m aurora.seed --reset --confirm AURORA_LOCAL_RESET` only for the
isolated local SQLite database. Reset is never part of routine deployment.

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

Azure can host this same standalone frontend container on Container Apps.
The simulation-only inventory is frontend hosting plus an approved image
delivery path; Foundry, SQL, Service Bus, a worker and backend API are unnecessary
for it. Retain the startup choice. Configure ingress access controls before
sharing; do not attach the loopback development identity to cloud ingress.

**Not deployed:** no Azure resource, billable service, remote repository or OIDC
identity has been created. The local Docker daemon is unavailable, so the image
has not been built/run here. CI includes a real container build and checks for
frontend health, SPA deep links and the default API failure, but that job has
not run remotely. The production static frontend has passed browser tests.
Cloud hosting still requires explicit inventory/region/cost approval and the
usual deployment validation. No infrastructure templates or pretend deployment
workflow are supplied before that approval.

## Prepared CI and read-only preflight

`ci.yml` runs frontend lint/unit tests, production browser-only tests, runtime
dependency audit, container checks, backend Ruff/format/mypy/pytest and connected
browser tests. It uploads the portable frontend build. Action versions are pinned
to verified official commit SHAs. Workflow syntax passed actionlint locally.

`azure-preflight.yml` is manual, protected by the `dev` environment and uses
OIDC. It requires all five non-secret Azure variables it consumes before login,
then reads the selected subscription/region and intended resource-group/AI
inventory. It cannot provision. This is an identity/inventory check, **not**
proof of model quota, pricing, infrastructure correctness or deployment readiness.
Those checks remain separate release gates. Neither workflow has run remotely.

## GitHub-first release gates

1. Owner explicitly approves private repository creation and account.
2. Push feature branch, create PR and observe CI. Configure `dev` environment.
3. Authorize dedicated Entra OIDC bootstrap; no permanent client secret.
4. Configure non-secret environment variables AZURE_CLIENT_ID, AZURE_TENANT_ID,
   AZURE_SUBSCRIPTION_ID, AZURE_ENV_NAME, AZURE_LOCATION, AZURE_RESOURCE_GROUP.
5. Run read-only `azure-preflight.yml`; validate region/model/quota/cost and
   existing resources. OIDC federation subject is `repo:OWNER/REPO:environment:dev`.
6. Approve exact initial inventory, subscription, Southeast Asia region, monthly
   estimate and separate privileged role-assignment bootstrap.
7. Finalize Bicep and official hosted-agent manifest; compile/lint/what-if.
8. Enable protected GitHub deployment only when cloud auth and all gates pass.

Proposed inventory: Foundry account/project/model/hosted app; ACR; Container Apps
environment + frontend/API/worker; SQL server/database; Service Bus Standard +
3 topics/subscriptions; Log Analytics/Application Insights; managed identities.
Storage/Key Vault only when needed. Reuse none until ownership/suitability is
verified. USD 150 budget alert is not a spend cap. Regional prices are unverified;
do not present an invented estimate as authorization evidence.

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
