import { useState } from 'react'
import { ArrowRight, Cloud, Database, MonitorPlay, RotateCcw, ShieldCheck, WifiOff } from 'lucide-react'
import { useDataMode } from '../hooks/useDataMode'
import { resetSimulation } from '../services/simulation'
import { Badge, Button, Confirm } from './ui'

export function ModePicker() {
  const { choose } = useDataMode()
  const [reset, setReset] = useState(false)
  return <div className="app-shell mode-picker-shell"><main className="mode-picker">
    <div className="mode-brand"><img src="/branding/aurora.svg" width="56" height="56" alt="" /><span translate="no">AURORA</span></div>
    <p className="eyebrow">Autonomous Enterprise Command Centre</p>
    <h1>Your demo. Your data. Your choice.</h1>
    <p className="mode-intro">Explore a fully simulated enterprise, or connect to your configured business services. Choose at every launch. Stay in control of the source.</p>
    <div className="mode-card-grid">
      <section className="mode-card mode-card-recommended">
        <div className="mode-card-top"><span className="mode-icon"><MonitorPlay size={28} /></span><Badge tone="teal">Demo ready · recommended</Badge></div>
        <h2>Simulation</h2><p>A complete, self-contained demonstration. No Azure resources, database, API service or credentials required.</p>
        <ul><li><WifiOff size={16} />Runs entirely in your browser</li><li><Database size={16} />Synthetic enterprise data & agent stubs</li><li><ShieldCheck size={16} />Approval, purchase & recovery simulation</li></ul>
        <Button onClick={() => choose('simulation')}>Launch Simulation<ArrowRight size={16} /></Button>
        <small>Clearly labeled. Never presented as real AI inference.</small>
      </section>
      <section className="mode-card">
        <div className="mode-card-top"><span className="mode-icon connected"><Cloud size={28} /></span><Badge>Requires configured services</Badge></div>
        <h2>Connected Data</h2><p>Use your configured backend and enterprise data. Service availability is checked; unavailable resources never become fake success.</p>
        <ul><li><Database size={16} />Reads the configured enterprise backend</li><li><ShieldCheck size={16} />Server-side policy & authorization</li><li><WifiOff size={16} />Switch to simulation if services fail</li></ul>
        <Button variant="secondary" onClick={() => choose('connected')}>Connect to Backend<ArrowRight size={16} /></Button>
        <small>Local seeded backends are still labeled synthetic data.</small>
      </section>
    </div>
    <div className="mode-picker-footer"><span>Sense. Think. Collaborate. Act.</span>
      <Confirm destructive confirmLabel="Confirm Reset" title="Reset Browser Simulation?" description="Delete only AURORA's simulated incidents, decisions, orders and browser demo settings. Connected backend data will not be changed."
        trigger={<Button variant="ghost"><RotateCcw size={14} />Reset Saved Simulation</Button>} onConfirm={() => { resetSimulation(); setReset(true) }} />
    </div>
    {reset && <p className="success-text" role="status">Saved browser simulation reset. Connected data was not touched.</p>}
  </main></div>
}

export function ConnectionFailover() {
  const { connectionError, choose, clearConnectionError, mode } = useDataMode()
  if (!connectionError || mode !== 'connected') return null
  return <div className="failover-banner" role="alert"><WifiOff size={21} /><div><strong>Connected services are unavailable</strong><p>{connectionError} No connected transaction is replayed or copied into simulation.</p></div>
    <Button onClick={() => choose('simulation')}>Switch to Simulation</Button><Button variant="secondary" onClick={clearConnectionError}>Stay Connected</Button>
  </div>
}
