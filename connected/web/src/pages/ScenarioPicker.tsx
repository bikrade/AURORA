import { Eye, Hand, Lightbulb, Play, ShieldCheck } from 'lucide-react'
import type { AutonomyLevel, CatalogIndustry, IndustrySummary } from '../contracts/api'
import { money } from '../format'
import { Button, Card } from '../ui/Primitives'

const levels: { value: AutonomyLevel; name: string; detail: string; icon: typeof Eye }[] = [
  { value: 'L1', name: 'Observe', detail: 'Read evidence only. No proposal or purchase.', icon: Eye },
  { value: 'L2', name: 'Advise', detail: 'Recommend a response. No executable proposal.', icon: Lightbulb },
  { value: 'L3', name: 'Human approval', detail: 'Pause for a binding, authorized human decision.', icon: Hand },
  { value: 'L4', name: 'Within limits', detail: 'At most USD 5,000, within server policy and budget. Above-limit actions stop.', icon: ShieldCheck },
]

export interface RunChoice {
  scenarioId: string; level: AutonomyLevel; injectFailure: boolean; resetBaseline: boolean
}

export function ScenarioPicker({ industries, summaries, industryId, choice, blocked, pending, available, onIndustry, onChoice, onStart }: {
  industries: CatalogIndustry[]; summaries: IndustrySummary[] | null; industryId: string; choice: RunChoice
  blocked: boolean; pending: boolean; available: boolean
  onIndustry(id: string): void; onChoice(choice: RunChoice): void; onStart(): void
}) {
  const industry = industries.find((item) => item.id === industryId) ?? industries[0]
  const selected = industry.scenarios.find((item) => item.id === choice.scenarioId) ?? industry.scenarios[0]
  const summary = summaries?.find((item) => item.industry_id === industry.id)
  return <>
    <fieldset className="industry-picker"><legend className="eyebrow">Industry</legend>
      {industries.map((item) => {
        const stats = summaries?.find((row) => row.industry_id === item.id)
        return <label className="industry-option" key={item.id}>
          <input className="sr-only" type="radio" name="industry" value={item.id} checked={item.id === industry.id} disabled={blocked} onChange={() => onIndustry(item.id)} />
          <strong>{item.name}</strong><small>{!stats ? 'Status unavailable' : stats.pending_approvals > 0 ? `${stats.pending_approvals} awaiting approval` : stats.open_runs > 0 ? `${stats.open_runs} open` : 'No open runs'}</small>
        </label>
      })}
    </fieldset>
    <div className="page-title"><p className="eyebrow">{industry.description}</p><h1>{industry.name} command centre</h1>
      <p className="secondary">Start a synthetic business signal and follow real Azure services respond: Azure SQL, Service Bus, Durable Task, Microsoft Foundry and Container Apps.</p></div>
    {summary && <dl className="summary-strip" aria-label={`${industry.name} server totals`}>
      <div><dt>Estimated exposure avoided</dt><dd className="financial">{money(summary.estimated_protected_cents)}</dd></div>
      <div><dt>Resolved runs</dt><dd>{summary.resolved_runs}</dd></div>
      <div><dt>Awaiting approval</dt><dd>{summary.pending_approvals}</dd></div>
      <div><dt>Budget available</dt><dd className="financial">{money(summary.budget_allocated_cents - summary.budget_reserved_cents)}</dd></div>
    </dl>}
    <Card title="Choose a scenario">
      <fieldset className="scenario-grid"><legend className="sr-only">Scenario</legend>
        {industry.scenarios.map((item) => <label className="autonomy-option" key={item.id}>
          <span className="autonomy-heading"><strong>{item.name}</strong><input type="radio" name="scenario" value={item.id} checked={item.id === selected.id} disabled={blocked} onChange={() => onChoice({ ...choice, scenarioId: item.id })} /></span>
          <span>{item.description}</span><small>{item.source}</small>
        </label>)}
      </fieldset>
      <p className="fine-print">{industry.boundary}</p>
    </Card>
    <Card title="Choose the next run’s autonomy">
      <fieldset className="autonomy-grid"><legend className="sr-only">Autonomy level for the next event</legend>{levels.map(({ value, name, detail, icon: Icon }) => <label className="autonomy-option" key={value}>
        <span className="autonomy-heading"><Icon size={18} aria-hidden="true" /><strong>{value} · {name}</strong><input type="radio" name="autonomy" value={value} checked={value === choice.level} disabled={blocked} onChange={() => onChoice({ ...choice, level: value })} /></span><span>{detail}</span>
      </label>)}</fieldset>
      <div className="run-options">
        <label><input type="checkbox" checked={choice.resetBaseline} disabled={blocked} onChange={(event) => onChoice({ ...choice, resetBaseline: event.target.checked })} /> Restore this scenario’s synthetic readings first</label>
        <label><input type="checkbox" checked={choice.injectFailure} disabled={blocked} onChange={(event) => onChoice({ ...choice, injectFailure: event.target.checked })} /> Inject a tool failure to show retries and a safe stop</label>
      </div>
      <div className="scenario-action"><div><p>{selected.title}</p><small>The API enforces the chosen level, policy limits and budget.</small></div>
        <Button disabled={blocked || !available} onClick={onStart}><Play size={15} aria-hidden="true" />{pending ? 'Awaiting server response…' : `Submit ${selected.name.toLowerCase()}`}</Button></div>
      {!available && <p className="warning-text">This backend has not advertised this scenario. Submission is unavailable.</p>}
    </Card>
    <Card title="Agent team">
      <ul className="agent-roster">{industry.specialists.map((agent) => <li key={agent.id}><strong>{agent.name}</strong><p>{agent.responsibility}</p></li>)}</ul>
    </Card>
  </>
}
