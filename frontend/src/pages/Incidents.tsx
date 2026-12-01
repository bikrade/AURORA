import { lazy, Suspense } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, FileCheck2, House, PackageCheck, ShieldCheck } from 'lucide-react'
import { money, number, timestamp } from '../lib/format'
import { Badge, Button, Card, Confirm, EmptyState, ErrorState, Loading, PageHeader, Status } from '../components/ui'
import { IncidentTimeline } from '../components/IncidentTimeline'
import { SimulationOutcome } from '../components/SimulationOutcome'
import { useOperation } from '../hooks/useOperation'
import { useDataMode } from '../hooks/useDataMode'
import { defaultSimulationScenario } from '../services/simulation-scenarios'
import { autonomousPurchaseLimitCents, simulationAutonomyLabel, simulationAutonomyLevels } from '../services/simulation-autonomy'
import { formatDuration } from '../services/simulation-story'
import { isArchitectureOutcome } from '../features/architecture/context'
import { briefingPath } from '../features/briefing/context'

const marketList = new Intl.ListFormat('en-US')
const IncidentInsights = lazy(() => import('../features/platform/IncidentInsights'))
const incidentViews = { business: 'Business View', technology: 'Microsoft Technology Lens', evidence: 'Technical Evidence' } as const

export function IncidentsPage() {
  const { api, industry, mode } = useDataMode()
  const simulated = mode === 'simulation'
  const query = useQuery({ queryKey: ['incidents'], queryFn: api.incidents, refetchInterval: 5000 })
  return <><PageHeader eyebrow="Command centre" title="Business Incidents" description="Follow each incident from first signal to verified recovery."
    action={<Link className="button button-default" to="/simulator">{simulated ? 'Run Simulated Scenario' : 'Create Local Incident'}<ArrowRight size={16} /></Link>} />
    {query.isPending ? <Loading /> : query.error ? <ErrorState error={query.error} retry={() => void query.refetch()} />
      : <Card>{query.data.length === 0 ? <EmptyState title="No business incidents">{simulated ? 'Run a scenario in the simulator to explore the governed operating flow.' : 'Record a synthetic disruption in the simulator to explore the governed operating flow.'}</EmptyState> :
        <div className="incident-list">{query.data.map((incident) => {
          const scenario = simulated ? industry.scenarios[incident.scenario_id ?? defaultSimulationScenario] : undefined
          const markets = scenario ? marketList.format(scenario.markets.map(({ country_id }) => industry.locations[country_id - 1].name)) : 'Singapore & Malaysia'
          return <Link key={incident.id} className="incident-list-item" to={`/incidents/${incident.id}`}>
            <div className="incident-list-icon"><PackageCheck size={24} /></div><div><p className="eyebrow">{scenario?.name ?? 'Supplier disruption'}{simulated && incident.autonomy_level && ` · ${simulationAutonomyLabel(incident.autonomy_level)}`}</p><h2>{incident.title}</h2><p className="secondary">{markets} · {incident.disruption_days}-{scenario?.time_unit ?? 'day'} {scenario ? 'window' : 'disruption'} · {timestamp(incident.created_at)}</p></div><Status value={incident.status} /><ArrowRight size={18} />
          </Link>
        })}</div>}</Card>}
  </>
}

export function IncidentPage() {
  const { api, industry, mode, setSimulationLevel, setBriefing } = useDataMode()
  const simulated = mode === 'simulation'
  const { impact, buffer, locations } = industry.terms
  const capacity = buffer === 'capacity'
  const mitigation = industry.terms.action === 'mitigation'
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const requestedView = params.get('view')
  const view = requestedView === 'technology' || requestedView === 'evidence' ? requestedView : 'business'
  const query = useQuery({ queryKey: ['incident', id], queryFn: () => api.incident(id), refetchInterval: simulated ? 700 : 4000 })
  const operation = useOperation()
  if (query.isPending) return <Loading />
  if (query.error) return <ErrorState error={query.error} retry={() => void query.refetch()} />
  const incident = query.data
  const { analysis, proposal, order } = incident
  const scenario = simulated ? industry.scenarios[incident.scenario_id ?? defaultSimulationScenario] : undefined
  const time = scenario?.time_unit ?? 'day'
  const level = simulated ? incident.autonomy_level : undefined
  const recommendation = analysis.options.find((item) => item.quote_id === analysis.recommended_quote_id)
  const approvalAction = proposal?.status === 'AWAITING_APPROVAL' && <Link className="button button-default full-width" to="/approvals">
    <FileCheck2 size={16} aria-hidden="true" />Review Approval
  </Link>
  const receiptAction = order && incident.status === 'MONITORING' && <Confirm title={mitigation ? 'Record Simulated Recovery Check?' : capacity ? 'Record Simulated Capacity Activation?' : 'Record Simulated Goods Receipt?'}
    description={mitigation ? 'Record modeled capacity recovery once. No production service or release will change.'
      : capacity ? 'Activate the ordered capacity at the affected sites once and resolve the incident. No external service will change.'
      : 'This synthetic delivery adds the ordered units to the affected warehouses once and resolves the incident.'}
    trigger={<Button className="full-width" disabled={operation.isPending}><PackageCheck size={16} aria-hidden="true" />{mitigation ? 'Simulate Recovery Check' : capacity ? 'Simulate Capacity Activation' : 'Simulate Goods Received'}</Button>}
    onConfirm={() => operation.mutate(() => api.receive(id))} />
  return <>
    <nav className="incident-back-links" aria-label="Incident navigation">
      <Link className="back-link" to="/incidents"><ArrowLeft size={14} aria-hidden="true" />All Incidents</Link>
      {simulated && <Link className="back-link" to="/"><House size={14} aria-hidden="true" />Back to Home</Link>}
      {level && view === 'business' && <a className="back-link jump-to-outcome" href="#simulation-outcome">View outcome<ArrowRight size={14} aria-hidden="true" /></a>}
    </nav>
    <PageHeader eyebrow={simulated ? `AURORA ${industry.name}` : 'Incident command centre'} title={incident.title} description={`${analysis.product.name} · ${analysis.product.sku}`} action={<Status value={incident.status} />} />
    <div className="notice"><ShieldCheck size={18} aria-hidden="true" /><span><strong>{level ? simulationAutonomyLabel(level) : simulated ? 'Original simulation workflow.' : 'Connected operational workflow.'}</strong> {level ? `${mitigation ? 'The selected level governs simulated runbook decisions only.' : simulationAutonomyLevels[level].boundary} ${industry.boundary ?? 'This is a simulation; no real money or inventory moves.'}` : simulated ? 'All agents, tools, data and outcomes are browser stubs. Approval and execution are simulated.' : 'Financial analysis uses backend records. Manual proposals are human-created; real agent inference requires configured Foundry resources.'}</span></div>
    {operation.error && <p className="mutation-error" role="alert">{operation.error.message}</p>}
    {operation.isPending && <p role="status" className="secondary">Recording transaction...</p>}
    <nav className="incident-view-switch" aria-label="Incident view">
      {Object.entries(incidentViews).map(([key, title]) => <Link key={key} to={key === 'business' ? { search: '' } : { search: `?view=${key}` }}
        className={`button ${key === view ? 'button-secondary' : 'button-ghost'}`} aria-current={key === view ? 'page' : undefined}>{title}</Link>)}
    </nav>
    {view !== 'business' ? <Suspense fallback={<Loading />}><IncidentInsights view={view} incident={incident} simulated={simulated} industry={industry} /></Suspense> : <>
    <div className={`incident-command-grid${level ? ' simulation-command-grid' : ''}`}>
      <div className="stack">
        <Card title="Business exposure"><Badge tone="warning">High priority</Badge><p className="risk-value">{money(analysis.at_risk_cents)}</p><p className="secondary">{impact === 'delay cost' ? 'Estimated delay cost if no action is taken' : level === 'L1' ? 'Estimated sales at risk at the observed stock level' : 'Estimated revenue at risk without replenishment'}</p>
          <div className="detail-divider" /><dl className="detail-list"><dt>{scenario?.window_label ?? 'Disruption window'}</dt><dd>{formatDuration(incident.disruption_days, time)}</dd><dt>Source</dt><dd>{scenario?.source ?? 'Synthetic supplier event'}</dd></dl>
          <h3>Affected {locations}</h3>{analysis.markets.map((market) => <div className="coverage-row" key={market.code}><span className="market-code">{market.code}</span><div><strong>{market.country}</strong><small>{number(market.stock)} units · {market.daily_demand}/{time} forecast</small></div><Badge tone={Number(market.coverage_days) <= 3 ? 'warning' : 'success'}>{market.coverage_days}{time === 'hour' ? 'h' : 'd'}</Badge></div>)}
          <p className="text-xs secondary">Coverage = available {buffer} / {time === 'hour' ? 'hourly' : 'daily'} forecast. All amounts USD.</p>
        </Card>
        <Card title="Workflow checkpoint"><dl className="detail-list"><dt>State</dt><dd>{incident.workflow?.state}</dd><dt>Version</dt><dd>{incident.workflow?.version}</dd><dt>Origin</dt><dd>{proposal?.origin ?? 'Human simulator'}</dd></dl><p className="text-xs secondary mono">{incident.id}</p></Card>
      </div>
      <IncidentTimeline incident={incident} scenario={scenario} industry={industry} />
      <div className="stack">
        {level && scenario ? <SimulationOutcome incident={incident} scenario={scenario} level={level} terms={industry.terms} actions={{
          approval: approvalAction,
          receipt: receiptAction,
          overLimit: <Link className="button button-secondary full-width" to="/simulator" onClick={() => setSimulationLevel('L3')}>
            Choose a scenario at L3<ArrowRight size={15} aria-hidden="true" />
          </Link>,
        }} /> : <Card title="Recommended path"><span className="eyebrow">Deterministic comparison</span><h3>{recommendation?.supplier ?? 'No eligible supplier'}</h3>
          <p className="secondary">Lowest estimated combined procurement cost and revenue loss among eligible quotes.</p>
          <div className="detail-divider" />
          {proposal ? <><Status value={proposal.status} /><dl className="detail-list"><dt>Transaction value</dt><dd>{money(proposal.total_cents)}</dd><dt>Quantity</dt><dd>{number(proposal.quantity)} units</dd><dt>Origin</dt><dd>{proposal.origin === 'simulation' ? 'Simulated agent' : 'Human-created'}</dd></dl>
            {approvalAction}
            {proposal.status === 'APPROVED' && <Confirm title="Execute Approved Purchase?" description={`Reserve ${money(proposal.total_cents)} and create exactly one purchase order for ${number(proposal.quantity)} units. Supplier, budget and approval will be revalidated.`}
              trigger={<Button className="full-width" disabled={operation.isPending}>Execute Purchase<ArrowRight size={15} /></Button>} onConfirm={() => operation.mutate(() => api.execute(proposal.id))} />}
            {order && <div className="order-reference"><p className="eyebrow">Purchase order</p><p className="mono">{order.id}</p><Status value={order.status} /></div>}
            {receiptAction}
          </> : <p className="secondary">No proposal yet. Compare the quotations below.</p>}
        </Card>}
        {level !== 'L1' && level !== 'L2' && <Card title="Governance guardrails"><ul className="guardrail-list">
          {level === 'L4' ? <li><ShieldCheck size={15} />Autonomous {mitigation ? 'responses' : 'purchases'} up to {money(autonomousPurchaseLimitCents)}</li> : <>
            {level === 'L3' && <li><ShieldCheck size={15} />Human approval required for every {mitigation ? 'response' : 'purchase'}</li>}
            <li><ShieldCheck size={15} />Executive approval above $25,000</li>
            {level === 'L3' ? <li><ShieldCheck size={15} />Manager approval for other L3 {mitigation ? 'responses' : 'purchases'}</li>
              : simulated && <li><ShieldCheck size={15} />Manager approval over $5,000 up to $25,000</li>}
            <li><ShieldCheck size={15} />Exact-parameter approval binding</li>
          </>}
          <li><ShieldCheck size={15} />{mitigation ? 'Approved runbooks only; no live changes' : 'Approved suppliers & valid contracts'}</li><li><ShieldCheck size={15} />Atomic budget reservation</li>
        </ul></Card>}
      </div>
    </div>
    {level !== 'L1' && <Card title={mitigation ? 'Approved response options' : 'Supplier alternatives'} note={<span className="secondary text-xs">Estimated trade-offs · synthetic demand</span>}>
      <div className="table-scroll"><table><thead><tr><th>{mitigation ? 'Runbook' : 'Supplier'}</th><th>{mitigation ? 'Response cost' : 'Price'}</th><th>{mitigation ? 'Time to effect' : 'Lead time'}</th>{!mitigation && <th>Reliability</th>}<th>{impact === 'sales' ? 'Lost revenue' : 'Estimated delay cost'}</th><th>Total business cost</th>{!simulated && <th>Action</th>}</tr></thead><tbody>
        {analysis.options.map((option) => <tr key={option.quote_id} className={analysis.recommended_quote_id === option.quote_id ? 'recommended-row' : ''}>
          <td><strong>{option.response ?? option.supplier}</strong><small>{option.response ? option.supplier : option.country}{!option.eligible && ' · Ineligible'}</small></td>
          <td>{money(option.total_cents)}</td><td>{formatDuration(option.lead_days, time)}</td>{!mitigation && <td>{option.reliability_bps / 100}%</td>}<td>{money(option.lost_revenue_cents)}</td><td><strong>{money(option.business_cost_cents)}</strong>{analysis.recommended_quote_id === option.quote_id && <small className="success-text">Recommended</small>}</td>
          {!simulated && <td><Confirm title="Create Human Purchase Proposal?" description={`Propose ${number(option.quantity)} units from ${option.supplier} for ${money(option.total_cents)}. This is a human-driven action; deterministic policy will determine whether approval is required.`}
            trigger={<Button variant="secondary" disabled={!option.eligible || !!proposal || operation.isPending}>Propose</Button>} onConfirm={() => operation.mutate(() => api.propose(id, option.quote_id))} /></td>}
        </tr>)}
      </tbody></table></div><p className="chart-footnote">{analysis.methodology}</p>
    </Card>}
    {isArchitectureOutcome(incident.status) && <section className="arch-behind card">
      <div><h2>Behind the intelligence</h2><p className="secondary">Discover the Microsoft technology architecture that enables autonomous enterprise operations.</p></div>
      <div className="platform-actions">
        <Link className="button button-default" to="?view=technology">Explore the Microsoft technology behind this outcome <ArrowRight size={16} aria-hidden="true" /></Link>
        <Link className="button button-secondary" to="/architecture" state={{ incidentId: incident.id }}>Explore Architecture <ArrowRight size={16} aria-hidden="true" /></Link>
        <Link className="button button-secondary" to={briefingPath('2')} onClick={() => setBriefing({ act: '2', incidentId: incident.id })}>Show this outcome in the EBC briefing</Link>
      </div>
    </section>}
    </>}
  </>
}
