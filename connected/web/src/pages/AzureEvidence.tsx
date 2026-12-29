import { Bot, CircleCheck, CircleDashed, Database, Network, ShieldCheck, Workflow } from 'lucide-react'
import type { AzureEvidence, IncidentDetail } from '../contracts/api'
import { date, label } from '../format'
import { Badge, Card, Empty } from '../ui/Primitives'

export function AzureEvidencePanel({ evidence, incident }: { evidence: AzureEvidence; incident: IncidentDetail }) {
  const published = evidence.events.filter((event) => event.published_at).length
  const consumed = evidence.events.filter((event) => event.consumed_at).length
  const completed = evidence.agents.filter((agent) => agent.status === 'COMPLETED' && agent.response_id).length
  const stages = [
    { icon: Database, service: 'Azure SQL', fact: `${evidence.events.length} business event${evidence.events.length === 1 ? '' : 's'} committed with the incident`, done: evidence.events.length > 0 },
    { icon: Network, service: 'Azure Service Bus', fact: `${published} published · ${consumed} consumed`, done: consumed > 0 },
    { icon: Workflow, service: 'Azure Durable Task', fact: evidence.workflow_instance ? `Instance ${evidence.workflow_instance}` : 'Not scheduled yet', done: evidence.workflow_instance !== null },
    { icon: Bot, service: 'Microsoft Foundry', fact: `${completed} of 4 role inferences with response IDs`, done: completed === 4 },
    { icon: ShieldCheck, service: 'Server policy', fact: incident.proposal ? `Proposal ${label(incident.proposal.status)}` : 'No executable proposal', done: Boolean(incident.proposal) },
    { icon: CircleCheck, service: 'Governed action', fact: incident.order ? `Order ${label(incident.order.status)}` : 'No order recorded', done: Boolean(incident.order) },
  ]
  return <section className="stack azure-evidence" aria-label="Azure service evidence">
    <Card title="Azure services at work" note={<Badge tone="primary">Recorded facts only</Badge>}>
      <ol className="pipeline">{stages.map(({ icon: Icon, service, fact, done }) => <li key={service} data-done={done}>
        <span className="stage-icon"><Icon size={18} aria-hidden="true" /></span><div><strong>{service}</strong><p>{fact}</p>
          <small>{done ? <CircleCheck size={12} aria-hidden="true" /> : <CircleDashed size={12} aria-hidden="true" />} {done ? 'Recorded' : 'Not recorded'}</small></div>
      </li>)}</ol>
    </Card>
    <Card title="Agent team results">
      {evidence.agents.length === 0 ? <Empty title="No role executions recorded yet">Results appear after the worker completes real Foundry inference.</Empty> :
        <ul className="agent-results">{evidence.agents.map((agent) => <li key={agent.role}>
          <div className="agent-result-heading"><strong>{agent.name}</strong><Badge tone={agent.status === 'FAILED' ? 'error' : agent.status === 'COMPLETED' ? 'success' : 'warning'}>{label(agent.status)}</Badge></div>
          {agent.findings.length > 0 && <ul>{agent.findings.map((finding) => <li key={finding}>{finding}</li>)}</ul>}
          {agent.recommendations.length > 0 && <p><strong>Recommends:</strong> {agent.recommendations.join(' ')}</p>}
          <small>{agent.model} · {agent.tool_reads} evidence reads · {agent.attempts} attempt{agent.attempts === 1 ? '' : 's'}{agent.duration_ms === null ? '' : ` · ${agent.duration_ms} ms`}{agent.hosted_version ? ` · hosted version ${agent.hosted_version}` : ''}</small>
          <small className="mono">Response ID {agent.response_id ?? 'not recorded'}</small>
        </li>)}</ul>}
    </Card>
    <details className="technical-details"><summary>Service Bus delivery record</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Event delivery, horizontally scrollable"><table><thead><tr>
        <th>Event</th><th>Topic</th><th>Committed</th><th>Published</th><th>Consumed</th>
      </tr></thead><tbody>{evidence.events.map((event) => <tr key={event.id}><td>{event.type}<small className="mono">{event.id}</small></td><td>{event.topic ?? 'Internal'}</td>
        <td>{date(event.committed_at)}</td><td>{event.published_at ? date(event.published_at) : 'Pending'}</td><td>{event.consumed_at ? date(event.consumed_at) : 'Pending'}</td></tr>)}</tbody></table></div>
    </details>
  </section>
}
