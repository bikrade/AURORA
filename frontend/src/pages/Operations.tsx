import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Activity, ArrowLeft, ArrowRight, Bot, ClipboardCheck, CloudOff, Play, ShieldCheck, TrendingUp, Truck } from 'lucide-react'
import { timestamp } from '../lib/format'
import { Badge, Button, Card, EmptyState, ErrorState, Loading, PageHeader, Status } from '../components/ui'
import { AgentNetwork } from '../components/AgentNetwork'
import { AutonomySelector } from '../components/SimulationControls'
import { useDataMode } from '../hooks/useDataMode'
import { simulationAutonomyLabel, type SimulationAutonomyLevel } from '../services/simulation-autonomy'
import { defaultSimulationScenario, simulationScenarioIds, type SimulationScenarioId } from '../services/simulation-scenarios'
import { simulationAgentRoster } from '../services/simulation-story'
import { useOperation } from '../hooks/useOperation'

const scenarioIcons = { 'supplier-disruption': Truck, 'demand-surge': TrendingUp, 'stock-discrepancy': ClipboardCheck }

export function WorkforcePage() {
  const { mode, industry } = useDataMode()
  const simulated = mode === 'simulation'
  return <><PageHeader eyebrow={simulated ? `AURORA ${industry.name}` : 'Enterprise operating model'} title="Agent Workforce" description="Distinct responsibilities. Shared evidence. Independent governance." />
    <div className="notice"><CloudOff size={18} /><span>{simulated ? 'All role activity is a browser simulation with scripted data/tool stubs. No model service is called.' : 'Foundry is not connected. This is the planned architecture, not simulated agent activity.'}</span></div>
    <Card title="One coordinated workforce" note={<Badge>4 planned roles</Badge>}><AgentNetwork /></Card>
    <div className="principle-grid">{[
      ['Grounded in evidence', 'Read-only typed tools retrieve enterprise records, not invented facts.'],
      ['Bounded by design', 'Explicit permissions, timeouts, token limits and durable checkpoints.'],
      ['Governed independently', 'No agent can approve a restricted purchase or override a deterministic denial.'],
    ].map(([title, content]) => <Card title={title} key={title}><p className="secondary">{content}</p></Card>)}</div>
  </>
}

export function SimulatorPage() {
  const { api, industry, industryId, mode, simulationLevel, briefing, setBriefing } = useDataMode()
  const simulated = mode === 'simulation'
  const navigate = useNavigate()
  const client = useQueryClient()
  const controls = useQuery({ queryKey: ['simulation-controls'], queryFn: api.simulationControls, enabled: simulated })
  const [pendingFailure, setPendingFailure] = useState<boolean | null>(null)
  const controlOperation = useOperation()
  const start = useMutation({
    mutationFn: (run: { scenario: SimulationScenarioId; level: SimulationAutonomyLevel } | undefined) => api.start(run?.scenario, run?.level),
    onSuccess: () => client.invalidateQueries(),
  })
  const runScenario = (run?: { scenario: SimulationScenarioId; level: SimulationAutonomyLevel }) =>
    start.mutate(run, { onSuccess: (incident) => {
      if (briefing) setBriefing({ act: '2', incidentId: incident.id })
      navigate(`/incidents/${incident.id}`)
    } })
  const disabled = start.isPending || controlOperation.isPending || (simulated && (controls.isPending || !!controls.error))
  return <><PageHeader eyebrow={simulated ? `AURORA ${industry.name}` : 'Demonstration control'} title="Scenario Simulator" description={simulated
    ? 'Set the autonomy level, then run a browser-only scenario to see what the agents do and where they stop.'
    : 'Turn an operational signal into a visible, governed response.'}
    action={simulated && <Link className="button button-secondary" to="/"><ArrowLeft size={16} aria-hidden="true" />Back to Home</Link>} />
    {simulated ? <>
      {industry.boundary && <p className="notice">{industry.boundary}</p>}
      <AutonomySelector disabled={start.isPending} />
      <div className="overview-section-heading scenario-selection"><h2>Run a scenario</h2><p>Runs with <strong>{simulationAutonomyLabel(simulationLevel)}</strong>. Each uses scripted roles and simulated data only.</p>
        <div className="platform-actions"><a className="button button-secondary" href="#recommended-scenario">Show Recommended Demo<ArrowRight size={15} aria-hidden="true" /></a></div>
      </div>
      <section className="scenario-grid" aria-label="Available simulations">
      {simulationScenarioIds.map((id) => {
        const scenario = industry.scenarios[id]
        const Icon = scenarioIcons[id]
        const starting = start.isPending && start.variables?.scenario === id
        return <Card key={id} className="scenario-card">
          <div className="scenario-card-top"><span className="agent-symbol"><Icon size={20} aria-hidden="true" /></span>
            <Badge tone="teal">{scenario.markets.map((market) => industry.locations[market.country_id - 1].code).join(' / ')}</Badge></div>
          <h3 id={id === defaultSimulationScenario ? 'recommended-scenario' : undefined} tabIndex={id === defaultSimulationScenario ? -1 : undefined}>{scenario.name}</h3>
          <p className="secondary">{scenario.description}</p>
          <p className="secondary text-xs"><strong>{scenario.product.name}</strong> · L1–L4 · {id === defaultSimulationScenario && industryId === 'retail' ? 'Local rehearsal can be checked separately' : 'Simulation only'}</p>
          <Button type="button" disabled={disabled} onClick={() => runScenario({ scenario: id, level: simulationLevel })} aria-label={`${starting ? 'Creating Incident' : 'Run Simulation'}: ${scenario.name}`}>
            <Play size={16} aria-hidden="true" />{starting ? 'Creating Incident...' : 'Run Simulation'}
          </Button>
        </Card>
      })}
    </section></> : <div className="scenario-hero"><div><Badge tone="teal">Flagship scenario</Badge><h2>A disruption in Vietnam.<br />A decision across Asia.</h2><p>A major supplier faces a 14-day interruption. Singapore and Malaysia have three days of inventory. Compare alternatives, apply policy and verify recovery.</p>
      <div className="scenario-stages"><span>Sense</span><ArrowRight size={14} /><span>Assess</span><ArrowRight size={14} /><span>Govern</span><ArrowRight size={14} /><span>Recover</span></div>
      <Button disabled={disabled} onClick={() => runScenario()}><Play size={16} />{start.isPending ? 'Creating Incident...' : 'Create Local Incident'}</Button>
      <p className="text-xs">Human-driven connected rehearsal · backend enterprise records</p>
    </div><div className="scenario-orbit" aria-hidden="true"><img src="/branding/aurora.svg" width="160" height="160" alt="" /><span>SUPPLIER_DISRUPTION_001</span></div></div>}
    {start.error && <p className="mutation-error" role="alert">{start.error.message}</p>}
    {controlOperation.error && <p className="mutation-error" role="alert">{controlOperation.error.message}</p>}
    {controls.error && <p className="mutation-error" role="alert">{controls.error.message}</p>}
    <div className="principle-grid"><Card title={simulated ? 'Complete simulated journey' : 'What works locally'}><ul className="guardrail-list"><li><ShieldCheck size={16} />{simulated ? 'Scripted four-agent collaboration' : 'Database-grounded supplier comparison'}</li><li><ShieldCheck size={16} />{simulated ? 'Policy checks & human approval when required' : 'Policy, approval & transaction gateway'}</li><li><ShieldCheck size={16} />{industry.terms.action === 'mitigation' ? 'Runbook execution & recovery check' : industry.terms.buffer === 'capacity' ? 'Capacity activation & recovery' : 'Idempotent receipt & inventory recovery'}</li></ul></Card>
      <Card title={simulated ? 'Resilience rehearsal' : 'AI execution is not connected'}><p className="secondary">{simulated ? 'Inject a tool failure before starting the next scenario. The simulated workflow stops without taking action.' : 'The connected local flow does not invoke models or pretend to be autonomous. Foundry hosting, four-role execution and Service Bus are release gates.'}</p>
        {simulated ? <details className="platform-details"><summary>Advanced simulation controls</summary>
          <label className="failure-control"><input type="checkbox" checked={pendingFailure ?? controls.data?.tool_failure ?? false} disabled={controls.isPending || controlOperation.isPending || !!controls.error} onChange={(event) => { const enabled = event.target.checked; setPendingFailure(enabled); controlOperation.mutate(() => api.injectSimulatedFailure(enabled), { onSettled: () => setPendingFailure(null) }) }} />Inject Simulated Tool Failure</label>
        </details> : <Badge tone="warning">Cloud setup required</Badge>}</Card>
      <Card title="On the roadmap"><p className="secondary">{!simulated && 'Other scenarios and industries are available in Simulation only. '}Automated failure recovery, authenticated MCP and cloud evaluations remain planned.</p><Badge>Not yet operational</Badge></Card></div>
  </>
}

export function ObservabilityPage() {
  const { api, industry, mode } = useDataMode()
  const simulated = mode === 'simulation'
  const names = simulated ? simulationAgentRoster(industry) : []
  const query = useQuery({ queryKey: ['executions'], queryFn: api.executions, refetchInterval: 10000 })
  return <><PageHeader eyebrow="Intelligence operations" title="Agent Observability" description="Inspect recorded executions without exposing private model reasoning." />
    {query.isPending ? <Loading /> : query.error ? <ErrorState error={query.error} retry={() => void query.refetch()} /> : <Card title="Recorded model executions" note={<Activity size={18} />}>
      {query.data.length === 0 ? <EmptyState title={simulated ? 'No simulated executions yet' : 'No model executions recorded'}>{simulated ? 'Run a simulated scenario to inspect the four scripted role records. No model tokens or inference cost are claimed.' : 'Foundry is not connected. Token consumption, latency and evaluation scores are intentionally not fabricated.'}</EmptyState> :
        <div className="table-scroll"><table><thead><tr><th>Agent</th><th>Status</th><th>Model</th><th>Timestamp</th><th>Incident</th></tr></thead><tbody>{query.data.map((execution) => {
          const role = names.find((entry) => execution.agent_id === entry.id)
          return <tr key={execution.id}><td>{role ? `${role.name} Agent` : execution.agent_id}</td><td><Status value={execution.status} /></td><td>{execution.model}</td><td>{timestamp(execution.created_at)}</td><td className="mono">{execution.incident_id}</td></tr>
        })}</tbody></table></div>}
    </Card>}
  </>
}

export function ArchitecturePage() {
  return <><PageHeader eyebrow="Trust through transparency" title="System Architecture" description="A clear separation between reasoning, authority and durable business state." />
    <div className="architecture-layers">{[
      { icon: Activity, title: 'Presentation', text: 'React command centre, typed APIs, live polling and accessible approval review.', status: 'Local implementation', tone: 'success' },
      { icon: ShieldCheck, title: 'Business & governance', text: 'FastAPI, deterministic finance and policy, bound approvals, atomic transactions and audit evidence.', status: 'Local implementation', tone: 'success' },
      { icon: Activity, title: 'Durable enterprise state', text: '29 relational tables, Alembic migrations, synthetic history and transactional outbox records.', status: 'SQLite local', tone: 'success' },
      { icon: Bot, title: 'Intelligence & events', text: 'Four-role Foundry hosted application, Agent Framework tools, Azure SQL and Service Bus.', status: 'Not deployed', tone: 'warning' },
      { icon: ShieldCheck, title: 'Identity & delivery', text: 'Entra ID, managed identity, GitHub Actions OIDC and protected cloud deployment.', status: 'Approval & setup required', tone: 'warning' },
    ].map(({ icon: Icon, title, text, status, tone }) => <Card key={title}><div className="architecture-layer"><span className="agent-symbol"><Icon size={22} /></span><div><h2>{title}</h2><p className="secondary">{text}</p></div><Badge tone={tone}>{status}</Badge></div></Card>)}</div>
    <Card title="The central invariant"><p className="invariant">Agents may recommend.<br /><span>Only deterministic controls authorize.</span></p><p className="secondary">The supervisor never approves its own restricted action. SQL owns workflow and transaction state, not an LLM conversation.</p></Card>
  </>
}
