import { useEffect, useState } from 'react'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Activity, ArrowUpRight, Bell, Bot, ChevronRight, CircleHelp, Database, Expand, FileCheck2, Gauge, GitBranch, Menu, Moon, PanelLeftClose, Play, ShieldCheck, Siren, Sun, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import { api } from './services/api'
import { OverviewPage } from './pages/Overview'
import { IncidentPage, IncidentsPage } from './pages/Incidents'
import { ApprovalsPage } from './pages/Approvals'
import { EnterprisePage } from './pages/Enterprise'
import { ArchitecturePage, ObservabilityPage, SimulatorPage, WorkforcePage } from './pages/Operations'
import { Badge, Button, Card, EmptyState } from './components/ui'
import { DataModeContext, useDataMode } from './hooks/useDataMode'
import { ModePicker, ConnectionFailover } from './components/ModePicker'
import { DemoResetFeedback, ResetDemoButton } from './components/SimulationControls'
import { setDataMode, type DataMode } from './services/data-source'
import { resetSimulation, SimulationError } from './services/simulation'
import { defaultSimulationAutonomyLevel, type SimulationAutonomyLevel } from './services/simulation-autonomy'
import './index.css'

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 5000 } } })
const navigation = [
  { section: 'Command Centre', items: [{ path: '/', name: 'Executive Overview', icon: Gauge }, { path: '/agents', name: 'Agent Workforce', icon: Bot }, { path: '/incidents', name: 'Business Incidents', icon: Siren }, { path: '/approvals', name: 'Approval Centre', icon: FileCheck2 }] },
  { section: 'Enterprise', items: [{ path: '/enterprise', name: 'Enterprise Data', icon: Database }] },
  { section: 'Intelligence', items: [{ path: '/observability', name: 'Agent Observability', icon: Activity }, { path: '/architecture', name: 'Architecture', icon: GitBranch }] },
  { section: 'Demonstration', items: [{ path: '/simulator', name: 'Scenario Simulator', icon: Play }] },
]

function Shell() {
  const { mode, choose } = useDataMode()
  const simulated = mode === 'simulation'
  const [light, setLight] = useState(false)
  const [presentation, setPresentation] = useState(false)
  const [menu, setMenu] = useState(false)
  const location = useLocation()
  useEffect(() => { document.documentElement.classList.toggle('theme-light', light); return () => document.documentElement.classList.remove('theme-light') }, [light])
  const health = useQuery({ queryKey: ['health'], queryFn: api.health, refetchInterval: 15000 })
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, refetchInterval: 10000 })
  const current = navigation.flatMap((group) => group.items).find((item) => item.path === location.pathname)?.name ?? 'Incident Detail'
  return <div className={`app-shell ${light ? 'theme-light' : ''} ${presentation ? 'presentation-mode' : ''}`}>
    <a className="skip-link" href="#main-content">Skip to Main Content</a>
    <aside className={`sidebar ${menu ? 'mobile-open' : ''}`} aria-label="Main navigation">
      <Link to="/" className="brand" onClick={() => setMenu(false)}><img src="/branding/aurora.svg" width="40" height="40" alt="" /><span><strong translate="no">AURORA</strong><small>Autonomous Enterprise</small></span></Link>
      <div className="workspace-switch"><span className="workspace-mark">AE</span><div><strong>Enterprise Command</strong><small>Asia retail & distribution</small></div><ChevronRight size={14} /></div>
      <nav>{navigation.map((group) => <div className="nav-group" key={group.section}><p>{group.section}</p>{group.items.map(({ path, name, icon: Icon }) => <NavLink key={path} to={path} end={path === '/'} onClick={() => setMenu(false)}><Icon size={18} aria-hidden="true" /><span>{name}</span>{path === '/approvals' && !!overview.data?.pending_approvals && <span className="nav-count">{overview.data.pending_approvals}</span>}</NavLink>)}</div>)}</nav>
      <div className="sidebar-bottom"><div className="environment-card"><span className="status-dot" /><div><strong>{simulated ? 'Simulation Mode' : 'Connected Backend'}</strong><small>{simulated ? 'Browser data & agent stubs' : 'Source: configured backend'}</small></div></div><Button variant="ghost" className="change-source" onClick={() => choose(null)}><Database size={15} />Change Data Source</Button><Link to="/architecture"><CircleHelp size={16} />How AURORA Works<ArrowUpRight size={14} /></Link><p>Sense. Think. Collaborate. Act.</p></div>
      <Button className="mobile-close" variant="ghost" aria-label="Close navigation" onClick={() => setMenu(false)}><X size={20} /></Button>
    </aside>
    <div className="main-shell">
      <header className="app-header"><div className="header-breadcrumb"><Button variant="ghost" className="mobile-menu" aria-label="Open navigation" onClick={() => setMenu(true)}><Menu size={20} /></Button><span>AURORA</span><ChevronRight size={13} /><strong>{current}</strong></div>
        <div className="header-actions"><Badge tone={simulated ? 'warning' : health.data ? 'success' : 'error'}>{simulated ? 'Simulation · stubs' : health.data ? 'Backend connected' : health.isPending ? 'Connecting' : 'API unavailable'}</Badge>
          <Button variant="ghost" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={() => setLight(!light)}>{light ? <Moon size={18} /> : <Sun size={18} />}</Button>
          <Button variant="ghost" aria-label={presentation ? 'Exit presentation mode' : 'Enter presentation mode'} onClick={() => setPresentation(!presentation)}>{presentation ? <PanelLeftClose size={18} /> : <Expand size={18} />}</Button>
          <Link className="notification-link" to="/approvals" aria-label={`${overview.data?.pending_approvals ?? 0} pending approvals`}><Bell size={18} />{!!overview.data?.pending_approvals && <span />}</Link>
          <div className="user-avatar" title={simulated ? 'Simulated demo operator' : 'Local developer · Administrator'}>{simulated ? 'DE' : 'LD'}</div>
        </div>
      </header>
      <main id="main-content"><div className={`source-ribbon ${simulated ? 'source-simulation' : ''}`}>
        <span>{simulated ? 'SIMULATION' : 'CONNECTED DATA'}</span>
        <p role="status">{simulated ? 'All business data, agent activity and outcomes are simulated. No Azure or backend calls.' : `${health.data?.data ?? 'Backend'} data · ${health.data?.environment ?? 'Checking environment'} · AI availability is separate from API connectivity.`}</p>
        <div className="source-actions">{simulated && <ResetDemoButton />}<Button variant="ghost" onClick={() => choose(null)}>Change Source</Button></div>
      </div><DemoResetFeedback /><ConnectionFailover /><Routes>
        <Route path="/" element={<OverviewPage />} /><Route path="/agents" element={<WorkforcePage />} />
        <Route path="/incidents" element={<IncidentsPage />} /><Route path="/incidents/:id" element={<IncidentPage />} />
        <Route path="/approvals" element={<ApprovalsPage />} /><Route path="/enterprise" element={<EnterprisePage />} />
        <Route path="/simulator" element={<SimulatorPage />} /><Route path="/observability" element={<ObservabilityPage />} />
        <Route path="/architecture" element={<ArchitecturePage />} />
        <Route path="*" element={<Card><EmptyState title="Page not found"><Link to="/">Return to Executive Overview</Link></EmptyState></Card>} />
      </Routes><footer className="app-footer"><span>AURORA Enterprise Command Centre</span><span><ShieldCheck size={13} />{simulated ? 'Simulation only. No actual model calls.' : 'Connected services. Transparent decisions.'}</span></footer></main>
    </div>
  </div>
}

export default function App() {
  const [mode, setMode] = useState<DataMode | null>(null)
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const [simulationLevel, setSimulationLevel] = useState<SimulationAutonomyLevel>(defaultSimulationAutonomyLevel)
  const [demoEpoch, setDemoEpoch] = useState(0)
  const [demoResetFeedback, setDemoResetFeedback] = useState<{ success: boolean; message: string } | null>(null)
  const choose = (next: DataMode | null) => {
    client.clear()
    if (mode !== null && next !== mode) window.history.replaceState(null, '', '/')
    if (next) setDataMode(next)
    setConnectionError(null)
    setDemoResetFeedback(null)
    setSimulationLevel(defaultSimulationAutonomyLevel)
    setMode(next)
  }
  const resetDemo = () => {
    try { resetSimulation() }
    catch (error) {
      if (!(error instanceof SimulationError)) throw error
      setDemoResetFeedback({ success: false, message: error.message })
      return
    }
    client.clear()
    window.history.replaceState(null, '', '/')
    setSimulationLevel(defaultSimulationAutonomyLevel)
    setDemoEpoch((epoch) => epoch + 1)
    setDemoResetFeedback({ success: true, message: 'Demo reset. Original sample data restored. Connected data was not touched.' })
  }
  useEffect(() => {
    const listener = (event: Event) => { if (event instanceof CustomEvent && typeof event.detail === 'string') setConnectionError(event.detail) }
    window.addEventListener('aurora:connection-failed', listener)
    return () => window.removeEventListener('aurora:connection-failed', listener)
  }, [])
  return <QueryClientProvider client={client}><DataModeContext.Provider value={{
    mode, choose, connectionError, clearConnectionError: () => setConnectionError(null),
    simulationLevel, setSimulationLevel, resetDemo, demoResetFeedback,
  }}><MotionConfig reducedMotion="user">{mode ? <BrowserRouter key={`${mode}-${demoEpoch}`}><Shell /></BrowserRouter> : <ModePicker />}</MotionConfig></DataModeContext.Provider></QueryClientProvider>
}
