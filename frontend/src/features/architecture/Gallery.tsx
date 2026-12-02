import { useEffect } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Brain, Cpu, Database, GitBranch, Globe, Grid2X2, Layers3, Moon, Network, Presentation, ShieldCheck, Sun, Waypoints, Workflow, type LucideIcon } from 'lucide-react'
import { Link, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AppFooter, Badge, Button, Card, EmptyState, PageHeader } from '../../components/ui'
import { useDataMode } from '../../hooks/useDataMode'
import { ArchitecturePage as CurrentImplementation } from '../../pages/Operations'
import { isSimulationIndustryId, simulationIndustries } from '../../services/simulation-industries'
import { briefingPath, readBriefingAct } from '../briefing/context'
import { ArchitectureViewer } from './ArchitectureViewer'
import { SvgArchitectureThumbnail } from './components/SvgArchitectureThumbnail'
import { isArchitectureOutcome, type GalleryContext, type GalleryOrigin } from './context'
import { diagrams, diagramNumber, diagramPath } from './diagrams'
import type { Diagram } from './types'
import './architecture.css'

type ThemeControls = { light: boolean; onToggleTheme: () => void }

function useOrigin(): GalleryOrigin {
  const { state } = useLocation()
  const { mode, briefing } = useDataMode()
  if (!state || typeof state !== 'object') return {}
  const briefingAct = 'briefingAct' in state ? readBriefingAct(state.briefingAct) : undefined
  const incidentId = briefingAct ? (mode && briefing?.act === briefingAct ? briefing.incidentId : undefined)
    : 'incidentId' in state ? state.incidentId : undefined
  const industryPreview = 'industryPreview' in state ? state.industryPreview : undefined
  return {
    incidentId: typeof incidentId === 'string' && /^[a-z0-9-]{1,80}$/i.test(incidentId) ? incidentId : undefined,
    industryPreview: isSimulationIndustryId(industryPreview) ? industryPreview : undefined,
    briefingAct,
  }
}

function useIndustry(origin: GalleryOrigin) {
  const { mode, industry, industryId } = useDataMode()
  if (mode) return industry
  if (isSimulationIndustryId(origin.industryPreview)) return simulationIndustries[origin.industryPreview]
  return industryId !== 'retail' ? industry : undefined
}

const galleryIcons: Record<string, LucideIcon> = {
  'microsoft-ecosystem': Globe, 'solution-architecture': Layers3, 'agent-harness': Cpu, 'fabric-onelake': Database,
  'microsoft-iq': Brain, 'agent-365': Network, 'governed-connectivity': Waypoints, 'zero-trust-security': ShieldCheck,
  'autonomous-execution': Workflow, 'github-devsecops': GitBranch,
}

function GalleryCard({ diagram, index, origin, light }: { diagram: Diagram; index: number; origin: GalleryOrigin; light: boolean }) {
  const Icon = galleryIcons[diagram.id] ?? Layers3
  const { featured } = diagram
  return <Link className={`arch-gallery-card${featured ? ' arch-featured' : ''}`} data-tone={diagram.category}
    to={diagramPath(diagram)} state={origin} aria-label={`${diagramNumber(index)} — ${diagram.shortTitle}${featured ? ` · ${featured.action}` : ''}`}>
    <div className="arch-card-text">
      <div className="arch-card-index"><Icon size={20} aria-hidden="true" />{featured && <span className="eyebrow">{featured.category}</span>}<span>{diagramNumber(index)}</span></div>
      <h2>{diagram.shortTitle}{!featured && <ArrowRight className="arch-card-arrow" size={15} aria-hidden="true" />}</h2>
      {featured && <p className="arch-featured-subtitle">{diagram.subtitle}</p>}
      <p>{diagram.gallerySubtitle}</p>
      {featured && <span className="arch-explore">{featured.action} <ArrowRight size={17} aria-hidden="true" /></span>}
    </div>
    <SvgArchitectureThumbnail diagramId={diagram.id} light={light} />
  </Link>
}

function Gallery({ light }: { light: boolean }) {
  const [params] = useSearchParams()
  const current = params.get('tab') === 'current'
  const origin = useOrigin()
  const industry = useIndustry(origin)
  const { mode, briefing } = useDataMode()
  return <>
    <nav className="arch-tabs" aria-label="Architecture views">
      <Link to="/architecture" state={origin} aria-current={current ? undefined : 'page'}><Grid2X2 size={16} aria-hidden="true" /> Architecture Gallery</Link>
      <Link to="/architecture?tab=current" state={origin} aria-current={current ? 'page' : undefined}><BookOpen size={16} aria-hidden="true" /> Current Implementation</Link>
      {origin.briefingAct
        ? <Link className="arch-origin-link" to={briefingPath(origin.briefingAct)}><ArrowLeft size={15} aria-hidden="true" /> Return to EBC briefing</Link>
        : origin.incidentId && <Link className="arch-origin-link" to={`/incidents/${origin.incidentId}`}><ArrowLeft size={15} aria-hidden="true" /> Return to incident</Link>}
    </nav>
    {current ? <>
      <p className="arch-current-scope">Browser simulation available · Connected Retail rehearsal is local only · No verified Connected Azure deployment.</p>
      <CurrentImplementation />
    </> : <>
      <section className="arch-gallery-hero">
        <PageHeader eyebrow="Microsoft Agentic Enterprise Platform" title="The architecture behind autonomy"
          description="Explore the Microsoft technology ecosystem enabling intelligent, connected, secure and governed autonomous enterprises." />
        <div className="arch-hero-meta"><Badge tone="teal">Microsoft Reference Architecture</Badge>
          <span>{industry ? `AURORA ${industry.name}` : 'Enterprise overview'} · {mode ? 'Demo context preserved' : 'No demo connection required'}</span>
        </div>
        <div className="arch-hero-actions">
          <Link className="button button-default" to="/architecture/presentation" state={origin}><Presentation size={17} aria-hidden="true" /> Start EBC Presentation</Link>
          <Link className="button button-secondary" to="/architecture?tab=current" state={origin}>View Current Implementation</Link>
          {!origin.briefingAct && <Link className="button button-secondary" to={briefingPath(briefing?.act)}>Six-act EBC briefing</Link>}
        </div>
      </section>
      <GalleryCard diagram={diagrams[0]} index={0} origin={origin} light={light} />
      <div className="arch-gallery-grid">{diagrams.slice(1).map((diagram, i) => <GalleryCard diagram={diagram} index={i + 1} origin={origin} light={light} key={diagram.id} />)}</div>
    </>}
  </>
}

function DiagramRoute({ light, onToggleTheme, presentation = false }: ThemeControls & { presentation?: boolean }) {
  const { diagramId } = useParams()
  const index = diagramId ? diagrams.findIndex((diagram) => diagram.id === diagramId) : 0
  const diagram = diagrams[index]
  const origin = useOrigin()
  const industry = useIndustry(origin)
  const { simulationLevel, api, mode } = useDataMode()
  const outcome = useQuery({
    queryKey: ['architecture-outcome', origin.incidentId ?? 'recent'],
    enabled: diagram?.id === 'autonomous-execution' && mode !== null,
    queryFn: async () => {
      const id = origin.incidentId ?? (await api.incidents()).find((incident) => isArchitectureOutcome(incident.status))?.id
      if (!id) return null
      const incident = await api.incident(id)
      return isArchitectureOutcome(incident.status) ? incident : null
    },
  })
  const context: GalleryContext = { industry, incident: outcome.data ?? undefined, level: outcome.data?.autonomy_level ?? simulationLevel, source: mode }
  if (!diagram) return <Card><EmptyState title="Architecture diagram not found"><Link to="/architecture" state={origin}>Return to Architecture Gallery</Link></EmptyState></Card>
  return <ArchitectureViewer key={diagram.id} diagram={diagram} index={index} context={context}
    light={light} onToggleTheme={onToggleTheme} presentation={presentation} origin={origin} outcomeFailed={outcome.isError} />
}

function ArchitectureRoutes(theme: ThemeControls) {
  return <Routes>
    <Route index element={<Gallery light={theme.light} />} />
    <Route path="presentation" element={<DiagramRoute {...theme} presentation />} />
    <Route path="presentation/:diagramId" element={<DiagramRoute {...theme} presentation />} />
    <Route path=":diagramId" element={<DiagramRoute {...theme} />} />
    <Route path="*" element={<Card><EmptyState title="Architecture page not found"><Link to="/architecture">Return to Architecture Gallery</Link></EmptyState></Card>} />
  </Routes>
}

export default function ArchitectureFeature({ light, onToggleTheme }: ThemeControls) {
  const { mode } = useDataMode()
  const { pathname, search } = useLocation()
  const theater = /^\/architecture\/presentation(?:\/|$)/.test(pathname)
  useEffect(() => { window.scrollTo(0, 0) }, [pathname, search])
  if (mode) return <ArchitectureRoutes light={light} onToggleTheme={onToggleTheme} />
  return <main className={`arch-guest ${theater ? 'arch-guest-presentation' : ''}`}>
    {!theater && <header className="arch-guest-header">
      <Link className="button button-ghost" to="/"><ArrowLeft size={16} aria-hidden="true" /> Choose industry</Link>
      <span className="arch-ebc-brand"><img src="/branding/aurora.svg" width={28} height={28} alt="" /> AURORA</span>
      <Button type="button" variant="ghost" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={onToggleTheme}>
        {light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
      </Button>
    </header>}
    <ArchitectureRoutes light={light} onToggleTheme={onToggleTheme} />
    {!theater && <AppFooter note="Reference architecture. No services activated." />}
  </main>
}
