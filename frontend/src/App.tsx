import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Activity, ArrowUpRight, Bell, Bot, ChevronRight, CircleHelp, Cloud, Database, Expand, FileCheck2, Gauge, GitBranch, Menu, Moon, PanelLeftClose, Play, Presentation, Siren, Sun, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { createApi } from './services/api'
import { OverviewPage } from './pages/Overview'
import { IncidentPage, IncidentsPage } from './pages/Incidents'
import { ApprovalsPage } from './pages/Approvals'
import { EnterprisePage } from './pages/Enterprise'
import { ObservabilityPage, SimulatorPage, WorkforcePage } from './pages/Operations'
import { AppFooter, Badge, Button, Card, EmptyState, Loading } from './components/ui'
import { DataModeContext, useDataMode, type ModeDestination } from './hooks/useDataMode'
import { ModePicker, ConnectionFailover } from './components/ModePicker'
import { DemoResetFeedback, ResetDemoButton } from './components/SimulationControls'
import { isRehearsalPath, isWorkspacePath, simulationBasePath, simulationIndustryFromPath, type DataMode } from './services/data-source'
import { resetSimulation, SimulationError } from './services/simulation'
import { defaultSimulationAutonomyLevel, type SimulationAutonomyLevel } from './services/simulation-autonomy'
import { simulationIndustries, type SimulationIndustryId } from './services/simulation-industries'
import { briefingPath, type BriefingProgress } from './features/briefing/context'
import './index.css'

const ArchitectureFeature = lazy(() => import('./features/architecture/Gallery'))
const architecture = (light: boolean, onToggleTheme: () => void) =>
  <Suspense fallback={<Loading />}><ArchitectureFeature light={light} onToggleTheme={onToggleTheme} /></Suspense>
const ConnectedReadiness = lazy(() => import('./features/platform/ConnectedReadiness'))
const readiness = <Suspense fallback={<Loading />}><ConnectedReadiness /></Suspense>
const Briefing = lazy(() => import('./features/briefing/Briefing'))
const briefingView = (light: boolean, onToggleTheme: () => void) =>
  <Suspense fallback={<Loading />}><Briefing light={light} onToggleTheme={onToggleTheme} /></Suspense>

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5000 } } })
const navigation = [
  { section: 'Command Centre', items: [{ path: '/', name: 'Executive Overview', icon: Gauge }, { path: '/agents', name: 'Agent Workforce', icon: Bot }, { path: '/incidents', name: 'Business Incidents', icon: Siren }, { path: '/approvals', name: 'Approval Centre', icon: FileCheck2 }] },
  { section: 'Enterprise Intelligence', items: [{ path: '/enterprise', name: 'Enterprise Data', icon: Database }] },
  { section: 'Agent Governance', items: [{ path: '/observability', name: 'Agent Observability', icon: Activity }] },
  { section: 'Microsoft Ecosystem', items: [{ path: '/architecture', name: 'Architecture Gallery', icon: GitBranch }, { path: '/readiness', name: 'Connected Readiness', icon: Cloud }] },
  { section: 'Demonstration', items: [{ path: '/simulator', name: 'Scenario Simulator', icon: Play }, { path: '/briefing', name: 'EBC Briefing', icon: Presentation }] },
]

function Shell({ light, onToggleTheme }: { light: boolean; onToggleTheme: () => void }) {
  const { api, mode, choose, industry, briefing } = useDataMode()
  const simulated = mode === 'simulation'
  const [presentation, setPresentation] = useState(false)
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, refetchInterval: 15000 })
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, refetchInterval: 10000 })
  const isGallery = /^\/architecture(?:\/|$)/.test(location.pathname)
  const theater = /^\/architecture\/presentation(?:\/|$)/.test(location.pathname)
  const current = isGallery ? 'Architecture Gallery' : navigation.flatMap((group) => group.items).find((item) => item.path === location.pathname)?.name ?? 'Incident Detail'
  return <div className={`app-shell ${light ? 'theme-light' : ''} ${presentation ? 'presentation-mode' : ''}${theater ? ' architecture-presenting' : ''}`}>
    <a className="skip-link" href="#main-content">Skip to Main Content</a>
    <aside className={`sidebar ${menu ? 'mobile-open' : ''}`} aria-label="Main navigation">
      <Link to="/" className="brand" onClick={() => setMenu(false)}><img src="/branding/aurora.svg" width="40" height="40" alt="" /><span><strong translate="no">AURORA <span className="brand-version">2.0</span></strong><small>Agentic Enterprise Experience</small></span></Link>
      <div className="workspace-switch"><span className="workspace-mark">AE</span><div><strong>{simulated ? `AURORA ${industry.name}` : 'Enterprise Command'}</strong><small>{industry.scope}</small></div></div>
      <nav>{navigation.map((group) => <div className="nav-group" key={group.section}><p>{group.section}</p>{group.items.map(({ path, name, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenu(false)}><Icon size={18} aria-hidden="true" /><span>{name}</span>{path === '/approvals' && !!overview.data?.pending_approvals && <span className="nav-count">{overview.data.pending_approvals}</span>}</NavLink>)}</div>)}</nav>
      <div className="sidebar-bottom"><div className="environment-card"><span className="status-dot" /><div><strong>{simulated ? 'Simulation Mode' : 'Connected Backend'}</strong><small>{simulated ? 'Browser data & agent stubs' : 'Source: configured backend'}</small></div></div><Button variant="ghost" className="change-source" onClick={() => choose(null)}><Database size={15} />Change Data Source</Button><Link to="/architecture"><CircleHelp size={16} />How AURORA Works<ArrowUpRight size={14} /></Link><p>Sense. Think. Collaborate. Act.</p></div>
      <Button className="mobile-close" variant="ghost" aria-label="Close navigation" onClick={() => setMenu(false)}><X size={20} /></Button>
    </aside>
    <div className="main-shell">
      <header className="app-header"><div className="header-breadcrumb"><Button variant="ghost" className="mobile-menu" aria-label="Open navigation" onClick={() => setMenu(true)}><Menu size={20} /></Button><span>AURORA</span><ChevronRight size={13} /><strong>{current}</strong></div>
        <div className="header-actions"><Badge tone={simulated || health.isPending ? 'warning' : health.isError ? 'error' : 'success'}>{simulated ? 'Simulation · stubs' : health.isError ? 'API unavailable' : health.isPending ? 'Connecting' : 'Local API connected'}</Badge>
          <Button variant="ghost" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={onToggleTheme}>{light ? <Moon size={18} /> : <Sun size={18} />}</Button>
          <Button variant="ghost" aria-label={presentation ? 'Exit presentation mode' : 'Enter presentation mode'} onClick={() => setPresentation(!presentation)}>{presentation ? <PanelLeftClose size={18} /> : <Expand size={18} />}</Button>
          <Link className="notification-link" to="/approvals" aria-label={`${overview.data?.pending_approvals ?? 0} pending approvals`}><Bell size={18} />{!!overview.data?.pending_approvals && <span />}</Link>
          <div className="user-avatar" title={simulated ? 'Simulated demo operator' : 'Local developer · Administrator'}>{simulated ? 'DE' : 'LD'}</div>
        </div>
      </header>
      <main id="main-content"><div className={`source-ribbon ${simulated ? 'source-simulation' : ''}`}>
        <span>{simulated ? `SIMULATION · ${industry.name.toUpperCase()}` : 'CONNECTED DATA'}</span>
        <p role="status">{simulated ? 'All business data, agent activity and outcomes are simulated. No Azure or backend calls.' : `${health.data?.data ?? 'Backend'} data · ${health.data?.environment ?? 'Checking environment'} · AI availability is separate from API connectivity.`}</p>
        <div className="source-actions">
          {briefing && location.pathname !== '/briefing' && <Link className="button button-ghost" to={briefingPath(briefing.act)}>Resume EBC briefing</Link>}
          {simulated && <ResetDemoButton />}<Button variant="ghost" onClick={() => choose(null)}>{simulated ? 'Change Industry' : 'Change Source'}</Button>
        </div>
      </div><DemoResetFeedback /><ConnectionFailover /><Routes>
        <Route path="/" element={<OverviewPage />} /><Route path="/agents" element={<WorkforcePage />} />
        <Route path="/incidents" element={<IncidentsPage />} /><Route path="/incidents/:id" element={<IncidentPage />} />
        <Route path="/approvals" element={<ApprovalsPage />} /><Route path="/enterprise" element={<EnterprisePage />} />
        <Route path="/simulator" element={<SimulatorPage />} /><Route path="/observability" element={<ObservabilityPage />} />
        <Route path="/architecture/*" element={architecture(light, onToggleTheme)} />
        <Route path="/readiness" element={readiness} />
        <Route path="/briefing" element={briefingView(light, onToggleTheme)} />
        <Route path="*" element={<Card><EmptyState title="Page not found"><Link to="/">Return to Executive Overview</Link></EmptyState></Card>} />
      </Routes><AppFooter note={simulated ? 'Simulation only. No actual model calls.' : 'Local backend rehearsal. No live model calls.'} /></main>
    </div>
  </div>
}

export default function App() {
  const [light, setLight] = useState(true)
  const [mode, setMode] = useState<DataMode | null>(null)
  const [industryId, setIndustryId] = useState(() => simulationIndustryFromPath(window.location.pathname))
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const [simulationLevel, setSimulationLevel] = useState<SimulationAutonomyLevel>(defaultSimulationAutonomyLevel)
  const [demoEpoch, setDemoEpoch] = useState(0)
  const [demoResetFeedback, setDemoResetFeedback] = useState<{ success: boolean; message: string } | null>(null)
  const [briefing, setBriefing] = useState<BriefingProgress | null>(null)
  const clearBriefingIncident = useCallback(() => {
    setBriefing((progress) => progress?.incidentId ? { act: progress.act } : progress)
  }, [])
  const base = mode === 'simulation' ? simulationBasePath(industryId) : mode === null
    ? simulationBasePath(simulationIndustryFromPath(window.location.pathname)) : ''
  const industry = mode === 'connected' ? simulationIndustries.retail : simulationIndustries[industryId]
  const api = useMemo(() => createApi(mode === 'simulation' ? { mode, industry: industryId } : { mode: 'connected' }), [mode, industryId])
  const toggleTheme = () => setLight((previous) => !previous)
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('theme-light', light)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--canvas').trim())
    return () => root.classList.remove('theme-light')
  }, [light])
  const selectIndustry = (id: SimulationIndustryId) => {
    setIndustryId(id)
    setDemoResetFeedback(null)
  }
  const choose = (next: DataMode | null, destination?: ModeDestination) => {
    client.clear()
    clearBriefingIncident()
    const nextBase = next === 'simulation' || destination?.kind === 'readiness' ? simulationBasePath(industryId) : ''
    if (next === null && destination?.kind === 'readiness') {
      window.history.replaceState(null, '', `${nextBase}/readiness`)
    } else if (mode === null && next === 'connected' && destination?.kind === 'resume' && isRehearsalPath(destination.path)) {
      window.history.replaceState(null, '', destination.path)
    } else if (mode !== null || window.location.pathname === `${base}/readiness` || !isWorkspacePath(window.location.pathname, nextBase)) {
      window.history.replaceState(null, '', `${nextBase}/`)
    }
    setConnectionError(null)
    setDemoResetFeedback(null)
    setSimulationLevel(defaultSimulationAutonomyLevel)
    setMode(next)
  }
  const resetDemo = () => {
    try { resetSimulation(industryId) }
    catch (error) {
      if (!(error instanceof SimulationError)) throw error
      setDemoResetFeedback({ success: false, message: error.message })
      return
    }
    client.clear()
    clearBriefingIncident()
    window.history.replaceState(null, '', `${simulationBasePath(industryId)}/`)
    setSimulationLevel(defaultSimulationAutonomyLevel)
    setDemoEpoch((epoch) => epoch + 1)
    setDemoResetFeedback({ success: true, message: `Demo reset. Original sample data restored for AURORA ${industry.name}. Other industries and connected data were not touched.` })
  }
  useEffect(() => {
    if (mode !== 'connected') return
    const listener = (event: Event) => { if (event instanceof CustomEvent && typeof event.detail === 'string') setConnectionError(event.detail) }
    window.addEventListener('aurora:connection-failed', listener)
    return () => window.removeEventListener('aurora:connection-failed', listener)
  }, [mode])
  useEffect(() => {
    const onHistory = () => {
      if (isWorkspacePath(window.location.pathname, base)) return
      client.clear()
      clearBriefingIncident()
      setMode(null)
      setIndustryId(simulationIndustryFromPath(window.location.pathname))
      setDemoResetFeedback(null)
    }
    window.addEventListener('popstate', onHistory)
    return () => window.removeEventListener('popstate', onHistory)
  }, [base, clearBriefingIncident])
  return <QueryClientProvider client={client}><DataModeContext.Provider value={{
    api, industry, industryId, selectIndustry, mode, choose, connectionError, clearConnectionError: () => setConnectionError(null),
    simulationLevel, setSimulationLevel, resetDemo, demoResetFeedback,
    briefing, setBriefing,
  }}><MotionConfig reducedMotion="user">
    <BrowserRouter key={`${mode}-${base}-${demoEpoch}`} basename={base || '/'}>
      {mode ? <Shell light={light} onToggleTheme={toggleTheme} /> : <Routes>
        <Route path="/architecture/*" element={architecture(light, toggleTheme)} />
        <Route path="/readiness" element={readiness} />
        <Route path="/briefing" element={briefingView(light, toggleTheme)} />
        <Route path="*" element={<ModePicker light={light} onToggleTheme={toggleTheme} />} />
      </Routes>}
    </BrowserRouter>
  </MotionConfig></DataModeContext.Provider></QueryClientProvider>
}
