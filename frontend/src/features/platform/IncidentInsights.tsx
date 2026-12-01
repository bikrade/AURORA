import { Activity, ArrowRight, BookOpen, Boxes, Brain, Cable, ClipboardCheck, Database, Network, Radio, ShieldCheck, Timer, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../../components/ui'
import { label, money, timestamp } from '../../lib/format'
import type { IncidentDetail } from '../../services/api'
import type { SimulationIndustry } from '../../services/simulation-scenarios'
import { simulationAgentRoster } from '../../services/simulation-story'
import { services, type ServiceId } from '../architecture/services'

const stages: { title: string; icon: LucideIcon; products: ServiceId[]; diagram: string }[] = [
  { title: 'Detect the business signal', icon: Radio, products: ['bus'], diagram: 'autonomous-execution' },
  { title: 'Plan the response', icon: Brain, products: ['harness', 'model'], diagram: 'agent-harness' },
  { title: 'Retrieve operational context', icon: Database, products: ['fabricIQ', 'readTools'], diagram: 'fabric-onelake' },
  { title: 'Find contracts and policies', icon: BookOpen, products: ['foundryIQ'], diagram: 'microsoft-iq' },
  { title: 'Coordinate specialists', icon: Network, products: ['foundryAgent', 'a2a'], diagram: 'agent-harness' },
  { title: 'Authorize identity and tool access', icon: Cable, products: ['entraAgent', 'toolboxes', 'aiGateway'], diagram: 'governed-connectivity' },
  { title: 'Pause for human approval', icon: Timer, products: ['durable', 'approve'], diagram: 'autonomous-execution' },
  { title: 'Validate business authority', icon: ClipboardCheck, products: ['policy'], diagram: 'zero-trust-security' },
  { title: 'Commit the authorized action', icon: Database, products: ['transaction', 'sql'], diagram: 'solution-architecture' },
  { title: 'Refresh analytical data', icon: Boxes, products: ['mirroring', 'onelake'], diagram: 'fabric-onelake' },
  { title: 'Govern and monitor agents', icon: ShieldCheck, products: ['agent365', 'appInsights'], diagram: 'agent-365' },
]

function TechnologyLens({ incident, simulated }: { incident: IncidentDetail; simulated: boolean }) {
  const policyRecorded = incident.timeline.some(({ kind }) => kind === 'policy')
  return <section aria-labelledby="technology-lens-title" className="incident-insights">
    <header className="overview-section-heading"><h2 id="technology-lens-title">Microsoft Technology Lens</h2>
      <p>Explore how Microsoft capabilities can support this workflow. The reference does not prove that a service ran or that a step was reached.</p>
    </header>
    <Card title="What this run used" note={<Badge tone={simulated ? 'warning' : 'teal'}>{simulated ? 'Browser simulation' : 'Recorded local evidence'}</Badge>}>
      {simulated ? <p className="secondary">Synthetic business records and scripted role/tool activity only. No Microsoft cloud service or model participated in this run.</p>
        : <ul className="guardrail-list">
          <li><Activity size={16} aria-hidden="true" />The FastAPI backend recorded the scenario and read operational data for the comparison.</li>
          {policyRecorded && <li><ShieldCheck size={16} aria-hidden="true" />The local policy engine recorded a decision for this incident.</li>}
          {incident.order && <li><Database size={16} aria-hidden="true" />The local transaction gateway recorded a purchase for {money(incident.order.total_cents)}.</li>}
          <li><Brain size={16} aria-hidden="true" />No model, hosted agent, Fabric retrieval or cloud trace is recorded for this local workflow.</li>
        </ul>}
    </Card>
    <div className="context-line"><Badge tone="primary">Microsoft reference architecture</Badge><span>Open a stage to see its services, purpose and related diagram.</span></div>
    <ol className="platform-stage-grid">{stages.map(({ title, icon: Icon, products, diagram }) => <li key={title}>
      <details className="card platform-stage">
        <summary><span className="agent-symbol"><Icon size={18} aria-hidden="true" /></span><span>
          <strong>{title}</strong><small>{products.map((id) => services[id].name).join(' · ')}</small>
        </span></summary>
        <div className="platform-stage-detail">{products.map((id) => {
          const service = services[id]
          return <div key={id}><h3>{service.name}</h3><p className="secondary">{service.value}</p>
            {service.caveat && <p className="secondary">{service.caveat}</p>}
            <a className="text-link" href={service.docs} target="_blank" rel="noreferrer">Product documentation<ArrowRight size={14} aria-hidden="true" /></a>
          </div>
        })}
        <Link className="button button-secondary" to={`/architecture/${diagram}`} state={{ incidentId: incident.id }}>Open related diagram<ArrowRight size={15} aria-hidden="true" /></Link></div>
      </details>
    </li>)}</ol>
  </section>
}

function TechnicalEvidence({ incident, simulated, industry }: { incident: IncidentDetail; simulated: boolean; industry: SimulationIndustry }) {
  const roles = simulated ? simulationAgentRoster(industry) : []
  return <section aria-labelledby="technical-evidence-title" className="incident-insights">
    <header className="overview-section-heading"><h2 id="technical-evidence-title">Technical Evidence</h2>
      <p>{simulated ? 'Persisted browser records are simulated. No live model usage, identity or trace evidence exists.' : 'Records from the authorized local backend. No Foundry model usage, cloud identity or trace is available.'}</p>
    </header>
    <Card title="Run identifiers and checkpoints" note={<Badge>{simulated ? 'Simulated records' : 'Local backend'}</Badge>}>
      <dl className="detail-list platform-identifiers">
        <dt>Incident</dt><dd className="mono">{incident.id}</dd>
        <dt>Business event</dt><dd className="mono">{incident.event_id}</dd>
        <dt>Data reference</dt><dd>{incident.analysis.product.sku} · record {incident.analysis.product.id}</dd>
        <dt>Workflow checkpoint</dt><dd>{incident.workflow ? `${label(incident.workflow.state)} · version ${incident.workflow.version}` : 'No checkpoint recorded'}</dd>
        <dt>Proposal</dt><dd>{incident.proposal ? `${incident.proposal.id} · ${label(incident.proposal.status)}` : 'No proposal recorded'}</dd>
        <dt>Committed action</dt><dd>{incident.order ? `${incident.order.id} · ${money(incident.order.total_cents)}` : 'No action recorded'}</dd>
      </dl>
    </Card>
    <Card title={simulated ? 'Scripted events and role evidence' : 'Policy, decision and transaction evidence'}>
      {incident.timeline.length === 0 ? <p className="secondary">No timeline events have been recorded.</p>
        : <ul className="evidence-events">{incident.timeline.map((event) => {
          const role = roles.find(({ id }) => id === event.agent?.id)
          return <li key={event.id}><details className="platform-details">
            <summary>{event.actor} · {label(event.kind)} <time className="secondary" dateTime={event.created_at}>{timestamp(event.created_at)}</time></summary>
            <p className="mono secondary">{event.id}</p><p>{event.message}</p>
            {role && <p className="secondary">Scripted role: {role.name}</p>}
          </details></li>
        })}</ul>}
    </Card>
  </section>
}

export default function IncidentInsights({ view, ...props }: { view: 'technology' | 'evidence'; incident: IncidentDetail; simulated: boolean; industry: SimulationIndustry }) {
  return view === 'technology' ? <TechnologyLens {...props} /> : <TechnicalEvidence {...props} />
}
