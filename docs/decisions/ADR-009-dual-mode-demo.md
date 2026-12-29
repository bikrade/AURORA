# ADR-009: Explicit simulation and connected sources

Status: Accepted - user requested infrastructure-independent demos.

Context: Demos must run locally from VS Code and from Azure even when models,
databases, messaging, credentials or the API are missing. The user explicitly
approved complete data stubs and scripted agent simulation, modifying the
original blanket prohibition on simulated role responses.

Decision:
- Require Simulation / Connected Data selection at each launch.
- Simulation has six typed industry profiles using one shared engine and three
  scenario slots per profile. Profiles may rename specialist roles without
  changing their IDs or permissions. Labels distinguish stock, service capacity,
  purchases, simulated mitigations, sales exposure and estimated delay cost.
  Connected Data remains Retail only. (Superseded for the separate Connected
  Experience by [ADR-011](ADR-011-connected-scenario-parity.md).)
- Simulation uses the static frontend only: deterministic synthetic data,
  scripted four-role collaboration, approval, purchase, receipt and recovery.
  Persist browser demo records, support controlled tool failure and confirm reset.
- Each new simulation run records one autonomy level. L1 reads without advice;
  L2 advises without requesting approval; L3 always pauses for approval and
  validates policy before ordering; L4 orders only within the autonomous cap and
  available budget. L4 never silently escalates. Legacy runs keep their original
  approval and execution steps. Industry-specific storage keeps approvals,
  purchases, budgets and controls separate. Reset clears only the selected
  simulation industry and returns to its Executive Overview.
- Always label simulated data, role/tool evidence, binding references and results.
  Never invent real model usage, telemetry, evaluations or actual business ROI.
- Connected mode uses only its configured backend. Synthetic backend seed data
  remains labeled synthetic; enterprise provenance is an explicit backend setting.
- Offer failover on unavailable services. Switching is user-controlled, clears
  query caches and resets the route; it never replays or copies transactions.
- Keep cloud deployment approval and production authentication gates unchanged.

Alternatives: Backend-only simulation still depends on Python/database startup.
Silent automatic fallback obscures source provenance and risks misleading
transaction outcomes. Requiring all Azure resources prevents independent demos.

Consequences: Browser simulation is an illustrative single-browser rehearsal,
not proof of authorization, isolation or genuine inference. Browser storage is
origin-specific and contains no connected records or credentials. Connected
Foundry, Service Bus, cloud authentication and Azure SQL acceptance remain
separate work. Initial package installation and serving frontend assets are
still required; this is not an installable offline PWA.
