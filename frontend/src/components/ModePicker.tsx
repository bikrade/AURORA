import { ArrowRight, Cloud, CodeXml, Factory, HeartPulse, Landmark, Moon, Presentation, RadioTower, ShoppingBag, Sun, WifiOff, type LucideIcon } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useDataMode } from '../hooks/useDataMode'
import { briefingPath } from '../features/briefing/context'
import { simulationIndustries, simulationIndustryIds, type SimulationIndustryId } from '../services/simulation-industries'
import { simulationScenarioIds } from '../services/simulation-scenarios'
import { AppFooter, Badge, Button } from './ui'
import { DemoResetFeedback, ResetDemoButton } from './SimulationControls'

const industryIcons: Record<SimulationIndustryId, LucideIcon> = {
  retail: ShoppingBag, banking: Landmark, manufacturing: Factory,
  healthcare: HeartPulse, telco: RadioTower, engineering: CodeXml,
}

export function ModePicker({ light, onToggleTheme }: { light: boolean; onToggleTheme: () => void }) {
  const { choose, industry, industryId, selectIndustry, briefing } = useDataMode()
  const location = useLocation()
  return <div className="app-shell mode-picker-shell"><main className="mode-picker">
    <div className="mode-brand"><img src="/branding/aurora.svg" width="56" height="56" alt="" /><span translate="no">AURORA 2.0</span>
      <Button variant="ghost" aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'} onClick={onToggleTheme}>{light ? <Moon size={18} /> : <Sun size={18} />}</Button>
    </div>
    <p className="eyebrow">The Microsoft Agentic Enterprise Experience</p>
    <h1>Your agents. Your data. Your choice.</h1>
    <div className="mode-lead">
      <p className="mode-intro">Choose the industry you want to show. Each demo has three scenarios and four levels of agent autonomy.</p>
      <Link className="button button-secondary" to={briefingPath(briefing?.act)}><Presentation size={16} aria-hidden="true" />{briefing ? 'Resume EBC briefing' : 'Start six-act EBC briefing'}</Link>
    </div>
    <fieldset className="industry-picker">
      <legend>Choose an industry</legend>
      <div className="industry-grid">{simulationIndustryIds.map((id) => {
        const option = simulationIndustries[id]
        const Icon = industryIcons[id]
        return <label className="industry-option" key={id}>
          <span className="industry-option-heading">
            <span className="industry-icon"><Icon size={20} aria-hidden="true" /></span>
            <strong id={`industry-${id}`}>AURORA {option.name}</strong>
            <input type="radio" name="industry" value={id} checked={industryId === id}
              aria-labelledby={`industry-${id}`} aria-describedby={`industry-${id}-description`}
              onChange={() => selectIndustry(id)} />
          </span>
          <small id={`industry-${id}-description`}>{option.description}</small>
          <span className="industry-scenarios" role="list" aria-label={`${option.name} scenarios`}>
            {simulationScenarioIds.map((scenario) => <span key={scenario} role="listitem">{option.scenarios[scenario].name}</span>)}
          </span>
          <span className="industry-availability"><Badge tone="teal">Simulation</Badge><small>{id === 'retail' ? 'Local readiness check' : 'No connected scenario'}</small></span>
        </label>
      })}</div>
    </fieldset>
    <div className="experience-options">
      <section className="industry-launch" aria-label="Launch selected simulation">
        <h2>{industry.name} Simulation</h2><p>{industry.boundary ?? 'Start instantly with synthetic records and scripted agents. No backend or Azure services required.'}</p>
        <Button onClick={() => choose('simulation')}>Launch Simulation<ArrowRight size={16} aria-hidden="true" /></Button>
      </section>
      <section className="industry-launch connected-launch" aria-label="Connected experience">
        <h2><Cloud size={18} aria-hidden="true" />Connected Experience</h2><p>Check which services are ready. The current backend offers a human-led Retail rehearsal; live AI is not configured.</p>
        <Link className="button button-secondary" to="/readiness" state={{ returnTo: `${location.pathname}${location.search}${location.hash}` }}>Check Readiness &amp; Connect<ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
    </div>
    <Link className="button button-ghost" to="/architecture" state={industryId === 'retail' ? undefined : { industryPreview: industryId }}>
      Discover the Microsoft Ecosystem <ArrowRight size={16} aria-hidden="true" />
    </Link>
    <div className="mode-picker-footer"><span>Sense. Think. Collaborate. Act.</span><ResetDemoButton /></div>
    <DemoResetFeedback />
    <AppFooter />
  </main></div>
}

export function ConnectionFailover() {
  const { connectionError, choose, clearConnectionError, mode, industryId } = useDataMode()
  if (!connectionError || mode !== 'connected') return null
  return <div className="failover-banner" role="alert"><WifiOff size={21} /><div><strong>Connected services are unavailable</strong><p>{connectionError} You can open AURORA {simulationIndustries[industryId].name} Simulation. No connected transaction is replayed or copied.</p></div>
    <Button onClick={() => choose('simulation')}>Switch to Simulation</Button><Link className="button button-secondary" to="/readiness" onClick={clearConnectionError}>Check readiness</Link><Button variant="ghost" onClick={clearConnectionError}>Stay Connected</Button>
  </div>
}
