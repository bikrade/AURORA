import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Expand, Focus, Info, Minus, Moon, Pause, Play, Plus, RotateCcw, Sun, X } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button } from '../../components/ui'
import { briefingPath } from '../briefing/context'
import { ArchitecturePresentation } from './components/ArchitecturePresentation'
import { SvgArchitectureViewer, type SvgViewportHandle } from './components/SvgArchitectureViewer'
import { AgentInventory, ExecutionEvidence } from './BriefingEvidence'
import { diagrams, diagramNumber, diagramPath } from './diagrams'
import { autonomyHighlight, industryRoleName, type GalleryContext, type GalleryOrigin } from './context'
import { exportDiagram } from './export'
import { getService, isServiceId } from './services'
import { ServiceDetailsDrawer } from './components/ServiceDetailsDrawer'
import { getSvgAsset } from './svg-assets'
import type { Diagram, Node } from './types'

export function ArchitectureViewer({ diagram, index, light, onToggleTheme, presentation, context, origin, outcomeFailed }: {
  diagram: Diagram; index: number; light: boolean; onToggleTheme: () => void; presentation: boolean; context: GalleryContext; origin: GalleryOrigin; outcomeFailed: boolean
}) {
  const [nodes, setNodes] = useState<Node[]>([])
  const [selected, setSelected] = useState<Node>()
  const [status, setStatus] = useState(false)
  const [walkthrough, setWalkthrough] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement)
  const [notice, setNotice] = useState('')
  const artwork = useRef<SvgViewportHandle>(null)
  const trigger = useRef<Element | null>(null)
  const navigate = useNavigate()
  const stage = diagram.steps[walkthrough]
  const execution = diagram.id === 'autonomous-execution'
  const related = selected && diagram.id === 'agent-harness'
    ? new Set([selected.id, 'model', ...nodes.filter((node) => getService(selected.service).related?.includes(node.service)).map((node) => node.id)])
    : undefined
  const allowed = execution && context.source ? autonomyHighlight(context) : undefined
  const highlights = related ?? (stage ? new Set(stage.nodes.filter((id) => !allowed || allowed.has(id))) : allowed)
  const last = diagram.steps.length - 1
  const zoom = useCallback((action: 'in' | 'out' | 'fit') => {
    if (action === 'in') artwork.current?.zoomIn()
    else if (action === 'out') artwork.current?.zoomOut()
    else artwork.current?.fit()
  }, [])

  const toggleFullscreen = useCallback(async () => {
    setNotice('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen()
      else setNotice('Your browser does not support full screen. The in-app presentation is still available.')
    } catch { setNotice('Full screen was denied by your browser. Use in-app presentation mode instead.') }
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      if (walkthrough >= last) {
        setPlaying(false)
        setWalkthrough(-1)
      } else setWalkthrough(walkthrough + 1)
    }, 3500)
    return () => clearTimeout(timer)
  }, [playing, walkthrough, last])

  const openNode = (node: Node, element: Element) => { trigger.current = element; setSelected(node) }
  const selectStep = (index: number) => { setPlaying(false); setWalkthrough(walkthrough === index ? -1 : index) }
  const previous = diagrams[index - 1], next = diagrams[index + 1]
  const reset = () => { setWalkthrough(-1); setPlaying(false); setStatus(false); zoom('fit') }
  const save = async (format: 'svg' | 'png') => {
    const svg = artwork.current?.getSvg()
    if (!svg) { setNotice('The diagram has not loaded. Open it again before exporting.'); return }
    setNotice('')
    try { await exportDiagram(getSvgAsset(diagram.id, light).markup.__html, svg, diagram.id, format) }
    catch { setNotice(`Could not export the ${format.toUpperCase()} image. Try SVG export or use a browser screenshot.`) }
  }
  const exitFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => setNotice('Use Escape to leave browser full screen.'))
  }
  const returnPath = origin.briefingAct ? briefingPath(origin.briefingAct) : '/architecture'
  const returnState = origin.briefingAct ? undefined : origin
  const themeAction = <Button type="button" variant="ghost" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={onToggleTheme}>
    {light ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
  </Button>
  const nav = <nav className="arch-view-navigation" aria-label="Diagram navigation">
    {previous ? <Link className="button button-secondary" to={diagramPath(previous, presentation)} state={origin} aria-label="Previous diagram"><ArrowLeft size={16} aria-hidden="true" /> Previous</Link>
      : <Button type="button" disabled variant="secondary" aria-label="Previous diagram"><ArrowLeft size={16} aria-hidden="true" /> Previous</Button>}
    <span className="arch-slide-counter" aria-live="polite">{diagramNumber(index)} <span>/ {diagrams.length}</span></span>
    {next ? <Link className="button button-secondary" to={diagramPath(next, presentation)} state={origin} aria-label="Next diagram">Next <ArrowRight size={16} aria-hidden="true" /></Link>
      : <Button type="button" disabled variant="secondary" aria-label="Next diagram">Next <ArrowRight size={16} aria-hidden="true" /></Button>}
  </nav>
  return <article className={`arch-viewer${presentation ? ' arch-ebc' : ''}`}>
    <header className="arch-view-header">
      <div>
        <div className="arch-view-badges">
          {presentation && <span className="arch-ebc-brand"><img src="/branding/aurora.svg" width={26} height={26} alt="" /> AURORA · EBC</span>}
          <Badge tone="teal">Microsoft Reference Architecture</Badge>
          {(presentation || fullscreen) && context.source && <Badge tone={context.source === 'simulation' ? 'warning' : 'neutral'}>
            {context.source === 'simulation' ? 'Simulation' : 'Local Retail rehearsal'}
          </Badge>}
          <span className="secondary">{context.industry ? `AURORA ${context.industry.name}` : 'Enterprise overview'}</span>
        </div>
        <h1 className="arch-screen-heading">{diagram.title}</h1>
      </div>
      <Link className="button button-ghost" onClick={exitFullscreen} to={returnPath} state={returnState}>
        {presentation && !origin.briefingAct ? <X size={17} aria-hidden="true" /> : <ArrowLeft size={17} aria-hidden="true" />}
        {origin.briefingAct ? 'Return to EBC briefing' : presentation ? 'Exit EBC presentation' : 'Return to gallery'}
      </Link>
    </header>
    <div className="arch-toolbar">
      {nav}
      <div className="arch-view-tools" aria-label="Diagram controls">
        <Button type="button" variant="ghost" aria-label="Zoom out" onClick={() => zoom('out')}><Minus size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" aria-label="Zoom in" onClick={() => zoom('in')}><Plus size={17} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" aria-label="Fit to view" onClick={() => zoom('fit')}><Focus size={17} aria-hidden="true" /> <span>Fit</span></Button>
        <Button type="button" variant="ghost" aria-label="Reset view" onClick={reset}><RotateCcw size={16} aria-hidden="true" /></Button>
        {(presentation || fullscreen) && themeAction}
        <Button type="button" variant="secondary" aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} onClick={() => void toggleFullscreen()}><Expand size={17} aria-hidden="true" /> <span>{fullscreen ? 'Exit full screen' : 'Full screen'}</span></Button>
      </div>
    </div>
    {presentation && <ArchitecturePresentation index={index} total={diagrams.length} dialogOpen={!!selected}
      onMove={(target) => { const next = diagrams[target]; if (next && next.id !== diagram.id) navigate(diagramPath(next, true), { state: origin }) }}
      onFullscreen={() => void toggleFullscreen()} onExit={() => navigate(returnPath, { state: returnState })} onZoom={zoom} />}
    {execution && <p className="arch-reference-note">The outcomes printed in the reference SVG are illustrative, not recorded results.</p>}
    {diagram.id === 'agent-365' && <p className="arch-reference-note">Example agent inventory. No live registration, identity or telemetry is implied.</p>}
    {diagram.id === 'microsoft-iq' && <p className="arch-reference-note">Web IQ is an optional external grounding integration, separate from enterprise IQ.</p>}
    <div className="arch-canvas-frame">
      <SvgArchitectureViewer ref={artwork} title={diagram.title} diagramId={diagram.id} light={light}
        highlight={highlights} selected={selected?.id} onSelect={openNode} onIndex={setNodes} activeStep={walkthrough}
        onSelectStep={selectStep} />
    </div>
    <div className="arch-view-caption">
      <p className="arch-caption"><Info size={15} aria-hidden="true" />{diagram.id === 'microsoft-ecosystem' ? 'Build. Experience. Govern. Reason. Connect. Ground. Execute. Secure.' : 'Drag to pan. Pinch, Ctrl + scroll, or use the zoom buttons to inspect.'}</p>
      <ul className="arch-legend" aria-label="Connector legend">
        <li><i /> Runtime flow</li><li><i data-kind="governance" /> Governance</li><li><i data-kind="optional" /> Optional / conditional</li>
      </ul>
    </div>
    <div className="arch-inspector-bar">
      <label className="arch-status-toggle"><input type="checkbox" checked={status} onChange={(event) => setStatus(event.target.checked)} />Show AURORA Implementation Status</label>
      <details className="arch-export"><summary>Export diagram</summary><div>
        <Button type="button" variant="secondary" onClick={() => void save('svg')}>Export SVG</Button>
        <Button type="button" variant="secondary" onClick={() => void save('png')}>Export PNG</Button>
      </div></details>
      {diagram.steps.length > 0 && <Button type="button" variant="secondary" aria-expanded={walkthrough >= 0}
        onClick={() => { setPlaying(false); setWalkthrough(walkthrough < 0 ? 0 : -1) }}>{diagram.walkthroughLabel ?? 'Walkthrough'}</Button>}
      {!presentation && <Link className="button button-ghost" to={diagramPath(diagram, true)} state={origin}>Present this diagram</Link>}
    </div>
    {notice && <p className="arch-caveat" role="alert">{notice}</p>}
    {stage && <section className="arch-walkthrough card" aria-label="Conceptual walkthrough">
      <div><p className="eyebrow">Conceptual walkthrough · not live activity</p>
        <label>Step <select aria-label="Walkthrough step" value={walkthrough} onChange={(event) => { setPlaying(false); setWalkthrough(Number(event.target.value)) }}>
          {diagram.steps.map((item, i) => <option value={i} key={item.title}>{item.title}</option>)}
        </select></label><p className="secondary" aria-live="polite">{stage.message}</p></div>
      <div className="arch-step-controls">
        <Button type="button" variant="ghost" aria-label="Previous step" disabled={walkthrough === 0} onClick={() => { setPlaying(false); setWalkthrough(walkthrough - 1) }}><ArrowLeft size={16} aria-hidden="true" /></Button>
        <Button type="button" variant="secondary" onClick={() => { if (walkthrough === last) setWalkthrough(0); setPlaying(!playing) }}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}{playing ? 'Pause' : 'Play'}
        </Button>
        <Button type="button" variant="ghost" aria-label="Next step" disabled={walkthrough === last} onClick={() => { setPlaying(false); setWalkthrough(walkthrough + 1) }}><ArrowRight size={16} aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" onClick={() => { setPlaying(false); setWalkthrough(walkthrough === last ? -1 : 0) }}>
          {walkthrough === last ? 'Finish walkthrough' : 'Restart'}
        </Button>
      </div>
    </section>}
    {execution && <ExecutionEvidence context={context} failed={outcomeFailed} />}
    {diagram.id === 'agent-365' && <AgentInventory context={context} />}
    <details className="arch-additional card"><summary><BookOpen size={16} aria-hidden="true" /> Presenter notes</summary>
      <p><strong>{diagram.takeaway}</strong></p><ul>{diagram.talkingPoints.map((point) => <li key={point}>{point}</li>)}</ul><p className="secondary">{diagram.transition}</p>
    </details>
    <details className="arch-additional card" open={status || (diagram.id === 'zero-trust-security' && !!stage) || undefined}><summary>Browse diagram services</summary><div className="arch-service-list">
      {[...nodes, ...(diagram.id === 'zero-trust-security' ? [...new Set((stage ? [stage] : diagram.steps).flatMap(({ nodes }) => nodes))]
        .filter(isServiceId).map((id) => {
          const service = getService(id)
          return { id, service: id, label: service.name, subtext: service.subtext, bullets: [] }
        }) : [])].map((node) => <Button key={node.id} type="button" variant="secondary" onClick={(event) => openNode(node, event.currentTarget)}>
        <span>{industryRoleName(node.id, context) ?? node.label}</span><small>{node.subtext}</small>
        {status && <Badge>{getService(node.service).status}</Badge>}
      </Button>)}
    </div></details>
    {origin.incidentId && <Link className="button button-secondary arch-return" to={`/incidents/${origin.incidentId}`} onClick={exitFullscreen}><ArrowLeft size={16} aria-hidden="true" />Return to incident</Link>}
    <ServiceDetailsDrawer node={selected} context={context} themeAction={themeAction} onClose={() => setSelected(undefined)} restoreFocus={() => {
      const target = trigger.current
      if (target?.isConnected && (target instanceof HTMLElement || target instanceof SVGElement)) target.focus()
      else if (target instanceof SVGElement) {
        const key = target.getAttribute('data-arch-key')
        if (key) artwork.current?.getSvg()?.querySelector<SVGElement>(`[role="button"][data-arch-key="${CSS.escape(key)}"]`)?.focus()
      }
    }} />
  </article>
}
