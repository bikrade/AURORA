import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CloudOff, RefreshCw } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { AppFooter, Badge, Button, Card, Loading, PageHeader } from '../../components/ui'
import { useDataMode } from '../../hooks/useDataMode'
import { timestamp } from '../../lib/format'
import { isRehearsalPath } from '../../services/data-source'
import { capabilityLabels, localRequirements, readinessLabels, type DeploymentReadiness } from '../../services/readiness'
import { simulationIndustries } from '../../services/simulation-industries'
import { briefingPath } from '../briefing/context'

const isLocalRequirement = ({ id }: DeploymentReadiness['checks'][number]) =>
  localRequirements.some((requirement) => requirement === id)

function Checks({ checks }: { checks: DeploymentReadiness['checks'] }) {
  return <ul className="readiness-checks">{checks.map(({ id, status, detail }) => <li key={id}>
    <div><strong>{capabilityLabels[id]}</strong><p className="secondary">{detail}</p></div>
    <Badge tone={status === 'ready' ? 'success' : status === 'unavailable' ? 'error' : status === 'degraded' ? 'warning' : 'neutral'}>{readinessLabels[status]}</Badge>
  </li>)}</ul>
}

function ReadinessContent() {
  const { api, choose, industry, mode, briefing } = useDataMode()
  const location = useLocation()
  const state: unknown = location.state
  const returnTo = state && typeof state === 'object' && 'returnTo' in state
    && isRehearsalPath(state.returnTo) ? state.returnTo : '/'
  const query = useQuery({
    queryKey: ['connected-readiness'],
    queryFn: ({ signal }) => api.readiness(signal),
    enabled: mode !== 'simulation',
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  })
  const results = query.isError ? undefined : query.data
  const scenario = results?.available_scenarios[0]
  return <>
    {mode === null && <nav className="incident-back-links" aria-label="Readiness navigation">
      <Link className="back-link" to={returnTo}><ArrowLeft size={15} aria-hidden="true" />Back to industry selection</Link>
      {briefing && <Link className="back-link" to={briefingPath(briefing.act)}>Return to EBC briefing</Link>}
    </nav>}
    <PageHeader eyebrow="AURORA 2.0 · Microsoft ecosystem" title="Connected Readiness"
      description="See what can run now and what still needs setup before a cloud demonstration."
      action={mode !== 'simulation' && <Button variant="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={16} aria-hidden="true" />Retry checks</Button>} />
    {mode === 'simulation' ? <Card title="Simulation stays offline">
      <p className="secondary">Your {industry.name} demo will not query the connected backend. You can leave this workspace to run a read-only check. Saved runs stay in this browser.</p>
      <div className="platform-actions"><Button onClick={() => choose(null, { kind: 'readiness' })}>Leave Simulation and check<ArrowRight size={16} aria-hidden="true" /></Button></div>
    </Card> : <>
      {query.isFetching && <Loading />}
      {query.isError && <div className="error-state" role="alert"><CloudOff size={20} aria-hidden="true" /><div>
        <h2>Connected services are unavailable</h2><p>{query.error.message}</p>
      </div></div>}
      {results && <>
        <Card title="Available connected scenarios" note={<Badge>Local only</Badge>}>
          <p className="secondary">This backend has not verified any Azure agent execution. The local rehearsal uses {results.data_source === 'synthetic' ? 'synthetic' : 'configured enterprise'} records, deterministic rules and human decisions.</p>
          {scenario ? <div className="readiness-scenario"><div>
            <h3>{simulationIndustries[scenario.industry_id].scenarios[scenario.scenario_id].name}</h3>
            <p className="secondary">Retail · Human-led backend rehearsal · Not live AI</p>
          </div>{mode === null
            ? <Button disabled={query.isFetching} onClick={() => choose('connected', { kind: 'resume', path: returnTo })}>Launch local Retail rehearsal<ArrowRight size={16} aria-hidden="true" /></Button>
            : <Link className="button button-default" to="/simulator">Open Retail scenario<ArrowRight size={16} aria-hidden="true" /></Link>}
          </div> : <p className="readiness-scenario">No connected scenario is ready. Review the required checks below.</p>}
        </Card>
        <Card title="Required for the local rehearsal" note={<span className="secondary text-xs">Checked {timestamp(results.checked_at)}</span>}>
          <Checks checks={results.checks.filter(isLocalRequirement)} />
        </Card>
        <Card title="Cloud capabilities">
          <p className="secondary">Required or optional in future Azure profiles; not required for this local rehearsal.</p>
          <details className="platform-details"><summary>View technical details</summary>
            <Checks checks={results.checks.filter((check) => !isLocalRequirement(check))} />
          </details>
        </Card>
      </>}
      <Card title="Use the offline experience">
        <p className="secondary">Switch to the {mode === 'connected' ? 'selected industry' : industry.name} Simulation. No connected records or transactions are copied or replayed.</p>
        <div className="platform-actions"><Button variant="secondary" onClick={() => choose('simulation')}>Switch to Simulation</Button></div>
      </Card>
    </>}
  </>
}

export default function ConnectedReadiness() {
  const { mode } = useDataMode()
  return mode === null
    ? <div className="app-shell mode-picker-shell"><main className="mode-picker readiness-page"><ReadinessContent /><AppFooter /></main></div>
    : <div className="readiness-page"><ReadinessContent /></div>
}
