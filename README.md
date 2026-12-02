# AURORA 2.0

**The Microsoft Agentic Enterprise Experience — Sense. Think. Collaborate. Act.**

A portfolio of industry demos that share one agent workflow. Choose an industry
for **Simulation**, or select **Check Readiness & Connect** for the local Retail backend.

## Run the demo now

Requires Node.js 24. No Python, database, Docker, Azure account or credentials.

```bash
cd frontend
npm ci
npm run dev
```

Open **http://127.0.0.1:5173**, choose an industry and select **Launch Simulation**.
In VS Code, install frontend dependencies once, select **AURORA: Browser demo
(no backend required)** in Run and Debug, then press **F5**.

Choose an autonomy level on **Executive Overview** or in **Scenario Simulator**.
The selection applies to your next run, not to runs already started.

| Level | What you will see |
|---|---|
| L1 — Observe | Agents read available stock or capacity and recent activity. No recommendation or purchase. |
| L2 — Recommend | Agents suggest a supplier or approved runbook. No approval request or execution. |
| L3 — Act with approval | The run pauses for a human decision. Approval applies the simulated action if policy still allows it. |
| L4 — Act autonomously within limits | An eligible action executes automatically only up to $5,000 and within the available budget. Above-limit actions stop. |

Each scenario can run at any level. The third scenario in each industry offers
an eligible action under the $5,000 limit for an L4 demo.

| Industry | Vendor disruption | Demand surge | Low-value shortfall |
|---|---|---|---|
| Retail | Supplier Disruption | Promotion Demand Surge | Warehouse Stock Discrepancy |
| Banking | Payment Cutoff at Risk | Digital Onboarding Backlog | Regulatory Evidence Deadline |
| Manufacturing | Assembly Bearing Delay | Packaging Order Surge | Maintenance Spare Audit |
| Healthcare | Operating Room Readiness | Bed Turnaround Bottleneck | Claims Backlog & Cash Flow |
| Telco | Optical Spares Shipment Delay | Installation Kit Surge | Field Repair Kit Shortfall |
| Engineering | Production Checkout Recovery | Release Go/No-Go | Cloud Spend Guardrail |

Banking, Healthcare and Engineering have their own specialist rosters under the
Chief Operating Agent. After execution, use **Simulate Goods Received** for
stock, **Simulate Capacity Activation** for Banking and Healthcare, or
**Simulate Recovery Check** for Engineering. No payments, account or clinical
decisions, filings, claims, releases or live system changes are performed.

Use **Change Industry** to switch workspaces. Runs, approvals, budgets and
failure settings are isolated per industry and survive reloads. **Reset Demo**
restores only the selected industry's starting state. Retail's existing saved
simulations still work.

Executive Overview offers the levels and links to pending decisions. It
separates estimated scenario impact from the selected industry's baseline.
See [architecture](docs/architecture.md#independent-browser-simulation) for the
shared engine and how to add a profile.

**Connected Experience** checks the configured API before offering the local
Retail rehearsal. It uses backend records, not browser stubs.
Unavailable services offer **Switch to Simulation** without silently mixing data
or replaying a purchase. The local backend includes synthetic seed data; actual
data requires a populated, schema-compatible database. Backend Entra token
verification, Azure SQL token authentication and a bounded Foundry role runner
have focused offline tests. Browser sign-in, durable cloud orchestration and
hosted-agent deployment are not integrated or verified; no cloud readiness or
genuine inference has been demonstrated.

## Architecture Gallery and EBC presentation

Choose **Start six-act EBC briefing** from the industry picker for the business
story, from scenario selection to data, governance, architecture and verified
evidence. The briefing is separate from the sequential diagram presentation.

Open **Discover the Microsoft Ecosystem** from the industry picker,
or **Architecture Gallery** from a workspace. The AURORA 2.0 Platform
Overview is featured and opens as the first slide in **Start EBC Presentation**,
followed by the ten original diagrams. The gallery works without credentials in light
(default) and dark themes. **Current Implementation**
separates today's demo from the target Microsoft architecture. From an
incident, open **Microsoft Technology Lens** to see related services or
**Technical Evidence** for recorded events and checkpoints.
See the [briefing guide](docs/ebc-presentation-guide.md) and
[gallery maintenance guide](docs/architecture-gallery.md).

## Local API and Azure hosting

[Operations guide](docs/deployment.md): connected setup, shared-machine Node
commands, VS Code tasks, portable build, standalone frontend container and Azure
release gates. Simulation needs only the frontend host, even on Azure.

**Verified locally:** 96 backend tests, 35 frontend unit tests and 41 browser
tests; production build, lint, type checks and Static Demo Bicep compilation
passed. Remote validation is tracked
in [GitHub Actions](https://github.com/bikrade/AURORA/actions). No Azure deployment
is claimed. See [progress](docs/progress.md) and the
[development dependency advisory](docs/security.md#development-dependency-advisory).

Project context: [bootstrap](bootstrap.md), [design](design.md),
[architecture](docs/architecture.md), [security](docs/security.md) and
[dual-mode decision](docs/decisions/ADR-009-dual-mode-demo.md).
See the [2.0 backlog](docs/aurora-2.0-modernization.md) and the proposed
[deployment profiles](docs/deployment-profiles.md) for what is not yet connected.
