# Frontend design system (as implemented)

Evidence: `frontend/src/index.css:1-411`, `frontend/src/components/ui.tsx`,
`frontend/src/pages/Overview.tsx`, `frontend/src/features/architecture/architecture.css`
and `svg-palette.ts`. See [actual screenshots](screenshot-index.md).

## Branding and tokens

Product wordmark **AURORA**, shell subtitle **Autonomous Enterprise**,
entry headline **Your agents. Your data. Your choice.** and tagline
**Sense. Think. Collaborate. Act.** The angular orbit/node mark is
`frontend/public/branding/aurora.svg`: 56px entry, 40px sidebar, 28px guest
gallery, 26px theater header. A shared footer shows the requested attribution
and optionally the data/runtime provenance. Status remains textual rather
than solely color-coded.

| CSS variable | Dark | Light |
|---|---|---|
| `--canvas` | `#080f1e` | `#f7f9fc` |
| `--sidebar` | `#0c1424` | `#ffffff` |
| `--surface` | `#111c30` | `#ffffff` |
| `--elevated` | `#17253b` | `#f0f4fa` |
| `--border` | `#26364e` | `#e2e8f0` |
| `--text` | `#f1f5f9` | `#0f172a` |
| `--secondary` | `#94a3b8` | `#475569` |
| `--muted` | `#64748b` | `#475569` |
| `--primary` | `#3b82f6` | `#2563eb` |
| `--primary-light` | `#60a5fa` | `#2563eb` |
| `--intelligence` | `#8b5cf6` | `#6d28d9` |
| `--intelligence-text` | `#b7a0fd` | `#6d28d9` |
| `--collaboration` | `#14b8a6` | `#0f766e` |
| `--success` | `#34d399` | `#047857` |
| `--warning` | `#fbbf24` | `#b45309` |
| `--error` | `#f87171` | `#b91c1c` |

Root app components own boolean light state, toggle `.theme-light` at the
document root (`App.tsx`) and set native color-scheme. Not persisted on reload;
default dark. Tailwind v4 maps background/foreground/primary/border/muted to
CSS vars; classes and CSS `color-mix` implement most visual details. Chart
and React Flow styles consume the same vars. SVG diagrams use embedded authored
hexes and a light paint map; for example canvas `#080f1e → #ffffff`, text
`#f1f5f9 → #0f172a`, strokes `#7790b4 → #465f80`, azure
`#155da0 → #d1e6fb`, violet `#493880 → #e8e0fa`, emerald
`#11665e → #cceee4`. Positions and computed label typography are unchanged
between themes. Ecosystem tile outlines and dimmed highlights were tested for
contrast in light mode. Semantic mapping: engineering graphite, Azure blue,
Foundry violet, data teal, governance emerald, decision amber and denied red.

## Typography, spacing and layout

- Root 14px: `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  there are no checked-in webfont files or font CDN. Host fallback can vary.
  SVG uses `Inter,Segoe UI,Arial,sans-serif`. Technical IDs use
  `ui-monospace, SFMono-Regular, Menlo, monospace` at 11px and wrap.
- Common h1 30px/550, 1.3 line height, −0.9px; h2 16px/550, h3 14px/550;
  section heads 19px, generic card h2 13px (Overview 16px); uppercase eyebrow
  10px/600 with 1.7px tracking. Header/nav metadata often 9–12px; body line
  height 1.65. Picker headline 38px (30px small), gallery 29–47px clamp,
  numeric KPI 34px tabular (40px wide/presentation, 30px mobile); incident
  risk 30px and outcome amount 24–36px. Heavier `650` where state matters.
- Main centered at **1800px max**, 28px padding, 36px ≥1700 and 22px ≤1280,
  20×16px ≤760. Persistent sidebar sticky width 240px; 220px ≤1280, 200px
  ≤1050, hidden by default ≤760. Mobile overlay width `min(280px,90vw)`,
  close button; not a persistent 72px collapsed rail. Top bar is 64px,
  padding 28px horizontal (12px mobile), not CSS-sticky.
- Picker max 1050px, padding 64/32/32px; industry cards 76px minimum,
  two equal columns with 12px gaps then one ≤760. Guest gallery max 1512px
  with 22/30/28px padding. Responsive graph and timeline specialized layouts:
  three equal KPI cards, two-column overview at 1.2:1, three incident regions
  with 18px gaps, connected two regions + subsequent outcome row at ≤1280.
  Simulation overrides to three columns above 1050, single narrow stack.
  Cohort handoffs are two columns and four at ≥1440, with a mobile jump link
  to the outcome. Gallery additional cards have 3/2/1 columns at 1120/580px.
- Spacing is a collection of local pixel values (gaps 4–24px are common),
  not a standardized 12-column grid or all multiples of 8. Normal card radius
  10px, border 1px, padding 22px (26px wide, 18px mobile); incident cards
  pad 18px. Radius 8–12px across larger surfaces. Cards chiefly rely on borders.

## Components and states

| Pattern | Actual metrics/behavior |
|---|---|
| Buttons | `Button` uses `clsx` and `.button-{default,secondary,ghost,danger}`; base min 36px, radius 6px, 10×14px padding, 8px gap and 11px/550. Ghost min32, padding7; disabled opacity .45. Focus 2px primary outline with 4px offset on buttons, links, input/select. |
| Badges / attention | 10px/500, 4px dot, 4×8px pad, 5px radius, tinted CSS-var tone; status mapped independently (`RESOLVED`,`APPROVED`,`OBSERVED` success; `FAILED`,`DENIED`,`REJECTED` error; pending/blocked warning). Header health depends on actual API/simulation provenance, not AI readiness. |
| Tables and forms | Scroll wrapper, 11px rows, 9px headers, 13×14px th and 16×14px td, tabular amounts. Search and select URL state, outlined form surfaces; select min180px, 6px radius, 10×35×10×12px padding. ARIA labels, radio fieldsets and native form controls. |
| Charts | Retail uses Recharts ResponsiveContainer, nonanimated monotone area, thin dashed grid, 11px tick labels, USD tooltip/table, primary stroke and subtle gradient; chart 215px (255px wide). Market relative bars 3px high. Non-Retail shows operational baseline table. |
| Workforce | React Flow four authored positions, non-draggable 200px wide default nodes, 14px padding, radius10, 1.6-unit stroke, 400px canvas (300 mobile); compact 250px (290 wide, 200 mobile) with fewer controls. Role drawer from Radix Dialog; simulated active edges are not live traces. |
| Timeline/outcome | Roles use violet, blue, teal, amber respectively; 8px callouts with 3px accent border, CSS triangle, 13px takeaway and collapsible evidence; 220ms muted-opacity/4px reveal. Outcome card CSS adds visual tone, reason and provenance; light and dark both retain text. |
| Confirm / service drawer | Radix AlertDialog modal centered, max width 460px minus 32px viewport gutter, max85vh, 12px radius, pad28px, `0 20px 80px rgb(0 0 0 / 35%)`, overlay 65% black. Service drawer is right aligned, up to 425px, 100dvh, pad25, focus trapped/restored and vertical scroll. Fallback UI for no record or read failure. |
| Navigation and motion | Sidebar nav groups, active tint, skip-to-main, industry change and reset; source actions and actual pending approval indicator. CSS background/border/color transitions 180ms; reduced media disables animation, MotionConfig uses user preference. Loading is a labeled spinner, not a skeleton. Empty state uses inbox glyph; errors use `role=alert` and retry. |
| Presentation modes | Shell presentation hides sidebar, main max1700px, h1 34px and KPIs 40px. Distinct architecture EBC route hides normal chrome, shows counter/nav and presentation hotkeys, CSS viewport height limit, whole-SVG pan/zoom and optional Fullscreen API. |

**Spec versus reality:** `design.md` names unshipped Sales & Inventory,
Suppliers & Procurement, Evaluations and Demo Settings nav pages; collections
and controls are consolidated. Cards, type and main/rail dimensions differ
from the nominal 12-column/24px/72px design. There is no font asset, global
storyboard design-token package or general accessibility certification.
Gallery focus and keyboard tests do not imply all custom React Flow/mobile
navigation controls were validated with assistive technology. Diagrams adapt
fit scale to height rather than repacking nodes, so portrait/dense labels
can still require zoom on a laptop. Use the existing contrast/fit/caption
tests as evidence, not proof of WCAG coverage for the whole application.
