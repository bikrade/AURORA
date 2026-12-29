# Implementation progress

## Current milestone

The [AURORA 2.0 modernization](aurora-2.0-modernization.md) builds on the
verified 1.x handover. The landing page, Connected Readiness, three incident
views and six-act briefing now ship alongside the independent dual-mode demo.
The [Architecture Gallery](architecture-gallery.md) and
[EBC presentation](ebc-presentation-guide.md) open with the approved AURORA
2.0 Platform Overview, followed by the ten unchanged reference diagrams.
The website opens in light theme by default.
The [public Static Demo](https://ca-aurora-static.blackriver-9f70cae0.swedencentral.azurecontainerapps.io)
is verified. Connected Core, cloud autonomous operation and hosted agents
remain separate, incomplete milestones.

## Connected scenario parity (2026-12-29)

The separate Connected Experience now serves all six industries and 18
scenarios at L1–L4 (see
[ADR-011](decisions/ADR-011-connected-scenario-parity.md)). Each incident view
shows persisted Azure SQL, Service Bus, Durable Task, Foundry, policy and order
evidence. Local results: 256 Python tests passed (1 SQL Server test skipped
without a local server), including 72 parity cases against the Simulation; Ruff,
strict mypy, the SQLite migration round trip, web lint/typecheck, 81 unit and 31
browser tests passed. **Not yet deployed or accepted on Azure.**

## Connected release recheck (2026-12-29)

Live ARM returned no Connected apps, the same two known failed migration
executions and no verification executions. GitHub CI passed the merged SQL
fix in #14, but GitHub has no exact-head owner review for it and no subsequent
Connected rollout. All approved Sweden Central Core list rates were rechecked
and the 1,000-demo estimate remains USD 464.51.

The public Simulation app was deleted on 2026-12-17, as recorded by Azure
Activity Log. Its original managed environment, domain and immutable image
remain. The Connected preservation gate consequently cannot pass. The separate
`dev` recovery workflow restores only the missing original app; existing
Simulation source, baseline fingerprints and Connected approval gates are
unchanged. Live ARM validation and What-If found exactly that single app
create; the original pull identity still has registry-scoped AcrPull and the
registry still allows ARM tokens. No Azure writes were made during this recheck.

## Connected first-candidate recovery (2026-12-06)

The [protected rollout](https://github.com/bikrade/AURORA/actions/runs/46917935701)
created both jobs, but Azure reports the only initialization execution
(`job-aurora-connected-migrate-1hsuha3`) as `Failed`. The verification job
never ran, and ARM lists no Connected apps. Both Simulation preservation jobs
passed. No historical replica or console logs were available to confirm the
exact runtime error.

The dedicated registry had ARM-audience authentication disabled, contrary to
the documented Container Apps requirement for managed-identity image pulls.
Azure SQL metrics nevertheless recorded a successful connection in the first
failure window; missing logs prevent attributing that failure to the registry.
The recovery enables the documented setting only on that registry, verifies
the failed execution and refuses to initialize anything other than an empty
database. It also binds the SQL users to their managed identities' client IDs.

Local checks passed: 180 Python tests, Ruff, mypy, SQLite migration round trip,
the Connected web build and 81 web unit tests. Read-only Azure validation and
What-If proposed only two owned job updates and three Connected app creates.
The two retained versions for each Foundry role are active. The original
Simulation still matches its ARM revision, image and HTTPS content fingerprints.
No Azure changes were applied during this recovery check.

### Second initialization failure and SQL Server validation

[Run 47639914703](https://github.com/bikrade/AURORA/actions/runs/47639914703)
enabled the registry policy. Container Apps events confirmed a successful
managed-identity image pull. The new job connected to Azure SQL, acquired the
initializer lock, then its console reported `NotImplementedError` in Alembic
revision `453aad8f18a9`: SQLAlchemy's MSSQL dialect does not implement
`get_unique_constraints`. This is separate from the registry prerequisite.
The workflow stopped before seeding or deploying an app.

The migration now finds the exact server-named `purchase_orders.proposal_id`
constraint through SQL Server's catalog and replaces it with a filtered unique
index, allowing multiple seed orders without proposals. Connected CI runs the
same SQL migration and first-seed code against disposable SQL Server, then
verifies rollback and retry, both seed counts and the filtered index. Recovery
requires both verified failed execution records and refuses any unexpected
history or nonempty database. No third Azure execution has run.

## Connected isolation and release work (2026-12-02, in progress)

**Progress estimate: 69% overall; 94% of the first Retail Core release.**
These are engineering milestone estimates, not runtime readiness. Audit and
local implementation have advanced; verified Connected cloud coverage is
still **0 of 18 scenarios**. The owner merged
[PR #4](https://github.com/bikrade/AURORA/pull/4) into `main` at
`d6988a08ff69eb1c94f9826de1a22e63fbf92810`. Its reviewed-source head is
`e616e14424fe2e566738073f585e0b41b1fa8758`; GitHub does not yet show the
required owner review record for that SHA. The
[preceding PR CI](https://github.com/bikrade/AURORA/actions/runs/46870511009)
passed including all three container entrypoints; the parallel branch run
found a timing-dependent polling test. Corrected it and observed **10/10**
consecutive local browser runs on the affected case. The latest exact SHA
passed [Connected PR CI](https://github.com/bikrade/AURORA/actions/runs/46871585415),
[Connected branch CI](https://github.com/bikrade/AURORA/actions/runs/46871577149),
and [existing AURORA CI](https://github.com/bikrade/AURORA/actions/runs/46871585439).
All ten checks were green, and [exact main CI](https://github.com/bikrade/AURORA/actions/runs/46876385643)
also passed. In [foundation run 46877225973](https://github.com/bikrade/AURORA/actions/runs/46877225973)
`bikrade` approved the `connected` environment and Azure OIDC login succeeded.
The [provision job](https://github.com/bikrade/AURORA/actions/runs/46877225973/job/143448532723)
rejected the missing exact-head owner review **before submitting an ARM
deployment**. Public fingerprints matched and all 34 original browser tests
passed both before and after the attempt. A separate live ARM check confirmed
the original serving Simulation revision and digest. Connected still had
zero ARM deployments, six bootstrap identities and no Connected HTTPS origin.

[PR #5](https://github.com/bikrade/AURORA/pull/5) contains the separate
runtime release work. All ten checks passed at `2714b5f`, including
[Connected CI](https://github.com/bikrade/AURORA/actions/runs/46878152147)
and [existing AURORA CI](https://github.com/bikrade/AURORA/actions/runs/46878152259).
GitHub recorded the exact-head review and merge by `bikrade` at
`7b6d706fb4cb10e752ec56e41d5b649b62c2e77b`.
[Its CI](https://github.com/bikrade/AURORA/actions/runs/46884938165)
was superseded by [PR #7](https://github.com/bikrade/AURORA/pull/7), which
landed the acceptance, restart, spending alert and early source check on
`main`. [Exact main CI](https://github.com/bikrade/AURORA/actions/runs/46885630673)
passed at `92c12eca1b3fb09cef9f9204b3fa24eaa8c068f1`, and the read-only
source check accepted the [owner review](https://github.com/bikrade/AURORA/pull/7#pullrequestreview-6151196021).
ARM validation passed; What-If found 25 creates and six ignored identities
within the isolated group, with no modifications or deletions. The live
Simulation fingerprint matched and Connected still had no ARM deployments.
[Foundation retry 46887262085](https://github.com/bikrade/AURORA/actions/runs/46887262085)
passed the workflow source gate, public Simulation fingerprints and all 34
live browser tests. The owner approved `connected` and OIDC login succeeded.
ARM created resources in the isolated group but reported two nested failures:
`NetworkRuleNotSupported` on Basic ACR and `InvalidMaxSizeTierCombination`
on the SQL S0 database. ARM also reported separate authorization failures
reading the SQL connection-policy operation status and its result, both
within the Connected resource group. The root deployment reached `Failed`
with no active ARM deployments. No app or seed job ran. A live ARM and
HTTPS check during provisioning still matched the frozen Simulation.
The merged source also passed 149 local Python tests, Ruff, strict mypy and
Connected workflow actionlint.

The foundation fix omits the ACR AVM input that generated the unsupported
network rule and explicitly selects the requested 250 GiB
(`268435456000` bytes) for SQL S0. The live Sweden Central SQL capability
list returned 250 GiB as the included default for Standard S0 (10 DTUs).
It adds a plan and explicit apply step for both exact group-scoped SQL
reads and checks Alerts Management registration before the retry. The
retry checks the ownership of previously created provider children that
cannot carry tags via their exact owned parents.
ARM validation and the recovery What-If passed against this partial
inventory: two creates, 13 owned modifications, and no deletions. The
resolved template omitted the invalid network rule and used 250 GiB for
SQL S0 with local backups. Basic ACR has no deployed network ACL to remove.
Azure reports `Microsoft.AlertsManagement` as `Registered`. On explicit
owner instruction, both SQL reads were added and verified on the existing
group-scoped role, assigned only to the Connected GitHub identity. No
other action, role assignment or scope changed. All 158 local Python tests,
Ruff and strict mypy passed. The failed run passed all 34 original browser
tests both before and after ARM; live Simulation also matched the revision,
image and HTTPS baseline before and after the role repair.

[PR #8](https://github.com/bikrade/AURORA/pull/8) has the exact owner review
and merged at `19108433c09fdf4b43fad13c692e68e4e9a1076d`.
[CI on that exact commit](https://github.com/bikrade/AURORA/actions/runs/46893699508)
passed. [Foundation retry 46894877385](https://github.com/bikrade/AURORA/actions/runs/46894877385)
succeeded after a new human `connected` approval and fresh Azure OIDC login.
ARM recorded `Succeeded` at 13:54:45 UTC with no active deployment left.
Live checks confirmed the owned Basic registry (no admin or anonymous
pull), SQL Standard S0 online at 10 DTUs and `268435456000` bytes with local
backup redundancy, SQL public access disabled, Entra-only authentication
and an approved private endpoint. The workflow uploaded its exact-commit
foundation receipt. All 34 original browser tests passed both before and
after the rollout, and live ARM and HTTPS fingerprints still matched
Simulation. The Container Apps environment does not serve a Connected app
yet. No SQL seed, inference, or signed-in acceptance has run.

The scoped post-foundation role plan was applied and all 13 bindings were
read back from Azure. It includes temporary setup on the adopted Foundry
account and ARM preview only on its group, with no group deployment-write
grant. The existing Kimi deployment and public Simulation still matched.
[Protected Foundry run 46898593772](https://github.com/bikrade/AURORA/actions/runs/46898593772)
completed after separate approval and OIDC login. Azure confirmed the
`aurora-connected` child project and `aurora-connected-reasoning`:
`gpt-4.1-mini` version `2025-04-14`, regional Standard, capacity 50.
The existing Kimi deployment remained `Succeeded`. The original Simulation
public fingerprints and all 34 browser cases passed before and after the
Foundry rollout; its ARM revision and digest also matched independently.
Both temporary Foundry setup assignments were removed and their absence
verified. No hosted versions, inference, or application deployment have run.

The child project initially had no App Insights connection. The candidate
follow-up can create or verify only its managed-identity connection to the
owned `appi-aurora-connected` component. It refuses to modify a different
connection, share it, or use key authentication. Local verification passed
162 Python tests, Ruff, strict mypy and the frozen-source check. The link
and traces remain unverified until the protected candidate runs.

[PR #9](https://github.com/bikrade/AURORA/pull/9) merged two Playwright
workers for isolated Connected validation only. The 30-case browser phase
took 14.7 and 16.0 seconds on one-worker GitHub baselines versus
[14.5 seconds on the branch](https://github.com/bikrade/AURORA/actions/runs/46896316931/job/143513558503)
and [13.6 seconds on the PR](https://github.com/bikrade/AURORA/actions/runs/46896331273/job/143513611535)
with two workers. All 30 cases passed in each run, no retries, and all ten
PR checks passed. Four shards are not justified for this duration.
Simulation CI, local defaults, required checks and serialized Azure jobs
stay unchanged.

[PR #10](https://github.com/bikrade/AURORA/pull/10) was reviewed and merged
with the protected Insights link. A later read-only grant preview stopped
before any writes because a Simulation asset download was incomplete:
the Python client received 982,026 of 1,033,948 advertised bytes, and curl
independently reported a truncated HTTP/1.1 response. Complete downloads
matched the frozen SHA-256, revision and image. The Connected interlock
now retries interrupted downloads at most twice and still rejects a
complete response with different bytes. All 165 local Python tests, Ruff,
strict mypy, actionlint, the live read-only grant preview and the full
Simulation fingerprint check passed. The single protected candidate
run checks source before the human approval, then performs the automated
build, seed, deployment and HTTPS verification. It reports the URL only
when Connected smoke and both preservation checks pass. No signed-in
acceptance or rollback is implied by candidate success.

[The first approved candidate](https://github.com/bikrade/AURORA/actions/runs/46912601606)
published all three immutable images and linked the Connected project to
its Entra-only Insights component. Azure reported all four hosted versions
active from `gha-46912601606-1` at
`66db1bf88dc3faea64bc738077c8a94bc164deef`. The next ARM operation failed:
the pinned Container Apps jobs module expected string CPU sizes, but the
two job templates passed numbers. Azure listed no Connected job or app and
no migration ran. The module also forwarded strings unchanged, so the
recovery uses native jobs resources with the same numeric CPU allocation.
It preserves those four hosted versions and permits only a new
reviewed build with the prior failure and preservation evidence checked.
All 34 original browser tests passed before and after the failed run,
and independent ARM and HTTPS checks still matched Simulation. Read-only
ARM validation and What-If passed with the prior real images and roles:
two isolated manual-job creates with numeric CPU and three isolated app
creates. No Azure write was made during these checks. All 169 local
Python tests, Ruff, strict mypy and workflow actionlint passed.

- The supplied AURORA 2.0 diagram is the target, not a deployment claim.
  Retail Supplier Disruption is the first Connected acceptance boundary;
  the other 17 cases are implemented (ADR-011) but await Azure acceptance.
- Rechecked the public Simulation against live ARM and HTTPS. It still serves
  `ca-aurora-static--zm5tzxx`, commit
  `0584b2bc2ffe2b9e5234c6c80d8307b63cd45708`, image digest
  `sha256:da4688af239466d4366820ac65eeb9eaade557dd9256a206732ad54bae94f0a3`.
  All **34 existing Chromium tests passed against the public origin** in
  3.2 minutes. The landing screenshot was inspected. The suite exercised
  approval, denial/limits, receipt/recovery, failover, isolated browser reset,
  all industries, themes, mobile, Gallery and EBC journeys.
- Added a machine-readable frozen release baseline and a read-only
  `connected/preserve_simulation.py` interlock. Its source comparison and
  live revision/image/identity/ingress/environment/HTTPS checks passed.
  Existing frontend sources, Static Demo templates, workflows, permissions
  and deployment gates have not been changed.
- Live inventory contains the Static Demo foundation, the existing Foundry
  account/project, and existing monitoring resources. There is no Connected
  API, SQL, broker or scheduler in this group. Live subscription state is
  Enabled; the local CLI's cached Warned value is stale.
- The user explicitly requested reuse of `bd-ai-foundry-resource`. Verified
  its project endpoint and preserved its existing Kimi GlobalStandard model.
  That model is not approved as Sweden-resident inference. The regional
  catalog offers `gpt-4.1-mini` Standard and reports 5,000 unused quota units;
  availability/quota are not model deployment or inference evidence.
- `dev` still requires `bikrade`, permits only `main` and forbids admin bypass.
  Secret scanning/push protection are currently disabled, not verified
  assurance layers.
- Requested separate billable Core and scoped identity/bootstrap approval
  with current regional meters. The user was unavailable; **no explicit
  approval was received from that form**. The user subsequently explicitly
  approved cloud provisioning and scoped implementation. Proceed with
  isolated Sweden Central Core under the USD 500 estimated ceiling and
  existing Foundry reuse. That approval does not authorize changing Simulation
  or approving protected jobs as the human. A reviewed PR and actual human
  deployment approvals remain required; silence is not a GitHub approval.
- Connected's isolated frontend, artifact-bound version/history, durable
  delivery, cloud release/migration workflows and acceptance tests are in
  progress. No Connected HTTPS URL, real inference, hosted publication,
  cloud transaction, Fabric integration or full Connected readiness is claimed.
- Completed the authorized **non-billable bootstrap** in a new
  `rg-aurora-connected`: six separate GitHub, pull, API, worker, migration and
  release identities, one environment-specific immutable OIDC federation and
  an owned-group deployment role without deletion or RBAC-write authority.
  Managed Identity Operator is scoped to the five dedicated runtime/job
  identities. Provider registration was requested for required Core services.
  No registry, app, SQL, broker, scheduler or model was provisioned by bootstrap.
- `connected` is a separate GitHub environment: `main` only, human `bikrade`
  review required, no admin bypass. Only non-secret target variables were set.
  A first bootstrap attempt exposed Azure CLI's custom-role JSON name mapping;
  resumed using the exact existing role ID and corrected its display name,
  without duplicating identities/roles. Live preservation checks passed
  before and after bootstrap, including its failed attempt.
- The isolated web application is implemented under `connected/web`, without
  touching `frontend`. Executed: lint, type-check, production builds,
  **73 unit tests** and **30 Playwright tests**; responsive/theme screenshots
  were captured and inspected. Tests cover artifact-bound history, rollback
  selection, keyboard focus, outages, strict API contracts and no mutation
  replay. A rollback uses a new verified activation timestamp and deployment
  run with the older artifact's build ID. Browser fixtures and test-only auth
  are excluded from production.
  These are local results, not real Entra or cloud acceptance.
- Implemented SQL outbox leases/retries/quarantine, durable consumer receipts,
  published-role-only worker dispatch, a native Harness with trusted packaged
  skills and read-only tools, policy-version/autonomy approval binding, and
  verified-release storage/API. Four fixed-role Foundry adapters accept only
  role-scoped snapshots and use the official Invocations host. They receive
  no SQL credentials or transaction tools. The worker persists evidence after
  a successful, version-bound response. **116 Python tests passed**, including
  the hosted protocol and release guards, and **8 existing local Retail browser
  tests passed**. The SQLite schema upgrade/check/downgrade/re-upgrade, strict
  application mypy and workflow actionlint passed. The narrow Durable SDK
  import override works around an observed upstream mypy assertion.
- Single-tenant API and SPA registrations exist. Verified v2 tokens, five
  application roles, only the `access_as_user` delegated scope, preauthorized
  SPA, assignment required on both service principals, and no client passwords.
  No users/customers are assigned; configure the exact HTTPS redirect after
  deployment. These checks are not a sign-in test.
- Read-only ARM validation passed for the isolated Core foundation and the
  existing-account Foundry child template. What-If found **25 creates and six
  ignored managed identities** in the isolated group, and **two named child
  creates only** in the Foundry account. No modifications or deletions
  were proposed. SQL, Durable Task and Container Apps providers are registered.
  There has been no workload provisioning or runtime release.
- The [Sweden Core estimate](cost-estimate.md#sweden-central-connected-core)
  is USD **119.01 idle, 153.56 at 100 and 464.51 at 1,000 monthly demos**.
  It includes provisioned network/log allowances and bounded hosted compute
  and inference assumptions. It is not a quote, a hard cap or measured usage.
  The Enterprise Ecosystem is priced separately and exceeds the Core budget.
- Connected automation uses the original Simulation's public HTML and asset
  hashes plus its existing browser tests before and after deployment; it
  cannot use `dev` credentials. An authorized operator separately compares
  the original ARM revision/digest on every rollout. The recheck passed after
  initialization work; no Simulation changes were made.
- The runtime follow-up prepares a protected first-candidate workflow,
  immutable hosted role publication, a serialized in-network SQL bootstrap
  job, actual Azure revision/build checks, and a read-only SQL acceptance
  job for approval, denial, delivery, purchase, reservation and recovery.
  The candidate workflow refuses replacing an existing activation and does
  not write verified history. It still needs the protected foundation,
  approved Foundry children and post-foundation data-plane role grants.
  No candidate deployment, real cloud acceptance or rollback has been run.
- Follow-up validation passed: **123 Python tests**, strict mypy, Ruff,
  actionlint, and all four Connected Bicep templates compiled. This includes
  local replay at the approval wait and refusal on timeout, plus detection
  of a duplicate reservation or missing event receipt in test data. These
  are not Azure SQL, broker or Durable Task Scheduler acceptance. The
  public Simulation ARM/digest and HTML/asset hash checks passed again;
  three focused public browser journeys also passed after a transient HTTPS
  read timeout. No rollout occurred between the checks.
- Added the protected Foundry child workflow and phased scope reconciliation
  for the registry, broker topics/subscriptions, Durable task hub, isolated
  Insights and new Foundry project. The Foundry workflow compiles and validates
  Bicep, rejects any What-If modification/deletion and can create only the
  exact project/model children. It needs no deployment-write permission in
  the Static resource group. Revalidated with `ProviderNoRbac`: two intended
  creates only, no existing resource changes. No temporary setup grants,
  Foundry child deployment or model inference were executed.
- Added Connected-only browser smoke tests at the actual serving origin and
  protected release publication. The publisher requires a successful
  candidate run with both Simulation checks and live browser smoke, rechecks
  the artifact plus serving revision, and records release history only
  after checking two actual post-activation Retail L3 incidents in
  the dedicated SQL database. The deployment timestamp comes from ARM.
  This is release verification, not full architecture acceptance. The
  positive verification jobs remain unrun without a Connected origin.
- Added a fail-closed Entra bootstrap for the exact verified redirect and
  two distinct, explicitly approved internal operator/approver identities;
  no users or customers have been assigned. **132 Python tests**, Ruff,
  mypy and workflow actionlint passed. The Connected frontend again passed
  lint, type-check, build, **73 unit tests** and **30 local browser tests**.
  No post-activation sign-in or rollback was performed.
- Added protected immutable rollback and a SQL maintenance interlock. It
  refuses unknown or unresolved releases, drains business writes and
  unhandled events, pins all four matching hosted role versions, verifies
  the old build against its newly activated Azure revision, then reopens
  writes. Interrupted rollback leaves the gate paused for review. Release
  history retains the original artifact build and records the verified
  rollback's own run/timestamp. **135 Python tests**, migration round trip,
  strict type-check, Ruff and workflow actionlint passed. The rollback
  implementation is not evidence that an Azure rollback ran.
- Added the separate, human-operated Retail browser acceptance harness.
  It validates the deployed commit/build/revision before opening two
  independent Entra browser contexts, observes the two exact L3 transactions
  and captures only synthetic record and inference references for SQL
  acceptance. It never submits an approval or stores authentication state.
  Frontend lint, builds, **81 unit tests** and **30 local browser tests**
  passed; the config refused execution without deliberate opt-in, in CI,
  or against a Simulation receipt. No live sign-in, model call, approval,
  denial, purchase or receipt was run.
- Added a protected restart exercise for the exact serving Connected worker.
  SQL fences new writes only when a specific L3 bound approval is pending,
  no purchase exists and other active work and broker deliveries are drained.
  The fence reopens only after observing a different worker process on the
  same serving revision and the same approval checkpoint. No automated
  approval is issued. **140 Python tests**, Ruff, strict mypy and workflow
  actionlint passed, including denial of an unsafe restart and detection of a
  changed checkpoint. A local CLI invocation was refused. Azure restart and
  post-restart purchase/receipt have not run.
- Added the separate, protected **resource-group spending alert** with USD
  500 monthly amount, 50/80/100% actual thresholds and 100% forecast threshold.
  Read-only billing property returned USD. The subscription and group usage
  endpoints returned HTTP 429; the automation refuses missing or non-USD
  evidence instead of assuming currency. Budget inventory returned zero.
  Read-only ARM validate and What-If found one exact budget create and six
  ignored managed identities. **146 local Python tests** passed, including
  rejecting ambiguous billing, out-of-scope changes or recipient drift.
  No budget, role grant or notification was created. This alert excludes
  adopted-account Foundry charges and does not cap or stop spending.

### Diagram capability evidence

| Diagram layer | Evidence and remaining gate |
|---|---|
| GitHub Copilot, Actions, Bicep, OIDC, azd, Advanced Security, continuous evaluation | Static release and Connected foundation succeeded through separate human-protected OIDC workflows. `azd` is not used locally. GitHub secret scanning/push protection were disabled on inspection; CodeQL/dependency review and continuous Foundry evaluations are not verified. |
| Command Centre: six industries, 18 scenarios, four autonomy levels, EBC | All 18 are available in the independently verified Simulation and implemented in the Connected candidate (ADR-011) with local parity tests. None has Connected cloud acceptance yet. EBC is verified in Simulation, not the new Connected origin. |
| Simulation: deterministic roles, synthetic fixtures, policy/approval, all cases and offline Gallery | Public 34-test browser baseline plus ARM and content fingerprints; no shared deployment configuration or data with Connected. |
| Connected Foundry: Chief Operating, Operations, Procurement/Risk, Finance | Four fixed-role adapters, typed outputs and evidence allowlists tested offline. Hosted support and Standard model quota checked; no published versions or actual model response IDs yet. Existing GlobalStandard model is preserved. |
| Agent Framework Harness, skills, memory and planning | Native harness configured with a bounded incident session, trusted packaged skills and typed read-only functions. No arbitrary shell/filesystem/web tools or standing write authority. SQL and Durable Task own business state. Live use and hosted telemetry still require proof. |
| Foundry Models, Toolboxes, MCP, A2A and APIM AI Gateway | ARM validated proposed regional model; no inference. Toolbox version, role identities/consent, authenticated MCP/A2A and a supported gateway tier/routing policy are not yet provisioned or exercised. Roles cannot bypass deterministic business policy. |
| Agent 365, registry/lifecycle and Entra Agent ID | Tenant lookup returned enabled Agent 365, Microsoft 365 Copilot and Workload Identities SKU entries. This does not prove assignment, administrator enablement, eligible hosted identity, registration, lifecycle or telemetry. |
| Deterministic business governance | Offline policy limits, L1/L2 refusal, L3 exact approval/policy digest, expiry, retry idempotency, L4 boundary, budget and receipt tests. Azure SQL concurrency, governed purchase and restart during an actual approval pause are unverified. |
| Fabric OneLake, Mirroring, ontology, IQ, data agents, Power BI and catalog | No dedicated Sweden Fabric capacity found. The accessible existing capacity is in West US 3 and is not authorized/isolated for AURORA. SQL S0 does not support Mirroring. Need separately reviewed supported tier, Sweden capacity, item permissions, lineage, freshness and grounded answers. |
| Foundry IQ | Needs supported Search/retrieval, authorized versioned synthetic contracts and policies, and reproducible grounding evidence. Not configured. |
| Container Apps, Durable Task, Service Bus, Azure SQL | Isolated Connected foundation deployed successfully; SQL is online and the Container Apps environment, broker and task hub were created. No Connected app, broker/DTS delivery, cloud seed, managed SQL application connection, or verified rollback yet. |
| Enterprise security, governance and continuous assurance | Live SQL has Entra-only authentication, public access disabled and approved Private Link. Service Bus and telemetry resources were created. Need runtime network and trace evidence, Azure Policy checks, Purview, Defender, Sentinel, Foundry Guardrails, defensive evaluations and cost alert evidence. Provider registration alone does not prove protection. |

## Verified Static Demo release (2026-12-02)

- [Deploy App](https://github.com/bikrade/AURORA/actions/runs/46840799840)
  succeeded after human approval for `0584b2b` in Sweden Central. The ready
  revision is `ca-aurora-static--zm5tzxx`. Its image digest matches the registry
  and the GitHub release manifest.
- All 34 Chromium tests passed against the public HTTPS host, covering
  Simulation journeys, approvals, spending limits, recovery, persistence,
  isolated reset, themes, mobile layouts, the Architecture Gallery and EBC
  briefing. Independent HTTPS requests verified health, SPA deep links
  and the real Connected API refusal (503).
- Only the standalone frontend is running. It needs no database seeding
  or Azure inference. The `dev` environment still requires human review,
  allows only `main` and disallows admin bypass.

## Static Demo foundation recovery (2026-12-02)

- The owner made the repository public and enabled `bikrade` as the required
  reviewer. Verified that `dev` allows only the `main` branch and does not
  permit admin bypass.
- Bootstrapped `id-aurora-static-gha` in the adopted Sweden group. Its single
  federation trusts GitHub's immutable repository subject for `dev` only.
  The deployment role is assigned only at `rg-aurora-dev`, with no deletion,
  role assignment writes or subscription-wide role. No client secret exists.
- Configured the non-secret `dev` client ID and selected `static-demo`. The
  [protected OIDC preflight](https://github.com/bikrade/AURORA/actions/runs/46824192920)
  passed for CI-verified `1ff066d` after human review. OIDC login succeeded;
  Azure proposed three foundation creates and no modifications or deletes.
- The [foundation provisioning run](https://github.com/bikrade/AURORA/actions/runs/46825691797)
  was approved and timed out after 30 minutes. Azure created the Basic registry,
  the Consumption environment and the image-pull identity; the environment
  succeeded in under two minutes. ARM was still `Running` without outputs:
  the registry operation failed its async status read with `AuthorizationFailed`.
- Added only `Microsoft.ContainerRegistry/registries/operationStatuses/read`
  to the existing group-scoped role. No scope or write privileges changed.
  Provisioning now logs the state and per-resource result every 30 seconds,
  surfaces `Forbidden` immediately, and watches an existing active deployment
  without submitting another. The job allows 60 minutes, with a 45-minute ARM
  wait.
- The registry write succeeded, but the original ARM record remained stuck
  without outputs. Cancelled only that orchestration and verified that all
  three resources and their identifiers were unchanged. What-If found no
  creates or deletes. The [incremental retry](https://github.com/bikrade/AURORA/actions/runs/46839997876)
  passed after human approval on
  [CI-verified `0584b2b`](https://github.com/bikrade/AURORA/actions/runs/46839412936).
  ARM succeeded in about 16 seconds and published all foundation outputs.
- Verified `AcrPush` for the deployer and `AcrPull` for the runtime only on the
  Basic registry, plus Managed Identity Operator for the deployer only on the
  pull identity. The separate app release is recorded above.

## Static Demo release readiness (2026-12-02)

- Verified the adopted Sweden group and live subscription state; confirmed
  provider registration and regional quota for the Static foundation. Fixed
  the provider's rejection of the literal no-logs setting and the preflight's
  reliance on cached subscription state. Live ARM validation and What-If
  passed from the developer machine: three intended creates and five
  existing resources ignored, with none modified or deleted.
- [Sweden retail estimate](cost-estimate.md#sweden-central-static-demo):
  USD 5.00 idle and USD 14.04 at 1,000 monthly demos before free usage,
  egress, storage overages and tax. Simulation uses browser fixtures only.
- Local production build, lint, 35 frontend unit tests, 33 offline browser
  tests, 8 Connected browser tests and 98 backend tests passed. Actionlint
  and offline Bicep checks passed. CI now runs the Simulation suite against
  the standalone image; the public release must pass the same suite before
  the deployment manifest is uploaded.
- A developer Entra session read the existing Foundry deployment list
  from the local machine. This was not inference or Connected Core acceptance.
  The seed CLI now refuses Azure and enterprise databases; migrations and
  idempotent seeding were verified on disposable local synthetic data only.
- The disabled GitHub `dev` environment still lacks reviewer protection,
  a branch allowlist and an Azure client ID. No resources, credentials,
  environment approvals or deployments were changed. See the
  [release gates](deployment.md#github-first-release-gates) for the next step.

## GitHub branch cleanup (2026-12-02)

- Checked all three GitHub branches. `feat/architecture-gallery-ebc`
  (`a344349`) and `feature/aurora-2-modernization` (`28758e2`) are fully
  contained in `main` at `0731813`, with zero unmerged commits. No additional
  merge was needed.
- [PR #1](https://github.com/bikrade/AURORA/pull/1) was already merged and no
  pull requests remained open. Deleted both remote feature branches with
  exact-tip guards; GitHub now contains only `main`. Local branches were retained.
- [CI for the application revision](https://github.com/bikrade/AURORA/actions/runs/46809670875)
  passed. No application code, deployment settings or cloud approval gates changed.

## Connected Core safety foundation (2026-12-02)

- Implemented server-side Entra v2 JWT validation with fixed tenant issuer/JWKS,
  exact audience, lifetime and actual role checks. App-only tokens and forged
  identity headers cannot approve transactions; Azure never falls back to the
  development identity. API hosts/origins are explicit and fail closed.
- Added encrypted Azure SQL managed-identity connections with fresh access
  tokens per physical connection. The backend image defaults to cloud mode
  and includes Microsoft ODBC Driver 18; a new CI job builds it and checks
  process liveness and refusal of missing cloud identity configuration.
  Container validation is not a live SQL connection test.
- Added persisted connected autonomy levels: L1/L2 reject executable proposals,
  L3 always requires human approval, and L4 refuses amounts above USD 5,000
  instead of escalating. Existing manual local policy behavior is preserved.
- Implemented a bounded four-role Foundry runner with role-specific read tools,
  structured output/evidence validation, measured SDK metadata, conditional
  execution leases and completed-step reuse. Model failures produce explicit
  errors, never substitute inference. No real model call or hosted publication
  was performed.
- Ruff and format checks, strict mypy and **96 backend tests passed locally**.
  The checkpoint migration passed upgrade/check/downgrade/re-upgrade checks
  on a disposable SQLite database, and **8 connected Playwright tests passed**.
  These tests do not establish Entra, broker, telemetry or Azure SQL acceptance.
- Recorded `AURORA_OWNER=bikrade`, `AURORA_DEPLOYMENT_PROFILE=connected-core`
  and `AURORA_MONTHLY_BUDGET_USD=500` in the disabled GitHub environment.
  No federation, role assignment, new billable Azure resource or URL was created.
- Full Connected Core remains incomplete: browser sign-in, Service Bus/outbox
  delivery and consumer receipts, Durable Task orchestration, four hosted
  endpoints, telemetry/evaluations, Connected templates and cloud smoke tests
  must be implemented and verified. `/api/readiness` explicitly refuses to
  advertise the local rehearsal as cloud readiness.

## Source consolidation (2026-12-02)

- Published the AURORA 2.0 feature work and Sweden/Connected Core authorization
  to `main` by a non-force fast-forward at `983a51b`, as explicitly requested.
- All named local and `origin` branches are now ancestors of `main`. The two
  unrelated local histories were pre-publication snapshots: their application
  sources were already included in the published baseline. Verified that the
  remaining differences were superseded publication documentation and 400
  removed registry URLs with unchanged package versions and integrity.
- Merge `7096a08` retains both historical ancestries without changing the
  current application tree. No branches were deleted and no protections were
  bypassed. GitHub listed no open pull requests to accept or merge.
- Source consolidation does not complete Connected Core or enable cloud
  deployment. The protected-environment gate remains unchanged.
- [CI on consolidated main](https://github.com/bikrade/AURORA/actions/runs/46804620914)
  passed infrastructure-offline, portable-demo and connected-local jobs,
  including the existing frontend container build and smoke checks.

## Connected Core authorization (2026-12-02)

- The user selected full Connected Core implementation, confirmed the Sweden
  group is dedicated to AURORA, approved a USD 500 monthly estimate ceiling
  and public HTTPS using the Azure-provided hostname, and authorized narrowly
  scoped OIDC identities and role grants. Use `bikrade` as owner/reviewer.
- Direct, non-force source publication to `main` is explicitly authorized for
  this work. Do not equate that source authorization with a supported
  reviewer-protected deployment environment or approve jobs as the human.
- Continue with isolated synthetic Retail data. No enterprise-data ingestion
  or optional Fabric, APIM, Search, Agent 365 or security-plan purchase is
  included. Implementation, regional pricing and cloud acceptance are not
  complete merely because scope is approved.

## Sweden target adoption (2026-12-02)

- The user approved adopting existing `rg-aurora-dev` in `swedencentral`.
  Live ARM confirms the selected subscription is Enabled and the group is
  provisioned. Merged and verified only `Project=AURORA` and
  `ManagedBy=GitHubActions` on the group. Existing Foundry, monitoring and
  smart-detection resources were not reconfigured, retagged or recreated.
- Persisted five non-secret target variables in GitHub `dev`: subscription,
  tenant, `AZURE_ENV_NAME=aurora-dev`, `AZURE_RESOURCE_GROUP=rg-aurora-dev`
  and `AZURE_LOCATION=swedencentral`. Its deployment allowlist remains empty;
  no client identity, federation, role grant or release approval was added.
- Updated the requirements, deployment plan and operations/profile guidance
  to the adopted target. The older cost tables remain explicitly labeled
  Singapore examples; Sweden prices are not yet verified or approved.
- GitHub reviewer entitlement, reviewed source promotion, scoped identity
  bootstrap and workload cost/ingress approvals remain open. No ARM validate,
  what-if, image push or workload deployment was performed.

## Cloud deployment gate check (2026-12-02)

- Live ARM reports the user-selected subscription as **Enabled**. The local
  Azure CLI profile still reported `Warned`; that cached value is not current
  subscription-state evidence.
- `rg-aurora-dev` exists in `swedencentral` and contains a Foundry account and
  project, Log Analytics and Application Insights. At this earlier check,
  the group and resources had no AURORA ownership tags. The creation guard
  stopped without changing them; subsequent approved group adoption is
  recorded above.
- GitHub rejected required deployment reviewers with HTTP 422 because the
  private repository's plan does not support that protection. The failed
  request partially created `dev`. It is now disabled with a selected-branch
  policy and a verified empty branch/tag allowlist. This is not a
  reviewer-protected deployment environment; do not federate an identity or
  grant Azure deployment permissions to it.
- The feature commit `28758e2305fa6ec151e5262b8e83c7f3c59ff941` has a
  [successful GitHub CI run](https://github.com/bikrade/AURORA/actions/runs/46684142802).
  Its provisioning/deployment workflows are not on `main`. The feature is
  nine commits and 176 files ahead; no PR or automatic merge was performed.
  `main` is unprotected and its recorded CI run was cancelled.
- No Azure resources, identities or role grants were created by this attempt.
  No ARM validate, what-if, image push or workload deployment was run.
  Existing Foundry resources do not establish working AURORA inference.

## Flagship Platform Overview

- Featured card and slide 01 use the two [approved theme assets](architecture-gallery.md#approved-platform-overview-artwork)
  directly for previews, detail, presentation and exports. The supplied
  originals and runtime SVG copies match the recorded SHA-256 checksums.
- The eleven walkthrough stages and 25 service targets use authored nodes.
  Theme changes in presentation and the drawer preserve zoom, pan, selection
  and progress. Existing diagram routes and visual baselines are unchanged.
- Chromium matched the independent and application canvases pixel for pixel
  in both themes at 1920×1080, 1440×900 and 1280×800. Inspected those app
  screenshots, the featured preview and both full-screen themes.
  ESLint, TypeScript/Vite, 35 Vitest tests, 33 offline Playwright tests and
  8 Connected Playwright tests passed locally. No cloud changes were made.

## Six-act EBC briefing

- The [presenter journey](ebc-presentation-guide.md#the-six-act-executive-briefing)
  opens from the picker, sidebar, gallery or an incident outcome. It keeps the
  current act and incident during detours to operational evidence, Approval
  Centre, the Technology Lens and architecture presentation. Act VI surfaces
  local readiness and recorded evidence without claiming live cloud services.
- Verified ESLint, TypeScript/Vite, 34 Vitest tests and 40 Playwright tests,
  including the complete six-act sequence with live API requests blocked and
  a return to the same resolved local Retail incident. Captured and inspected
  the briefing at 1440px dark, 1920px light and 390px light. The ten authored
  SVG diagrams and their checked-in snapshots are unchanged.

## AURORA 2.0 milestone

- Branded, responsive landing page lists all 18 existing cases and separates
  infrastructure-free Simulation from the local Connected Retail rehearsal.
- [Versioned shared scenario catalog](scenario-catalog.md) supplies stable
  keys, names, event types and time units to TypeScript and Python. Browser
  records, business fixture values and autonomy semantics are unchanged.
- [Connected Readiness](connected-readiness.md) verifies authorized access to
  the local API and Retail baseline. There is no API call before an explicit
  check, and none while Simulation remains active. Failures offer retry and
  explicit failover. No Azure service is reported as ready.
- Business View, Microsoft Technology Lens and Technical Evidence preserve the
  same run. The Lens presents actual local/simulated participation separately
  from Microsoft reference technology, with links to the existing Gallery.
- [Static Demo delivery](deployment-profiles.md) templates, offline CI checks
  and protected manual workflow definitions are prepared. No ARM validate,
  what-if, OIDC bootstrap, deployment or tenant setup was run.
- Local result: **98 passing tests** (25 pytest, 34 Vitest, 31 offline Playwright,
  8 connected Playwright). Ruff, mypy, ESLint, TypeScript/Vite build, actionlint
  and Bicep compilation passed. Playwright retained all ten SVG canvases and
  20 approved snapshots. Captured and inspected the landing, readiness and
  Lens on desktop/light and dark; browser tests check 390px overflow. The main
  Vite chunk moved from 1,124.94 to 1,032.25 kB (gzip 346.32 to 315.47 kB),
  with readiness and insights loaded separately. Existing large-chunk and
  dependency-directive warnings remain.
- First cloud gate: approved group/region/ingress and cost, **Enabled**
  subscription, protected `dev` and scoped OIDC. Earlier discovery reported
  `Warned` and no dedicated group; the live findings and remaining blockers
  are recorded above. Local `azd` and the Docker daemon are not available.
  See [cost](cost-estimate.md) and the independent follow-on work in the
  [backlog](aurora-2.0-modernization.md#implementation-backlog).

## Implemented

- Durable requirements/design, onboarding, instructions and nine ADRs.
- 29-table SQLAlchemy schema and initial Alembic migration.
- Reproducible enterprise: six countries, 30 stores, six warehouses, 50 suppliers,
  500 products, 5,000 customers, 50,000 sales, 2,000 purchase orders, 50 contracts
  and ten policies, with 180 days of synthetic history.
- FastAPI overview/explorer/incident/proposal/approval/purchase/receipt APIs,
  deterministic supplier economics, policy and transaction revalidation,
  concurrency/idempotency controls, audit and persisted outbox records.
- React command centre, workforce, incident details, approvals, enterprise
  explorer, simulator, observability and architecture; themes/presentation mode.
- Architecture Gallery is reachable from the picker, sidebar and completed
  outcomes. It preserves incident and workspace context, offers an explicit
  Current Implementation view, and works without any backend for guest and
  Simulation viewers. The SVG viewer supports whole-canvas zoom/pan, keyboard
  navigation, full screen, guided highlights, service details, and SVG/PNG export.
  Industry evidence sits alongside the reference. Viewers, thumbnails and
  exports share the selected theme. The ecosystem map uses larger text and
  stronger light-theme outlines, and Solution Architecture uses anchored
  routes for runtime, governance and conditional approval.
- Startup industry picker for Retail, Banking, Manufacturing, Healthcare, Telco
  and Engineering; separate Retail Connected Data launch. Industry-specific URLs
  restore the correct picker selection on refresh. The updated headline and
  attribution footer are shared across the launch and app experience.
- Browser-only simulation: four scripted roles/tools, financial stubs, approval
  pause, purchase/budget reservation, receipt/recovery, persistence, confirmed
  isolated reset and controlled tool failure. No model calls are claimed.
- One engine and a typed catalog support 18 scenarios across six industries.
  Every case supports L1 Observe, L2 Recommend, L3 Act with approval and L4 Act
  autonomously within limits. Retail, Manufacturing and Telco scenarios are
  unchanged. Banking now covers payment cutoff, onboarding and reporting
  evidence; Healthcare covers operating room logistics, bed turnaround and
  claims review; Engineering compares runbooks for checkout recovery, release
  readiness and non-production spend. Those three profiles define specialist
  names, responsibilities and evidence sources under the Chief Operating Agent.
  All actions are simulated and no regulated or live system decisions are made.
- Executive Overview and Scenario Simulator share the autonomy selector. Recent
  runs show their stored levels. Dashboard definitions, approval links and
  projected impact remain separate from the historical business baseline.
- Simulation incidents show colour-coded agent handoffs and one key takeaway
  per agent step with expandable evidence. Outcome cards explain observed stock
  risk, the recommendation and its cost advantage, approval status, automatic
  purchase, spending stops and changes to stock cover after receipt. The
  simulator and simulation incidents link back to Executive Overview.
- Browsing, approvals, budget, controls and saved runs are isolated by industry.
  Confirmed Reset Demo restores only the active industry's stock or capacity
  and budget, clears its history, and selects L3. Existing Retail runs remain
  readable; revised fixtures use a new profile revision. Connected failures
  offer explicit failover without replay or silent data mixing.
- Node-only quickstart, VS Code launch/tasks, standalone frontend Dockerfile and
  nginx SPA hosting configuration.
- Private [AURORA source repository](https://github.com/bikrade/AURORA).
  Pinned-action CI with static build artifact/container checks; see
  [Actions](https://github.com/bikrade/AURORA/actions) for the current result.
  The manual read-only Azure preflight remains gated.

## Executed validation

Architecture Gallery on 2026-12-01:

- Chromium checks the authored SVG geometry, uniform scaling and palette in
  both themes. Playwright captured all ten at 1920×1080, 1440×900 and 1280×800.
  The 20 reviewed 1440×900 canvases are checked-in screenshot baselines.
- The larger ecosystem map meets 4.5:1 label contrast and 3:1 service tile
  outline contrast in light mode, including walkthrough states. Solution
  Architecture connectors land on the named shapes without crossing other
  service boxes.
- The gallery tests cover picker/sidebar/incident navigation, keyboard
  controls, pan, zoom, full screen, menu and SVG activation, drawer focus
  restoration, real asset exports, status disclosure and 390px/820px layouts.
  **29 offline browser tests passed**, including 15 gallery tests and the
  existing simulations. The production build, ESLint, **34 frontend unit
  tests**, **7 connected browser tests** and **22 backend tests** passed
  locally. No cloud services were provisioned.

Prior simulation milestone validation on 2026-12-01:

- Backend: Ruff check and format check, strict mypy, **22 pytest tests passed**.
- Frontend: ESLint, TypeScript/Vite production build, **31 Vitest tests passed**.
  The unit suite covers all 72 industry/scenario/level combinations, isolation,
  budget exhaustion, legacy Retail data and fulfillment/reset behavior.
- Production browser-only suite: **14 Playwright tests passed** with the
  production bundle. The suite covers the six industry profiles on the
  picker, Banking and Engineering execution/recovery, Healthcare observation,
  specialist names, deep links, isolated reset, L3 approval, L4 limits,
  keyboard disclosure, reduced motion and failure handling.
- Connected browser suite: **7 Playwright tests passed** with an isolated seeded
  backend, purchase/receipt flow, explorer, themes, presentation and errors.
- Both suites capture eight main pages at 1440x900, 1920x1080, 1280x800 and
  390x844 and assert no horizontal viewport overflow. Additional screenshots
  capture the industry picker on desktop/mobile, Banking activation,
  Engineering recovery, and Retail handoffs, observation, recommendation,
  approvals and recovery. The Retail recommendation test verifies the
  outcome is right of the timeline at 1280px.
- `actionlint` passed both GitHub workflow definitions.
- Runtime frontend audit: **0 vulnerabilities**. Full dev audit has an unresolved
  Windows-only cross-spawn advisory propagated through eight package entries;
  patched-version registry requests returned 404. See [security](security.md).

Browser screenshots were inspected for desktop/mobile hierarchy and source
distinctions. The new tinted text surfaces were checked for at least 4.5:1
contrast in both themes. This does not claim full WCAG/keyboard acceptance or approved
visual regression baselines. Build warnings remain for the large bundled
chart/network dependency chunk and a dependency's `use no memo` directive.

## Remaining work and explicit gates

- Local Docker daemon is unavailable; container build and runtime checks are
  part of the GitHub workflow.
- Cloud OIDC bootstrap requires a genuinely reviewer-protected deployment
  environment. Resolve the private repository's reviewer entitlement; the
  disabled `dev` placeholder is not an approval gate.
- Simulation-only Azure hosting targets the adopted Sweden group but still
  requires reviewed inventory, ingress and verified regional price. No
  workload provisioning/deployment has occurred.
- Connected cloud deployment requires live Entra/browser sign-in, managed
  identity, explicit SQL users/concurrency tests and cloud security acceptance.
  Local development remains loopback-only; tested token-verification and SQL
  adapters do not establish a deployed identity or database.
- The four-role runner has offline tests, but real Foundry inference and hosted
  publication are unverified and not wired to durable event execution.
- Durable event worker, Service Bus delivery/outbox dispatch, cloud telemetry and
  evaluations are not implemented. Local outbox persistence is not dispatch.
- Actual customer data requires a schema-compatible populated database; no
  generic enterprise data-ingestion connector is implemented.
- Session-local `azd` prerequisites are installed; Docker is unavailable locally.
  Discovery found a pre-existing Kimi deployment and regional
  `gpt-4.1-mini` Standard catalog/quota, but neither establishes an accepted
  AURORA model or real inference. Durable Task supports Sweden Central but its
  provider is not registered. No regional cost approval or OIDC bootstrap is
  verified; the budget ceiling is not a current-price estimate or a hard cap.

## Resume

Use [README](../README.md) for the independent demo and
[operations](deployment.md) for exact commands. Preserve the approved mode/source
separation in [ADR-009](decisions/ADR-009-dual-mode-demo.md).
Do not infer cloud completion or real inference from passing simulation tests.
