import { ArrowRight, Cloud, CodeXml, Factory, HeartPulse, Landmark, RadioTower, ShoppingBag, WifiOff, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDataMode } from '../hooks/useDataMode'
import { simulationIndustries, simulationIndustryIds, type SimulationIndustryId } from '../services/simulation-industries'
import { AppFooter, Button } from './ui'
import { DemoResetFeedback, ResetDemoButton } from './SimulationControls'

const industryIcons: Record<SimulationIndustryId, LucideIcon> = {
  retail: ShoppingBag, banking: Landmark, manufacturing: Factory,
  healthcare: HeartPulse, telco: RadioTower, engineering: CodeXml,
}

export function ModePicker() {
  const { choose, industry, industryId, selectIndustry } = useDataMode()
  return <div className="app-shell mode-picker-shell"><main className="mode-picker">
    <div className="mode-brand"><img src="/branding/aurora.svg" width="56" height="56" alt="" /><span translate="no">AURORA</span></div>
    <p className="eyebrow">Industry demo portfolio</p>
    <h1>Your agents. Your data. Your choice.</h1>
    <p className="mode-intro">Choose the industry you want to show. Each demo has three scenarios and four levels of agent autonomy.</p>
    <fieldset className="industry-picker">
      <legend>Choose an industry</legend>
      <div className="industry-grid">{simulationIndustryIds.map((id) => {
        const option = simulationIndustries[id]
        const Icon = industryIcons[id]
        return <label className="industry-option" key={id}>
          <span className="industry-icon"><Icon size={20} aria-hidden="true" /></span>
          <span><strong id={`industry-${id}`}>AURORA {option.name}</strong><small id={`industry-${id}-description`}>{option.description}</small></span>
          <input type="radio" name="industry" value={id} checked={industryId === id}
            aria-labelledby={`industry-${id}`} aria-describedby={`industry-${id}-description`}
            onChange={() => selectIndustry(id)} />
        </label>
      })}</div>
    </fieldset>
    <section className="industry-launch" aria-label="Launch selected simulation">
      <div><h2>AURORA {industry.name} Simulation</h2><p>{industry.boundary ?? 'Uses synthetic data and scripted agents. No live model calls or transactions.'}</p></div>
      <Button onClick={() => choose('simulation')}>Launch Simulation<ArrowRight size={16} aria-hidden="true" /></Button>
    </section>
    <section className="industry-launch connected-launch" aria-label="Connected data">
      <span className="industry-icon"><Cloud size={20} aria-hidden="true" /></span>
      <div><h2>Connected Data</h2><p>Uses your configured Retail backend. Other industries are available in Simulation only.</p></div>
      <Button variant="secondary" onClick={() => choose('connected')}>Connect to Backend<ArrowRight size={16} aria-hidden="true" /></Button>
    </section>
    <Link className="button button-ghost" to="/architecture" state={industryId === 'retail' ? undefined : { industryPreview: industryId }}>
      Explore the Microsoft Technology Architecture <ArrowRight size={16} aria-hidden="true" />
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
    <Button onClick={() => choose('simulation')}>Switch to Simulation</Button><Button variant="secondary" onClick={clearConnectionError}>Stay Connected</Button>
  </div>
}
