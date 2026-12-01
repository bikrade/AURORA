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

Open **Scenario Simulator** and choose one of three browser-only scenarios:

| Scenario | Decision |
|---|---|
| Supplier Disruption | Replace interrupted air purifier supply for Singapore and Malaysia. The $42,000 purchase requires executive approval. |
| Promotion Demand Surge | Replenish fans ahead of stockouts in Thailand and Indonesia. The $14,700 purchase requires manager approval. |
| Warehouse Stock Discrepancy | Replenish a verified work-light shortfall in the Philippines. The $2,400 purchase is within policy and needs no separate approval. |

Each case includes four scripted roles, supplier and financial comparisons, a
simulated purchase, goods receipt and recovery. Progress survives reloads.
Inject tool failures or reset saved simulation from the interface. All data
and activity are visibly labeled; no actual money moves.

Executive Overview explains the steps, links to pending decisions, and separates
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

**Verified:** 22 backend tests, 10 frontend unit tests and 17 browser tests;
production build, lint and type checks pass. No Azure deployment or remote CI
execution is claimed. Container runtime verification is blocked by the local
Docker daemon. See [progress](docs/progress.md) and the
[development dependency advisory](docs/security.md#development-dependency-advisory).

Project context: [bootstrap](bootstrap.md), [design](design.md),
[architecture](docs/architecture.md), [security](docs/security.md) and
[dual-mode decision](docs/decisions/ADR-009-dual-mode-demo.md).
