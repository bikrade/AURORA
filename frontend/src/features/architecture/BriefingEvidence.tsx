import { Link } from 'react-router-dom'
import { Badge, Card } from '../../components/ui'
import { simulationAgentRoster } from '../../services/simulation-story'
import { executionOutcome, type GalleryContext } from './context'

export function ExecutionEvidence({ context, failed }: { context: GalleryContext; failed: boolean }) {
  const outcome = executionOutcome(context, failed)
  return <section className="arch-evidence" aria-label="Business execution outcomes">
    <p className="arch-context-strip"><Badge tone="teal">{outcome.autonomy}</Badge> {outcome.boundary}</p>
    <div className="arch-outcome-grid">
      <Card title="Business outcome"><p>{outcome.business}</p><small>{outcome.provenance}</small></Card>
      <Card title="Operational outcome"><p>{outcome.operational}</p>
        {context.incident?.summary && <details><summary>Recorded evidence</summary><p>{context.incident.summary}</p></details>}
      </Card>
      <Card title="Financial or service impact"><p>{outcome.value}</p><small>Not realized financial impact.</small></Card>
    </div>
    {context.incident && <Link className="arch-evidence-link" to={`/incidents/${context.incident.id}`}>Open incident and evidence</Link>}
  </section>
}

export function AgentInventory({ context }: { context: GalleryContext }) {
  if (!context.industry) return null
  const roles = simulationAgentRoster(context.industry)
  return <Card className="arch-evidence" title={`Illustrative ${context.industry.name} agent inventory`} note={<Badge>Not connected</Badge>}>
    <p className="secondary">The artwork shows example Retail roles. These are the selected industry's logical roles, not independently registered agents.</p>
    <div className="table-scroll"><table aria-label="Illustrative AURORA agent inventory">
      <thead><tr>{['Agent name', 'Specialization', 'Identity model', 'Registration', 'Observability'].map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
      <tbody>{roles.map((role) => <tr key={role.id}>
        <th scope="row">{role.name} Agent</th><td>{role.shortName}</td><td>Logical role</td><td>Illustrative</td><td>Not connected</td>
      </tr>)}</tbody>
    </table></div>
  </Card>
}
