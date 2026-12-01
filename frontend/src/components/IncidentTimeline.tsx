import { Activity, Check, ChevronDown, CircleDollarSign, Clock3, Compass, PackageSearch, ShieldCheck, Truck } from 'lucide-react'
import { timestamp } from '../lib/format'
import type { IncidentDetail } from '../services/api'
import type { SimulationIndustry, SimulationScenario } from '../services/simulation-scenarios'
import { simulationAgentRoster, simulationAgentTakeaways, simulationRoleForEvent, simulationRunIsWorking } from '../services/simulation-story'
import { Badge, Card } from './ui'

const agentIcons = {
  'chief-operating': Compass,
  'supply-chain': PackageSearch,
  procurement: Truck,
  finance: CircleDollarSign,
}

export function IncidentTimeline({ incident, scenario, industry }: { incident: IncidentDetail; scenario?: SimulationScenario; industry: SimulationIndustry }) {
  const roles = simulationAgentRoster(industry)
  const entries = incident.timeline.map((event) => ({ event, role: scenario ? simulationRoleForEvent(event, roles) : undefined }))
  const completed = new Set(entries.flatMap(({ event, role }) => role && event.kind === 'agent' ? [role.id] : []))
  const failedRole = incident.status === 'FAILED' ? entries.find(({ event, role }) => role && event.kind === 'system')?.role?.id : undefined
  const working = simulationRunIsWorking(incident.status)
  const activeRole = working ? roles.find((role) => !completed.has(role.id))?.id : undefined
  const firstLeadEvent = entries.find(({ role }) => role?.id === 'chief-operating')?.event.id
  const takeaways = scenario && simulationAgentTakeaways(incident, scenario, industry.terms)

  return <Card title="Decision & execution timeline" note={<Badge tone="teal">Persisted evidence</Badge>}>
    {scenario ? <section className="agent-cohort" aria-label="Agent collaboration">
      <header className="agent-cohort-header"><Activity size={17} aria-hidden="true" /><div>
        <h3>Agent handoffs</h3>
        <p>{completed.size} of {roles.length} roles reported{working && !activeRole ? ' · Combining the findings' : ' · Scripted simulation'}</p>
      </div></header>
      <ol className="agent-cohort-grid" aria-label="Simulation role sequence">
        {roles.map((role) => {
          const Icon = agentIcons[role.id]
          const state = completed.has(role.id) ? 'reported' : activeRole === role.id ? 'working' : failedRole === role.id ? 'stopped' : 'queued'
          return <li key={role.id} data-agent={role.id} data-step={state} aria-current={state === 'working' ? 'step' : undefined}>
            <Icon size={16} aria-hidden="true" /><strong>{role.shortName}</strong>
            <span>{state === 'reported' ? 'Evidence ready' : state === 'working' ? 'Working now' : state === 'stopped' ? 'Check stopped' : working ? 'Up next' : 'Not run'}</span>
          </li>
        })}
      </ol>
    </section> : <p className="card-subtitle">Recorded operations, policy decisions and transaction records.</p>}
    <ol className={`timeline${scenario ? ' simulation-timeline' : ''}`}>
      {entries.map(({ event, role }) => {
        const Icon = role ? agentIcons[role.id] : event.kind === 'policy' ? ShieldCheck : Check
        const takeaway = role && takeaways && (event.agent?.takeaway ?? (event.kind === 'system' ? 'Agent check stopped'
          : role.id === 'chief-operating' && event.id !== firstLeadEvent ? 'Operating lead combined the findings' : takeaways[role.id]))
        const signal = scenario && event.kind === 'system' && event.actor === 'Simulated event adapter'
        return <li key={event.id} data-agent={role?.id}>
          <span className={`timeline-icon${event.kind === 'policy' ? ' violet' : ''}`}><Icon size={15} aria-hidden="true" /></span>
          <div>
            <div className="timeline-meta"><strong>{event.actor}</strong><time dateTime={event.created_at}>{timestamp(event.created_at)}</time></div>
            {takeaway ? <details className="agent-takeaway">
              <summary>
                <span className="takeaway-label">Key takeaway</span>
                <strong>{takeaway}</strong>
                <span className="takeaway-disclosure"><ChevronDown size={13} aria-hidden="true" /> View evidence</span>
              </summary>
              <p>{event.message}</p>
            </details> : signal ? <details className="simulation-signal">
              <summary>View signal details</summary><p>{event.message}</p>
            </details> : <><p>{event.message}</p><span className="text-xs secondary">{event.kind} action</span></>}
          </div>
        </li>
      })}
    </ol>
    {!scenario && working && <div className="timeline-next"><Clock3 size={20} aria-hidden="true" /><div>
      <strong>Ready for a governed proposal</strong><p>Select an eligible quotation to begin policy validation. No agent activity is being simulated.</p>
    </div></div>}
    {incident.workflow?.error && <p className="mutation-error" role="alert">{incident.workflow.error}</p>}
    {(!scenario || !incident.autonomy_level) && incident.summary && <div className="summary-box"><h3>Recovery summary</h3><p>{incident.summary}</p></div>}
  </Card>
}
