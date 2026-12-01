# Architecture Gallery

The gallery is an interactive Microsoft **reference architecture**, not an
inventory of deployed services. From the industry picker, choose **Discover the
Microsoft Ecosystem** without opening a workspace. In a workspace,
use **Architecture Gallery** or **Behind the intelligence → Explore Architecture**
from a completed incident. **Return to incident** preserves the original
workspace and evidence. **Current Implementation** shows the actual browser
simulation, local Connected Retail backend, and undeployed capabilities.
The incident's **Microsoft Technology Lens** links directly to the applicable
diagram and returns to the same incident through **Return to incident**.

| No. | Diagram | What it explains |
|---|---|---|
| 01 | Microsoft Agentic Enterprise | Seven capability bands and the security foundation, not a chain of network calls. |
| 02 | Solution Architecture | Target Azure and Foundry boundaries, event activation, permitted reads, policy, approvals and authorized SQL writes. |
| 03 | Agent Harness | The model at the center; eight surrounding capabilities and separately configured execution and fleet controls. |
| 04 | Fabric & OneLake | Source-specific ingestion, OneLake and Fabric IQ, authorized read tools, and a distinct operational write/refresh loop. |
| 05 | Microsoft IQ | Four sources of evidence converging through identity-aware retrieval. Web IQ is optional and separate from enterprise IQ. |
| 06 | Agent 365 | An independent governance plane; the industry-specific inventory contains logical roles, not live registrations. |
| 07 | AI Gateway & MCP | Three connectivity paths, with only consequential proposals subject to the deterministic write gate. |
| 08 | Zero Trust & Security | Eight defensive layers, with separate, configuration-dependent controls. |
| 09 | Autonomous Execution | Nine stages, conditional approval, independent recovery verification, and recorded or illustrative outcome cards. |
| 10 | GitHub & DevSecOps | Code, validation, approved release targets, and a feedback loop. Security feature enablement varies. |

## Author or replace a diagram

1. Keep the approved composition in the numbered
   [SVG asset directory](../frontend/src/features/architecture/assets/diagrams/).
   The build uses these copies for both thumbnails and the SVG viewer.
   The source owns coordinates, typography, markers, and paths. Preserve the
   viewBox and `xMidYMid meet` across themes. The viewer fits compact
   diagrams at a common scale and scales larger ones down to fit.
2. Keep authored `data-service-id` and `data-node-id` hooks where present.
   Map asset IDs to the [service registry](../frontend/src/features/architecture/services.ts)
   in [the SVG bindings](../frontend/src/features/architecture/svg-bindings.ts).
   For ungrouped artwork, bind an existing label and its shape; do not insert
   groups or move boxes. Selectable headings use the existing order and text.
3. Update [diagram metadata](../frontend/src/features/architecture/diagrams.ts)
   for navigation, walkthrough node IDs, and presenter notes. Interaction
   applies only focus, highlight, and accessibility attributes. For authored
   routes such as those in 02, set `data-source` and `data-target` to their
   endpoints so walkthroughs can highlight them without moving them. Context
   notes, industry roles, statuses and recorded outcomes appear outside the
   artwork.
4. Keep checked-in assets free of scripts, external references and
   `foreignObject`. The viewer does not import SVG from user URLs. Use the
   existing six-digit paint values, or add an accessible counterpart to the
   shared [SVG palette](../frontend/src/features/architecture/svg-palette.ts).
   Light mode changes only SVG paint and does not change the viewBox or layout.
   The ecosystem map uses strong ink on light tiles and outlined platform bands;
   inactive walkthrough labels must remain readable.
5. To add a diagram, add the numbered asset and metadata with the same slug,
   attach service bindings, assign a gallery icon and verify slide order.
   React Flow remains on the operational workforce view.

## Service vocabulary and status

The service registry consolidates official documentation, local permitted Azure
icons, neutral fallbacks, descriptions, relationships, maturity and AURORA
status. Date the review after checking the relevant product documentation.
Use **Availability not verified** rather than inferring GA or deployment.

- [Foundry capabilities](https://learn.microsoft.com/en-us/azure/foundry/concepts/capabilities),
  [Agent Framework Harness](https://learn.microsoft.com/agent-framework/concepts/harness)
  and [hosted agents](https://learn.microsoft.com/azure/foundry/agents/concepts/hosted-agents):
  SDK and runtime features depend on agent type, language and configuration.
- [Agent 365 integration](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-365-integration)
  and [Entra Agent ID](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id):
  supported publishing can sync registry entries; hosted telemetry and
  independent identities require separate configuration.
- [OneLake unification](https://learn.microsoft.com/en-us/fabric/onelake/unify-data)
  and [Mirroring](https://learn.microsoft.com/fabric/mirroring/overview):
  check provider and version support. An SAP or Dynamics connector, eligible
  SQL replication, Snowflake or Azure Databricks metadata mirroring, S3
  shortcuts and event streams are distinct paths. SQL remains the operational
  record. Some [Fabric IQ](https://learn.microsoft.com/en-us/fabric/iq/) and
  [Foundry Fabric IQ tool](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/fabric-iq)
  capabilities are preview.
- [Foundry IQ](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq),
  [Work IQ](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/work-iq/)
  and [Web IQ](https://learn.microsoft.com/en-us/web-iq/overview): use only the
  authorized context and supported API. Public signals never approve a write.
- [API Management AI gateway](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities):
  AI Gateway is an APIM capability; the separately marketed tier is preview.
  MCP and A2A do not confer permission, and not every Toolbox call uses APIM.
- [Secure agentic systems](https://learn.microsoft.com/en-us/security/zero-trust/sfi/secure-agentic-systems),
  [GitHub Advanced Security](https://docs.github.com/en/get-started/learning-about-github/about-github-advanced-security)
  and [Azure architecture icons](https://learn.microsoft.com/en-us/azure/architecture/icons/):
  capability descriptions and approved artwork do not imply configured
  protection. Azure product icons are reused unaltered in the drawer.

## Present, export and validate

Open **Start EBC Presentation** for slide 01; use **Full screen**, zoom and
pan to inspect the layered ecosystem artwork on a wide display. Use the
[briefing guide](ebc-presentation-guide.md) for speaker notes and shortcuts.
**Export diagram** saves SVG or 2× PNG using the current website theme.
Exports exclude the app chrome, walkthrough highlights and recorded evidence.

From `frontend`, run `npm run lint`, `npm test` and `npm run test:offline`.
The browser tests capture dark and light at 1920×1080, 1440×900 and 1280×800.
They compare the 1440×900 canvases with the checked-in
[visual baselines](../frontend/tests-offline/visual-baselines/) and check
that rendered source attributes and text match the authored artwork with
the selected paint. Tests also cover connector anchors and clearance,
consistent fit scale, keyboard behavior, and mobile/tablet access.
Review expected, actual and diff images before approving a baseline change.
After an intentional change, use `npm run test:offline -- architecture-gallery.spec.ts
--grep 1440 --update-snapshots=changed` to update affected baselines. Do not
update the baseline as a substitute for fixing a rendering defect.
