# Preliminary Azure cost estimate

The adopted deployment target is now `swedencentral` (2026-12-02).
Sweden regional pricing has not yet been verified or approved. Do not use
the historical tables below as a Sweden quote or a provisioning approval.
The user authorized full Connected Core under a USD 500 monthly estimated-cost
ceiling on 2026-12-02. Stop before provisioning if the verified complete
estimate exceeds that amount. This is not an enforced bill cap.

Historical USD public list-rate planning estimate, 2026-12-01, `southeastasia`.
Not a quote, approval, guaranteed bill or test of quota/availability.
See the [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices)
and [Container Apps billing](https://learn.microsoft.com/en-us/azure/container-apps/billing).
Recheck selected subscription, credits, SKU support, tax, egress, storage and
current prices before approval. The approved $500 monthly estimate ceiling
does not cap spend. No Static Demo budget or workload resources
have been created by these workflows.

## Static Demo: estimated base and usage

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

## Connected Core: priced components, not a quote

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
