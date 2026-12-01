# Screenshot index

These are 50 **actual Chromium screenshots** of the production Vite build at
source revision `3c218861cb564db31cf96f8a41afcb71c45b79b6`. Capture used two fresh
browser contexts on loopback, with reduced motion and `en-US` formatting in the
Singapore time zone. Every API and external request was blocked; none was
attempted. The Retail story uses a controlled browser clock to make scripted
steps repeatable. All identifiers, records, approvals and outcomes are synthetic.
There are no Connected, model, customer or Azure records in the images.

The links below point to exact-size viewport captures, not full-page exports.
The incident evidence, outcome and diagram captures scroll the relevant region
into view before capturing. `{incidentId}` is a generated demo identifier.

| Page / state | Route | 1920 × 1080 | 1440 × 900 |
|---|---|---|---|
| Startup: six industries, source choice; Retail selected | `/` (no mode) | [Open](screenshots/1920x1080/01-industry-selection.png) | [Open](screenshots/1440x900/01-industry-selection.png) |
| Executive Overview: new Retail workspace, L3 selected | `/` (Simulation) | [Open](screenshots/1920x1080/02-executive-overview.png) | [Open](screenshots/1440x900/02-executive-overview.png) |
| Agent Workforce: four role definitions, prior to first run | `/agents` | [Open](screenshots/1920x1080/03-agent-workforce.png) | [Open](screenshots/1440x900/03-agent-workforce.png) |
| Scenario Simulator: three Retail cases | `/simulator` | [Open](screenshots/1920x1080/04-scenario-simulator.png) | [Open](screenshots/1440x900/04-scenario-simulator.png) |
| Active Vietnam supplier disruption, roles gathering evidence | `/incidents/{incidentId}` | [Open](screenshots/1920x1080/05-active-incident.png) | [Open](screenshots/1440x900/05-active-incident.png) |
| Agent collaboration: four role findings and timeline | `/incidents/{incidentId}` | [Open](screenshots/1920x1080/06-agent-collaboration-timeline.png) | [Open](screenshots/1440x900/06-agent-collaboration-timeline.png) |
| Approval Centre: pending $42,000 simulated executive decision | `/approvals` | [Open](screenshots/1920x1080/07-approval-centre.png) | [Open](screenshots/1440x900/07-approval-centre.png) |
| Completed outcome: receipt of 1,100 units; inventory recovered | `/incidents/{incidentId}` | [Open](screenshots/1920x1080/08-completed-business-outcome.png) | [Open](screenshots/1440x900/08-completed-business-outcome.png) |
| Business Incidents: the resolved Synthetic Retail case | `/incidents` | [Open](screenshots/1920x1080/09-business-incidents.png) | [Open](screenshots/1440x900/09-business-incidents.png) |
| Enterprise Data: product catalog, page 1 | `/enterprise` | [Open](screenshots/1920x1080/10-enterprise-data.png) | [Open](screenshots/1440x900/10-enterprise-data.png) |
| Agent Observability: four scripted records, no model call | `/observability` | [Open](screenshots/1920x1080/11-agent-observability.png) | [Open](screenshots/1440x900/11-agent-observability.png) |
| Gallery landing, dark | `/architecture` | [Open](screenshots/1920x1080/12-architecture-gallery.png) | [Open](screenshots/1440x900/12-architecture-gallery.png) |
| Current Implementation: local versus target | `/architecture?tab=current` | [Open](screenshots/1920x1080/13-current-implementation.png) | [Open](screenshots/1440x900/13-current-implementation.png) |
| Diagram 01: Microsoft Agentic Enterprise | `/architecture/microsoft-ecosystem` | [Open](screenshots/1920x1080/14-microsoft-ecosystem.png) | [Open](screenshots/1440x900/14-microsoft-ecosystem.png) |
| Diagram 02: Solution Architecture | `/architecture/solution-architecture` | [Open](screenshots/1920x1080/15-solution-architecture.png) | [Open](screenshots/1440x900/15-solution-architecture.png) |
| Diagram 03: Agent Harness | `/architecture/agent-harness` | [Open](screenshots/1920x1080/16-agent-harness.png) | [Open](screenshots/1440x900/16-agent-harness.png) |
| Diagram 04: Fabric & OneLake | `/architecture/fabric-onelake` | [Open](screenshots/1920x1080/17-fabric-onelake.png) | [Open](screenshots/1440x900/17-fabric-onelake.png) |
| Diagram 05: Microsoft IQ | `/architecture/microsoft-iq` | [Open](screenshots/1920x1080/18-microsoft-iq.png) | [Open](screenshots/1440x900/18-microsoft-iq.png) |
| Diagram 06: Agent 365 | `/architecture/agent-365` | [Open](screenshots/1920x1080/19-agent-365.png) | [Open](screenshots/1440x900/19-agent-365.png) |
| Diagram 07: Governed Connectivity | `/architecture/governed-connectivity` | [Open](screenshots/1920x1080/20-governed-connectivity.png) | [Open](screenshots/1440x900/20-governed-connectivity.png) |
| Diagram 08: Zero Trust & Security | `/architecture/zero-trust-security` | [Open](screenshots/1920x1080/21-zero-trust-security.png) | [Open](screenshots/1440x900/21-zero-trust-security.png) |
| Diagram 09: Autonomous Execution, recorded Retail run in context | `/architecture/autonomous-execution` | [Open](screenshots/1920x1080/22-autonomous-execution.png) | [Open](screenshots/1440x900/22-autonomous-execution.png) |
| Diagram 10: GitHub & DevSecOps | `/architecture/github-devsecops` | [Open](screenshots/1920x1080/23-github-devsecops.png) | [Open](screenshots/1440x900/23-github-devsecops.png) |
| EBC Presentation: slide 01 with minimized application shell | `/architecture/presentation` | [Open](screenshots/1920x1080/24-ebc-presentation.png) | [Open](screenshots/1440x900/24-ebc-presentation.png) |
| Light theme: diagram 01, including light artwork | `/architecture/microsoft-ecosystem` | [Open](screenshots/1920x1080/25-architecture-light-theme.png) | [Open](screenshots/1440x900/25-architecture-light-theme.png) |

These are documentary captures, not the Playwright regression baselines. The
separate gallery tests compare 20 dark/light baselines, validate no horizontal
overflow at additional desktop/mobile sizes, and exercise browser fullscreen.
