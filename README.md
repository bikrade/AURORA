# AURORA

**Autonomous Enterprise - Sense. Think. Collaborate. Act.**

A retail operations command centre for six Asian markets. Choose **Simulation**
or **Connected Data** every time the app loads.

## Run the demo now

Requires Node.js 24. No Python, database, Docker, Azure account or credentials.

```bash
cd frontend
npm ci
npm run dev
```

Open **http://127.0.0.1:5173** and select **Launch Simulation**.
In VS Code, install frontend dependencies once, select **AURORA: Browser demo
(no backend required)** in Run and Debug, then press **F5**.

Choose an autonomy level on **Executive Overview** or in **Scenario Simulator**.
The selection applies to your next run, not to runs already started.

| Level | What you will see |
|---|---|
| L1 — Observe | Agents read inventory and recent sales. No recommendation or purchase. |
| L2 — Recommend | Agents name an alternative supplier. No approval request or purchase. |
| L3 — Act with approval | The run pauses for a human decision, even for a low-value order. Approval places the simulated order if policy still allows it. |
| L4 — Act autonomously within limits | The order is placed automatically only up to $5,000 and within the available budget. Above-limit orders stop without being placed. |

Use the **same scenario at any level** to compare outcomes:

| Scenario | Example purchase the agents can evaluate |
|---|---|
| Supplier Disruption | $42,000 for air purifier supply in Singapore and Malaysia. Try L3 for executive approval. |
| Promotion Demand Surge | $14,700 for fans in Thailand and Indonesia. Try L3 for manager approval. |
| Warehouse Stock Discrepancy | $2,400 for a verified work-light shortfall in the Philippines. Try L4 to show automatic ordering. |

If an order is placed, select **Simulate Goods Received** to see stock recover.
Progress and each run's level survive reloads. **Reset Demo** in the Simulation
bar (or on the launch screen) restores starting inventory and budgets and
clears saved runs, approvals, purchases and failure settings after confirmation.
It never changes connected data. All activity is simulated; no actual money moves.

Executive Overview offers the levels, links to pending decisions, and separates
estimated scenario impact from the sales and gross margin used as background.

**Connected Data** uses the configured API and its records, not browser stubs.
Unavailable services offer **Switch to Simulation** without silently mixing data
or replaying a purchase. The local backend includes synthetic seed data; actual
data requires a populated, schema-compatible database. Genuine Foundry inference
and production authentication are not implemented yet.

## Local API and Azure hosting

[Operations guide](docs/deployment.md): connected setup, shared-machine Node
commands, VS Code tasks, portable build, standalone frontend container and Azure
release gates. Simulation needs only the frontend host, even on Azure.

**Verified:** 22 backend tests, 15 frontend unit tests and 18 browser tests;
production build, lint and type checks pass. No Azure deployment or remote CI
execution is claimed. Container runtime verification is blocked by the local
Docker daemon. See [progress](docs/progress.md) and the
[development dependency advisory](docs/security.md#development-dependency-advisory).

Project context: [bootstrap](bootstrap.md), [design](design.md),
[architecture](docs/architecture.md), [security](docs/security.md) and
[dual-mode decision](docs/decisions/ADR-009-dual-mode-demo.md).
