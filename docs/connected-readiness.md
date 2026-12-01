# Connected Readiness

From the picker, choose **Check Readiness & Connect**. The frontend performs
one read-only `GET /api/readiness` with a five-second timeout and no automatic
retry. It checks the response schema before offering the local Retail rehearsal.
A failed request or invalid response shows **Retry checks** and a separate
**Switch to Simulation**. No scenario starts as part of readiness.

The v1 JSON response contains `profile`, `deployment_status`, `data_source`,
`checked_at`, capability `checks` and `available_scenarios`. The only currently
supported profile is `local-rehearsal`, with `local-only` deployment status.
The API uses existing loopback authorization and returns `Cache-Control:
no-store`. It checks actual read access to a Retail product, forecasts, supplier
quotes and budget baseline. It does not disclose credentials, endpoint settings,
tenant IDs, SQL exception text or actual business records. These checks do not
authorize a purchase; policy still runs at the action boundary.

The checks distinguish Ready, Degraded, Unavailable, Not configured and Not
required. The local API, an eligible local user and the Retail baseline are
critical for the local rehearsal. Cloud checks are recorded as not configured,
not inferred from an SDK or endpoint setting. Missing model access is never
masked by a successful local check. Future cloud profiles must extend the
contract with their own authenticated probes and actual deployment evidence.

Opening this view from an active Simulation never makes a backend request.
**Leave Simulation and check** is explicit, clears query state and preserves
the selected industry and its saved browser runs. Switching to Simulation
from an outage does not reuse any connected incident, record or transaction.
