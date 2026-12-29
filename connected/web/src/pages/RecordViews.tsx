import { Check, PackageCheck, ShieldCheck, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Approval, Execution, IncidentDetail } from '../contracts/api'
import { date, label, money, receiptLabels } from '../format'
import { Badge, Button, Card, Empty } from '../ui/Primitives'

export function ApprovalFacts({ approval }: { approval: Approval }) {
  const proposal = approval.proposal
  return <dl className="facts">
    <div><dt>Incident</dt><dd>{approval.incident_title}<small className="mono">{proposal.incident_id}</small></dd></div>
    <div><dt>Supplier</dt><dd>{approval.supplier} <small>Supplier ID {proposal.supplier_id}</small></dd></div>
    <div><dt>Product / quote</dt><dd>Product {proposal.product_id} · Quote {proposal.quote_id}</dd></div>
    <div><dt>Quantity</dt><dd>{proposal.quantity.toLocaleString('en-US')}</dd></div>
    <div><dt>Server total</dt><dd className="financial">{money(proposal.total_cents)}</dd></div>
    <div><dt>Required role</dt><dd>{label(approval.required_role)}</dd></div>
    <div><dt>Expires</dt><dd>{date(approval.expires_at)}</dd></div>
    <div><dt>Approval / proposal</dt><dd className="mono">{approval.id}<br />{proposal.id}</dd></div>
    <div><dt>Binding digest</dt><dd className="mono">{approval.digest}</dd></div>
  </dl>
}

export function ApprovalsView({ approvals, blocked, onDecision }: {
  approvals: Approval[]; blocked: boolean
  onDecision(approval: Approval, decision: 'APPROVED' | 'REJECTED', trigger: HTMLButtonElement): void
}) {
  return <section className="stack" aria-label="Server approval records">
    <div className="page-title"><p className="eyebrow">Deterministic authority</p><h1>Approval centre</h1><p className="secondary">Review exact server values. Every decision is authorized by the API, never by a browser role check.</p></div>
    {approvals.length === 0 && <Card><Empty title="No approvals recorded">A worker-created proposal will appear here only when the server records an approval request.</Empty></Card>}
    {approvals.map((approval) => <Card key={approval.id} className="approval-card" title={approval.incident_title} note={<Badge tone={approval.status === 'PENDING' ? 'warning' : 'neutral'}>{label(approval.status)}</Badge>}>
      <ApprovalFacts approval={approval} />
      <div className="inline-actions"><Link className="text-link" to={`/incidents/${approval.proposal.incident_id}`}>View incident and evidence</Link>
        {approval.status === 'PENDING' && <><Button disabled={blocked} onClick={(event) => onDecision(approval, 'APPROVED', event.currentTarget)}><Check size={15} aria-hidden="true" />Approve</Button>
          <Button variant="secondary" disabled={blocked} onClick={(event) => onDecision(approval, 'REJECTED', event.currentTarget)}><X size={15} aria-hidden="true" />Reject</Button></>}
      </div>
    </Card>)}
  </section>
}

export function ExecutionsView({ executions }: { executions: Execution[] }) {
  return <section className="stack"><div className="page-title"><p className="eyebrow">Actual participation, not an animation</p><h1>Recorded role executions</h1>
    <p className="secondary">Only API records are shown. Configuration, a successful sign-in or a deployment badge does not prove inference. Private reasoning and arbitrary model payloads are not displayed.</p></div>
    {executions.length === 0 ? <Card><Empty title="No model executions recorded">There is no inference or token evidence to show. No synthetic trace has been substituted.</Empty></Card> : executions.map((execution) => <Card key={execution.id} title={label(execution.agent_id)} note={<Badge>{label(execution.status)}</Badge>}>
      {execution.summary && <p>{execution.summary}</p>}
      <dl className="facts execution-facts">
        <div><dt>Model (recorded)</dt><dd>{execution.model}</dd></div><div><dt>Recorded at</dt><dd>{date(execution.created_at)}</dd></div>
        <div><dt>Input / output tokens</dt><dd>{execution.input_tokens ?? 'Not recorded'} / {execution.output_tokens ?? 'Not recorded'}</dd></div>
        <div><dt>Duration</dt><dd>{execution.duration_ms === null ? 'Not recorded' : `${execution.duration_ms} ms`}</dd></div>
        <div><dt>Execution ID</dt><dd className="mono">{execution.id}</dd></div><div><dt>Model response ID</dt><dd className="mono">{execution.response_id ?? 'Not recorded'}</dd></div>
      </dl><Link className="text-link" to={`/incidents/${execution.incident_id}`}>Open incident</Link>
    </Card>)}
  </section>
}

export function IncidentView({ incident, blocked, onReceipt }: {
  incident: IncidentDetail; blocked: boolean; onReceipt(incident: IncidentDetail, trigger: HTMLButtonElement): void
}) {
  const { scenario } = incident
  const labels = receiptLabels(scenario)
  const sales = scenario.impact === 'sales'
  const rate = scenario.time_unit === 'hour' ? 'hourly' : 'daily'
  return <section className="stack">
    <div className="page-title"><Link className="text-link" to="/">← Command centre</Link><p className="eyebrow">{scenario.industry} · {scenario.name}</p><h1>{incident.title}</h1>
      <div className="inline-actions"><Badge tone={incident.status === 'FAILED' ? 'error' : 'primary'}>{label(incident.status)}</Badge>{incident.autonomy_level && <Badge>{incident.autonomy_level}</Badge>}
        <a className="text-link" href="#incident-outcome">View decision &amp; outcome ↓</a></div>
      <p className="secondary">{incident.summary || 'The server has not recorded a summary yet.'}</p>
      <p className="mono secondary">Incident {incident.id}{incident.event_id ? ` · Event ${incident.event_id}` : ''}</p>
    </div>
    <div className="incident-grid">
      <div className="stack"><Card title="Operational context">
        <h3>{incident.analysis.product.name}</h3><p className="secondary">{incident.analysis.product.sku}</p>
        <dl className="facts"><div><dt>{sales ? 'At-risk revenue' : 'Estimated delay cost'}</dt><dd className="financial">{money(incident.analysis.at_risk_cents)}</dd></div></dl>
        <p className="fine-print">Server estimate, not realized benefit. {incident.analysis.methodology}</p>
        {incident.analysis.markets.map((market) => <div className="market-record" key={market.country}><strong>{market.country}</strong><p>{market.stock.toLocaleString('en-US')} {scenario.buffer === 'capacity' ? 'capacity available' : 'in stock'} · {market.daily_demand.toLocaleString('en-US')} {rate} demand{scenario.unit_label === 'units' ? '' : ` (${scenario.unit_label})`}</p><small>{market.coverage_days} {scenario.time_unit}s’ cover (server)</small></div>)}
      </Card><Card title="Workflow checkpoint"><Badge>{incident.workflow ? label(incident.workflow.state) : 'Not recorded'}</Badge>
        {incident.workflow && <p className="fine-print">Checkpoint version {incident.workflow.version}</p>}
        {incident.workflow?.error && <p className="warning-text">The server recorded a workflow error. Review authorized server telemetry before further action. No inference was substituted.</p>}
      </Card></div>
      <Card title="Recorded timeline">
        {incident.timeline.length === 0 ? <Empty title="No activity recorded yet">The worker owns assessment and planning. Read polling does not start or replay a command.</Empty> :
          <ol className="timeline">{incident.timeline.map((entry) => <li key={entry.id}><span className="timeline-node" aria-hidden="true" /><div>
            <div className="timeline-meta"><strong>{label(entry.actor)}</strong><span>{date(entry.created_at)}</span></div><p>{entry.message}</p><small>{label(entry.kind)}</small>
          </div></li>)}</ol>}
      </Card>
      <div className="stack" id="incident-outcome" tabIndex={-1}><Card title="Decision & outcome">
        <ShieldCheck className="primary-text" size={24} aria-hidden="true" />
        {incident.proposal ? <><h3>Server proposal</h3><dl className="facts">
          <div><dt>Value</dt><dd className="financial">{money(incident.proposal.total_cents)}</dd></div>
          <div><dt>Quantity</dt><dd>{incident.proposal.quantity.toLocaleString('en-US')}</dd></div>
          <div><dt>Quote</dt><dd>{incident.proposal.quote_id}</dd></div>
          <div><dt>Status</dt><dd>{label(incident.proposal.status)}</dd></div>
          <div><dt>Proposal ID</dt><dd className="mono">{incident.proposal.id}</dd></div>
        </dl></> : <p className="secondary">No executable proposal recorded. L1 observes and L2 advises; neither authorizes a purchase.</p>}
        <Link className="button button-secondary" to="/approvals">Review server approvals</Link>
        {incident.order ? <div className="order-record"><h3>{labels.order}</h3><dl className="facts">
          <div><dt>Order</dt><dd className="mono">{incident.order.id}</dd></div><div><dt>Status</dt><dd>{label(incident.order.status)}</dd></div>
          <div><dt>Server total</dt><dd className="financial">{money(incident.order.total_cents)}</dd></div>
        </dl>{incident.order.status === 'ORDERED' && <Button disabled={blocked} onClick={(event) => onReceipt(incident, event.currentTarget)}><PackageCheck size={16} aria-hidden="true" />{labels.button}</Button>}</div> :
          <p className="fine-print">No purchase order is recorded. This browser cannot place one directly.</p>}
        <p className="fine-print">Receipt is separate from purchase. Only the server changes stock or budget.</p>
      </Card></div>
    </div>
    {incident.analysis.options.length > 0 && <Card title={scenario.action === 'mitigation' ? 'Server response comparison' : 'Server supplier comparison'}>
      <p className="fine-print">All values and eligibility come from the API; no totals or recommendations are calculated in the browser.</p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Supplier comparison, horizontally scrollable"><table><thead><tr>
        <th>{scenario.action === 'mitigation' ? 'Response / quote' : 'Supplier / quote'}</th><th>Quantity ({scenario.unit_label})</th><th>{scenario.action === 'mitigation' ? 'Response cost' : 'Procurement'}</th><th>Lead time</th><th>{sales ? 'Expected lost revenue' : 'Expected delay cost'}</th><th>Total business cost</th><th>Server eligibility</th>
      </tr></thead><tbody>{incident.analysis.options.map((option) => <tr key={option.quote_id}><td>{option.response ?? option.supplier}<small>{option.response ? `${option.supplier} · ` : ''}{option.country} · Quote {option.quote_id}{option.quote_id === incident.analysis.recommended_quote_id ? ' · Recommended by server' : ''}</small></td>
        <td>{option.quantity.toLocaleString('en-US')}</td><td>{money(option.total_cents)}</td><td>{option.lead_days} {scenario.time_unit}{option.lead_days === 1 ? '' : 's'}</td><td>{money(option.lost_revenue_cents)}</td><td>{money(option.business_cost_cents)}</td><td>{option.eligible ? 'Eligible' : 'Ineligible'}</td>
      </tr>)}</tbody></table></div>
    </Card>}
  </section>
}
