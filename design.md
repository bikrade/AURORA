# AURORA design system

Authoritative frontend specification. Product: AURORA 2.0. Subtitle:
The Microsoft Agentic Enterprise Experience. Tagline: Sense. Think. Collaborate. Act.

## Direction

Premium executive SaaS: intelligence, trust, precision, calm sophistication.
Inspiration: Azure Portal, Foundry, Linear and financial intelligence products;
do not copy a brand or layout. Original orbital/node SVG mark. No decorative
AI art, neon, excessive gradients, glassmorphism or oversized headings.

## Tokens

All component colour comes from semantic CSS variables; Tailwind maps to these.

| Token | Dark | Light (default) |
|---|---|---|
| canvas | #080F1E | #F7F9FC |
| sidebar | #0C1424 | #FFFFFF |
| surface | #111C30 | #FFFFFF |
| elevated | #17253B | #F0F4FA |
| border | #26364E | #E2E8F0 |
| text | #F1F5F9 | #0F172A |
| secondary | #94A3B8 | #475569 |
| muted | #64748B | #475569 |
| primary | #3B82F6 | #2563EB |
| primary-light | #60A5FA | #2563EB |
| intelligence | #8B5CF6 | #6D28D9 |
| collaboration | #14B8A6 | #0F766E |
| success | #34D399 | #047857 |
| warning | #FBBF24 | #B45309 |
| error | #F87171 | #B91C1C |

Muted is for nonessential decoration; body copy uses secondary for contrast.
Accessible intelligence text uses a lighter violet in dark mode. Validate text
contrast; never rely on colour alone. Status always has visible text.

Typography: Inter when self-hosted, system sans fallback; no runtime font CDN.
Monospace for technical IDs; tabular financial numerals. KPIs 32-40px,
page headings 28-32px, sections 18-22px, cards 14-16px, body 14px, metadata 12px.
Normal/medium weights; strong but restrained hierarchy.

Spacing: 8px base, 4px subdivisions. 12-column desktop grid. Sidebar 240px,
collapsed 72px, header 64px, main padding 24px, cards 20-24px, radii 10-12px.
Subtle borders/shadows. CSS grid/flex, not runtime measurement.

## Layout and navigation

Persistent left sidebar with COMMAND CENTRE (Executive Overview, Agent Workforce,
Business Incidents, Approval Centre), ENTERPRISE INTELLIGENCE (Enterprise Data),
AGENT GOVERNANCE (Agent Observability), MICROSOFT ECOSYSTEM (Architecture Gallery,
Connected Readiness) and DEMONSTRATION (Scenario Simulator, EBC Briefing).
Only implemented pages are navigation links; roadmap is clearly separate.
On mobile use an accessible menu with focus handling, never an overflowing rail.

Header: page title, visible environment, actual connectivity, theme toggle,
identity and refresh information. Notification links must point to real pending
decisions, not a fabricated count. Local mode must always say local and identify
the development identity; disconnected Foundry must not show a healthy AI badge.

At every launch, present a keyboard-accessible, three-column industry card
grid at desktop widths. Industry cards name the three existing scenarios and
distinguish Simulation from any Connected availability. Collapse to two
columns on tablet and one on phone. The Simulation and Connected Experience
actions sit side-by-side when space permits. Don't request API data until
the presenter chooses to check readiness. The
simulation ribbon names the active industry and exposes Change Industry.
Simulation has a persistent source ribbon, mode badge and explanatory labels:
all business data, role/tool executions and outcomes are browser stubs. Connected
mode identifies backend provenance (including synthetic seed data), independently
of AI availability. Failure offers an explicit switch, never silent substitution
or replay. See [ADR-009](docs/decisions/ADR-009-dual-mode-demo.md).

Connected Readiness: show checked status and timestamp for local API,
authorization and operational data before offering launch. Place unsupported
cloud capabilities in a clearly labeled technical disclosure. Offer retry,
explicit Simulation and a safe return to the selected workspace. Viewing
readiness inside Simulation makes no network checks without leaving that mode.

## Page contracts

Overview: in Simulation, show four selectable autonomy levels with plain-language
boundaries and examples before presenting numbers. Carry the selection into
Scenario Simulator and display the stored level on each resulting run.
Put unresolved incidents, pending purchase approvals and estimated sales protected
first; explain why the estimate is zero before execution, and link to decisions
that need review. Show role responsibilities and recent incidents.
Use **Run Business Scenario** as the primary action and a compact Microsoft
platform panel to separate reference architecture from reachable local services.
Group total sales, gross margin, monthly sales and market totals under a separate business
baseline in Retail. Define gross margin in dollars per $100 sold and make monthly
values available as a table. In other industry profiles, show the selected
assets, sites, starting stock or capacity and expected use. Distinguish the
baseline from estimated scenario impact.

Workforce: React Flow supervisor above three specialists. Nodes show icon,
name, responsibility, actual status/task/count/last run. In connected mode edges
animate only during real task activity; simulation may animate labeled scripted
role steps. Industry-specific specialist names and evidence sources must match
across the workforce, execution timeline and observability. Node selection opens
accessible details with permitted tools,
instructions summary, executions and evidence. Never expose hidden reasoning.

Incidents: context/risk left, timestamped timeline centre, and decision/outcome
right. Stack on mobile with a direct **View outcome** link. In Simulation, show
which scripted role is working or has reported. Use distinct named icons and
semantic colours for the four roles, and put one key takeaway in each role's
callout. Keep supporting text in expandable evidence; distinguish policy,
system and human entries. Reveal the observed risk, recommendation, approval
pause, order or recovery when the corresponding state is reached. Emphasise the
figure that explains the outcome, use a short reduced-motion-aware reveal, and
never rely on colour alone. Supplier table: name/country, cost, lead time,
reliability, estimated lost revenue and total cost.

Incident views share the same record and bookmarkable `view` navigation.
**Business View** is the default and retains the three-region layout.
**Microsoft Technology Lens** begins with actual run participation, then shows
expandable reference capabilities, documentation and context-preserving links
to the Gallery. **Technical Evidence** reveals recorded IDs, milestones and
audit/role evidence; absent inference and telemetry are stated explicitly.
Return to the incident without resetting execution state, mode or level.

Approval Centre: exact supplier, product, quantity, value, policy, evidence,
required role, expiry, incident and justification. Approve/Reject use Radix
confirmation dialog; disable submissions while pending; server is authoritative.
No native alerts or optimistic financial execution.

Enterprise: server search, pagination, sorting; friendly headers, USD formatting,
responsive horizontally scrollable tables, empty/error states, evidence IDs.
Do not render all 50,000 sales in the browser.

Observability: actual execution/model/token/latency/tool/correlation records,
no fabricated evaluation charts. Executive summaries and technical details
separate; unavailable evaluations show an honest empty state.

Simulator: show the selected industry's three runnable Simulation cases and
retain the single supplier-disruption rehearsal in Connected Data. Use the same
autonomy selector as the overview; every case can run at every level. Make the outcome
visibly distinct: observations only, advisory recommendation, waiting for human
approval, or automatic purchase within limits. Make over-limit stops explicit.
Provide **Back to Home** on the simulator and simulation incident pages.
Show receipt, capacity activation or recovery-check controls only after the
corresponding order or response is executed. Keep
a confirmed **Reset Demo** action on the mode picker and every Simulation page;
the confirmation names the industry it will reset. Simulation uses short,
labeled script steps. Connected rehearsal is human/deterministic, with no
artificial reasoning delay.

Presentation mode: collapsible navigation, larger readable content, reduced
technical clutter, visible policy/approval/execution stages and easy exit.
No automatic scroll without opt-in.

The EBC briefing shows six named acts in a vertical progress rail with a
focused content panel, presenter cues and explicit links to working screens.
On mobile, stack the rail and content without horizontal overflow. Preserve the
active incident when resuming the briefing. Clear the incident reference on a
source change or demo reset. Act VI links to actual recorded/readiness evidence
and states what is not verified; visiting the briefing never starts a scenario.

Future Knowledge & Context and Enterprise Data tabs will separate authoritative
records, analytical replicas and illustrative ontology; timestamps require
observed evidence. Agent Control Centre and AI Assurance will distinguish actual
identities, registry entries and results from illustrative governance. Don't
link to unavailable pages. Reference maps use authored, fixed SVGs; only the
operational agent network or ontology may use graph layout.

### Architecture Gallery

Architecture Gallery presentation diagrams use fixed SVG compositions as their visual source of truth. React provides interactivity and presentation controls. Automatic graph layout must not alter approved architecture diagrams.

Feature the AURORA 2.0 Platform Overview and open with it in EBC Presentation.
The AURORA 2.0 Platform Overview uses the approved dark and light SVG assets
supplied in `AURORA-architecture-svg/diagrams/`. These assets are the
authoritative visual source of truth. React provides navigation, presentation
and interaction, but must never regenerate or rearrange the approved diagram.

Keep the ecosystem map and the other original diagrams as numbered cards with
one-line descriptions, semantic icons and SVG previews. Use named layers and
even tiles with explicit text baselines, orthogonal routes or radial spokes.
Keep connector tips on the intended box edges and route them through clear
lanes rather than through unrelated tiles. Fit compact diagrams with a shared
scale limit so text and boxes do not grow just because a diagram is shorter.
Preserve the authored viewBox and aspect ratio on screen and on export.

Use graphite for engineering, blue for Azure runtime, violet for Foundry,
teal for Fabric, emerald for governance, amber for approval and red for denial.
The viewer, thumbnails and exports select the authored platform SVG for the
resolved light or dark theme. Do not recolour that pair or inherit app font
rendering settings into it. Other diagrams retain their shared light palette.
No theme change may change geometry, reflow labels or reset the running
presentation. Solid arrows are target runtime paths; dashed
lines show governance, and dotted lines show optional or conditional
relationships. Use official, permitted assets in the service drawer and neutral
icons otherwise. Display status and industry outcomes alongside the artwork;
do not paint deployment badges over the original labels.

Use focusable diagram controls and an equivalent services list for narrow
screens. Service selection opens a focus-trapped drawer with implementation
and maturity badges, a contextual example and a documentation link. EBC mode
minimizes chrome, preserves theme and keeps zoom, slide navigation and exit
available. Check rendered source attributes, uniform scaling and reference
screenshot diffs in both themes. See the
[gallery maintenance guide](docs/architecture-gallery.md).

## Components and states

AppShell, Sidebar, Header, PageHeader, KpiCard, StatusIndicator, AgentNetwork,
AgentDetailPanel, IncidentTimeline, SupplierComparisonTable, ApprovalPanel,
DataTable, ChartCard, EmptyState, ErrorState, LoadingSkeleton, ScenarioCard.
Keep connected business calculations in backend; isolated simulation uses fixed
scenario stubs. TanStack Query handles source-specific state, polling and
invalidation; clear it on source changes. Typed API contracts; no frontend credentials.

Every page: loading skeleton/status, meaningful empty state, actionable error
with retry, accessible controls, responsive layout and clear mutation feedback.
Use semantic links/buttons/labels/tables, skip link, visible keyboard focus,
ARIA live status and accessible dialogs. Icon-only controls require names.
No raw exceptions, lorem ipsum or nonfunctional buttons. Illustrative trends and
role activity are permitted only in visibly labeled Simulation mode.

Recharts axes include units and readable tooltips; do not truncate axes to
mislead. Provide text/table alternatives. Locale dates/currency use Intl.

## Motion, accessibility and validation

150-250ms purposeful opacity/transform transitions; reduced-motion disables
nonessential activity. No decorative loops, `transition: all` or flashing.
Dark native controls use `color-scheme`. Check WCAG AA text contrast.
Keyboard-only navigation, labeled form fields and touch-sized controls.

Validate all major pages at 1440x900, 1920x1080, 1280x800 and mobile; inspect
screenshots for hierarchy, overflow, alignment, typography and consistency.
Playwright covers navigation, server errors, proposal/approval/receipt and themes.
Keep a small visual regression baseline after a rendered design is approved.
Do not claim all visual acceptance gates are met before screenshot inspection.
