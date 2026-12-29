# Preliminary Azure cost estimate

The adopted deployment target is `swedencentral`. The Static Demo rates below
were checked on 2026-12-02. A complete Sweden Connected Core estimate is not
an actual bill; do not use the historical Singapore figures for its approval.
The user approved isolated Sweden Connected Core provisioning under a USD 500
monthly estimated-cost ceiling. This is not an enforced bill cap and does not
replace a protected-job approval.

## Sweden Central: Static Demo

The [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices)
returned these USD pay-as-you-go meters for `swedencentral`:

| Selected meter | USD list rate |
|---|---:|
| ACR Basic Registry Unit | $0.1666/day |
| Container Apps active vCPU | $0.000024/vCPU-second |
| Container Apps active memory | $0.000003/GiB-second |
| Container Apps requests | $0.40/million |

Assume a 30-day month, up to one 0.25 vCPU / 0.5 GiB replica, 20 active minutes
including startup and cooldown and 100 requests per demo. That is $0.00904
gross usage per demo. The template uses Consumption only and does not configure
log storage, private endpoints or planned maintenance; the Dedicated and
premium feature management meters in [Container Apps billing](https://learn.microsoft.com/en-us/azure/container-apps/billing)
do not apply to this design.

| Monthly demos | Idle | 10 | 100 | 1,000 |
|---|---:|---:|---:|---:|
| Gross before free usage | $5.00 | $5.09 | $5.90 | $14.04 |
| If all subscription-wide Container Apps grants are unused | $5.00 | $5.00 | $5.00 | $8.60 |

These are incremental base and usage estimates, not actual traffic or a quote.
ACR storage beyond the Basic allowance, public bandwidth, tax, existing Azure
resources and GitHub licensing are excluded. Public background traffic can
wake the app; recheck current prices before changing the deployment. The
deployed Basic registry incurs a daily charge even if the app scales to zero.
No Static Demo budget has been created.

## Sweden Central: Connected Core

All listed rates rechecked and unchanged on 2026-12-29 using the Azure Retail
Prices API. The standard regional model meters are `gpt 4.1 mini Inp regnl`
and `gpt 4.1 mini Outp regnl` (not the fine-tuning or global meters). No new Foundry
account is assumed: add the `aurora-connected` project and a dedicated
**Standard regional** `gpt-4.1-mini`, version `2025-04-14`, deployment to the
existing account. Do not include the existing Kimi GlobalStandard deployment
as approved AURORA inference. The live regional quota showed 5,000 unused units.

| Meter or assumption | USD list rate / sizing |
|---|---|
| Separate Basic ACR | $0.1666/day |
| Single SQL S0, included 250 GiB maximum, with local backup storage | $0.4839/day; not eligible for Fabric Mirroring |
| Service Bus Standard namespace | $0.013441/hour base; operations and connection tiering vary |
| Container Apps Consumption | $0.000024/vCPU-second and $0.000003/GiB-second active; $0.40/million requests |
| Worker, frontend, API | One 0.5 vCPU/1 GiB worker priced active 24/7; one 0.25 vCPU/0.5 GiB web and one 0.5 vCPU/1 GiB API, each active 20 minutes/demo |
| Durable Task Consumption | $0.0039/action; 30 modeled billed actions/demo |
| Regional model | $0.000484/1K uncached input and $0.001936/1K output tokens; four roles, two attempts, four calls/attempt; up to 4,096 input and 1,200 output modeled tokens/call plus 20% contingency |
| Hosted Agent Service | $0.10934/vCPU-hour and $0.01298/GiB-hour; four 1 vCPU/2 GiB sessions, two 60-second attempts and 120-second idle timeout per role |
| Log Analytics and App Insights | $2.99/GB Analytics ingest; 6 GB/month, 30 days retention |
| SQL Private Link, DNS, registry storage, network | $8 endpoint/DNS and $25 other monthly planning allowances; not exact quotes |

| Monthly demos | Idle | 10 | 100 | 1,000 |
|---|---:|---:|---:|---:|
| Gross Connected Core | $119.01 | $122.47 | $153.56 | $464.51 |

The [calculation](../connected/costs.py) and [inputs](../connected/cost-profile.json)
exclude subscription free grants, taxes, optional services and existing spend.
The release workflow refuses a stale quote or a 1,000-demo estimate above
$500. Validate billable Durable Task checkpoints, actual token use, hosted
idleness/retention, SQL/network charges and telemetry in the first real run.
Abuse, traffic, retries or changed meters can exceed modeled usage. An Azure
Budget is an alert, not an automatic stop; deploy and test alerts separately.

The [protected Connected alert runbook](deployment.md#connected-spending-alert)
configures a USD 500 **group-scoped alert** for 50%, 80% and 100% actual usage
plus 100% forecast. ARM validation and What-If showed the single intended
create. The subscription billing property reported USD, but the Usage Query
API returned HTTP 429 during preflight. There is no configured budget or
observed notification. Keep separate evidence of Foundry costs: usage billed
to the adopted account in `rg-aurora-dev` is outside the alert's scope. Do not
give the alert access to the Static Demo group or label it an all-Core cap.

## Sweden Central: full architecture planning subtotal

Illustration at 1,000 Core demos/month, 730 hours for continuously running
optional resources, five license seats where needed, before tax. Choices here
are **not approved substitutions** or proof of tenant availability.

| Increment over Core | USD/month planning anchor | Dependency / unpriced component |
|---|---:|---|
| APIM Standard v2 | $912.50 | $1.25/hour Sweden meter; verify selected AI Gateway policies and network path before deployment |
| SQL S3 instead of S0 | $130.64 | DTU 100 tier anchor; approve change and verify live Mirroring eligibility |
| Fabric F2 + 10 GB OneLake Hot | ~$263.03 | $262.80 public starting price, not a confirmed Sweden F2 quote; storage $0.023/GB-month; ontology/data agent capacity and mirroring compute require proof |
| AI Search Basic | $73.73 | $0.101/hour regional base; embeddings, retrieval, semantic ranker, and exact supported tier extra |
| Sentinel at 10 GB analyzed | $55.90 | $5.59/GB regional PAYG analysis meter; confirm mode, connectors and any separately billed ingestion/retention |
| Purview, 100 assets and 1 basic processing unit | $64.50 | $0.0165/asset-day and $15/processing unit regional anchors; labels, scans, security or further usage extra |
| Agent 365 and Power BI Pro, five seats each | $145.00 | [Agent 365](https://www.microsoft.com/en/microsoft-agent-365) $15 and [Power BI Pro](https://www.microsoft.com/en/power-platform/products/power-bi/pricing) $14/user/month at annual commitment; check already assigned rights |
| **Core plus these increments** | **~$2,109.81** | Partial planning subtotal, not a full quote |

Defender for Cloud rates depend on the exact protected resource and plan;
the catalog's $0.00941/vCore-hour meter is not a quote for protection of
Container Apps or SQL. Do not enable a subscription-wide plan by inference.
Additional Private Link/Private DNS, storage, any Firewall, Agent ID and
Copilot licensing, Foundry guardrail/evaluation inference, Defender plans,
GitHub security licensing if applicable and tax remain unpriced until exact
quantities and entitlements are verified. The accessible Fabric capacity in
West US 3 is not a Sweden deployment option. **The full scope exceeds Core's
USD 500 ceiling before those additions.**

## Singapore: historical Static Demo estimate (2026-12-01)

One Basic ACR at $0.1666/day is about $5 in a 30-day month, even with no
demos. The Container App can scale to zero; assume one 0.25 vCPU / 0.5 GiB
replica active for 20 minutes per demo including startup and cooldown,
100 requests/demo, and no paid log destination. Observed active meters:
$0.000034/vCPU-second, $0.000004/GiB-second and $0.40/million HTTP requests.
This models $0.01264 of gross app usage per demo. These assumptions are not
measured production traffic.

| Monthly demos | Idle | 10 | 100 | 1,000 |
|---|---:|---:|---:|---:|
| Static gross, before grants | $5.00 | $5.12 | $6.26 | $17.64 |
| Static if full monthly Container Apps grants are unused | $5.00 | $5.00 | $5.00 | $10.04 |

Monthly free usage is subscription-wide, not per app. Storage overages and
network charges are excluded. Public background traffic can wake the app.
Warm up with one bounded `/healthz` request shortly before a briefing, then
open a Gallery deep link and verify the default API remains unavailable.

## Singapore: historical Connected Core components, not a quote

Illustrative regional meters: Service Bus Standard base $10/month; single
Azure SQL Basic $0.161/day ($4.83/30 days); Durable Task Scheduler
Consumption $0.0042 per dispatched action. At a hypothetical 20 billable
actions/demo, those items plus Static gross give the following subtotals:

| Monthly demos | Idle | 10 | 100 | 1,000 |
|---|---:|---:|---:|---:|
| Priced Core components only | $19.83 | $20.79 | $29.49 | $116.47 |

SQL Basic is a price anchor, not an accepted SKU or proof of Mirroring support.
Add API/worker replica time, messaging overage, network, traces, storage,
hosted-agent compute and actual model usage. Model cost requires region/SKU
and measured input/output tokens times their unit rates. Enforce per-run
budgets, call/tool/delegation limits, timeouts and concurrency before allowing
actual inference. No real usage sample is available, so no complete Core
cost has been verified.

## Enterprise Ecosystem: optional costs are separate

At 730 hours/month, illustrative published anchors are about $74 for an AI
Search Basic unit, $700 for an APIM Standard v2 unit, and $288 for Firewall
Basic deployment, before requests/data. These are not selected SKUs and may
not satisfy every capability. If all three ran continuously, their fixed
increment alone would be about $1,062/month at idle, 10, 100 or 1,000 demos,
before capacity, licensing and Core. Do not include them in an initial scope
without a verified requirement and signed estimate.

Fabric capacity, OneLake usage, Agent 365/Microsoft 365 and security licensing,
private networking and logs depend on the tenant, approved workload and
region. A regional F2 price was not verified from the public catalog used for
this estimate. Verify actual Fabric license and capacity, approved active
hours and applicable storage/Mirroring billing before proposing an amount.
Do not resize or purchase capacity, enable security plans, or provision
Connected resources based on these subtotals.
