import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, ShieldCheck, X } from 'lucide-react'
import { money, number, timestamp } from '../lib/format'
import { Badge, Button, Card, Confirm, EmptyState, ErrorState, Loading, PageHeader, Status } from '../components/ui'
import { useOperation } from '../hooks/useOperation'
import { useDataMode } from '../hooks/useDataMode'

export function ApprovalsPage() {
  const { api, industry, mode } = useDataMode()
  const simulated = mode === 'simulation'
  const capacity = simulated && industry.terms.buffer === 'capacity'
  const mitigation = simulated && industry.terms.action === 'mitigation'
  const query = useQuery({ queryKey: ['approvals'], queryFn: api.approvals, refetchInterval: 5000 })
  const operation = useOperation()
  return <>
    <PageHeader eyebrow="Human oversight" title="Approval Centre" description="Clear evidence. Exact parameters. You remain in control." />
    <div className="notice"><ShieldCheck size={18} /><span>{simulated ? 'Each decision uses the required simulated approver role and affects only browser data, never actual purchases.' : 'Local development identity: Administrator. Real customer access requires validated Microsoft Entra authentication.'}</span></div>
    {operation.error && <p className="mutation-error" role="alert">{operation.error.message}</p>}
    {operation.isSuccess && <p className="success-text" role="status">Decision recorded. {simulated ? 'View Incident & Evidence to see the outcome.' : 'The transaction still requires execution-time validation.'}</p>}
    {query.isPending ? <Loading /> : query.error ? <ErrorState error={query.error} retry={() => void query.refetch()} /> :
      query.data.length === 0 ? <Card><EmptyState title="No decisions awaiting review">{simulated ? 'Run an L3 scenario to see human approval in action.' : 'Create a purchase proposal from an incident. Values above the autonomous limit require approval.'}</EmptyState></Card>
        : <div className="approval-grid">{query.data.map((approval) => {
          const placesOrder = simulated && approval.autonomy_level === 'L3'
          return <Card key={approval.id}>
          <div className="approval-topline"><span className="approval-icon"><ShieldCheck size={22} /></span><Status value={approval.status} /></div>
          <p className="eyebrow">{approval.required_role}</p><h2>{approval.response ?? approval.supplier}</h2><p className="secondary">{approval.incident_title}</p>
          <p className="approval-amount">{money(approval.proposal.total_cents)}<span>USD</span></p>
          <dl className="detail-list"><dt>{mitigation ? 'Capacity addressed' : 'Purchase quantity'}</dt><dd>{number(approval.proposal.quantity)} units</dd>{approval.asset && <><dt>Asset</dt><dd>{approval.asset}</dd></>}<dt>Policy</dt><dd>{approval.policy_code === 'L3_REQUIRED_REVIEW' ? 'L3: human review required' : approval.policy_code ?? (approval.required_role === 'Executive Approver' ? 'EXECUTIVE_25000' : 'MANAGER_5000')}</dd><dt>Expires</dt><dd>{timestamp(approval.expires_at)}</dd><dt>Proposal origin</dt><dd>{approval.proposal.origin === 'simulation' ? 'Simulated agent' : 'Human-created'}</dd></dl>
          <Badge>{simulated ? 'Simulation parameter binding' : 'Bound to exact proposal parameters'}</Badge><p className="text-xs secondary digest">{simulated ? 'Simulation reference' : 'SHA-256'}: {approval.digest}</p>
          {approval.status === 'PENDING' && <div className="approval-actions">
            <Confirm title={mitigation ? 'Approve Simulated Mitigation?' : placesOrder ? 'Approve and Place Simulated Order?' : 'Approve This Exact Purchase?'}
              description={approval.response ? `Approve ${approval.response} at a modeled cost of ${money(approval.proposal.total_cents)}. Policy and budget will be rechecked. This does not authorize a live system change.`
                : `Approve ${number(approval.proposal.quantity)} units from ${approval.supplier} for ${money(approval.proposal.total_cents)}. ${placesOrder ? `L3 will recheck policy and place the simulated order if allowed. ${capacity ? 'Capacity will not change until you record activation.' : 'Inventory will not change until you record receipt.'}` : 'Your identity and the parameter digest will be recorded. Approval does not yet create a purchase order.'}`}
              trigger={<Button disabled={operation.isPending}><Check size={16} />Approve</Button>} onConfirm={() => operation.mutate(() => api.decide(approval, 'APPROVED'))} />
            <Confirm destructive title={mitigation ? 'Reject This Response Plan?' : 'Reject This Purchase?'} description="Reject the proposal and stop its execution. The decision will be retained in the audit trail."
              trigger={<Button disabled={operation.isPending} variant="secondary"><X size={16} />Reject</Button>} onConfirm={() => operation.mutate(() => api.decide(approval, 'REJECTED'))} />
          </div>}
          <Link className="text-link approval-incident-link" to={`/incidents/${approval.proposal.incident_id}`}>View Incident & Evidence<ArrowRight size={14} /></Link>
        </Card>})}</div>}
  </>
}
