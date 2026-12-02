import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Cloud, Eye, Hand, Lightbulb, Play, RefreshCw, ShieldCheck } from 'lucide-react'
import { createApi, RequestError } from '../api'
import { useAuth } from '../auth/context'
import type { Approval, AutonomyLevel, IncidentDetail } from '../contracts/api'
import { date, label, money } from '../format'
import { readCommandReference, saveCommandReference, type CommandReference } from '../journal'
import { boundedReadInterval, maximumAutomaticReads } from '../polling'
import { ConfirmationDialog } from '../ui/ConfirmationDialog'
import { Badge, Button, Card, Empty, Failure, Footer, Loading, SimulationLink } from '../ui/Primitives'
import { ApprovalFacts, ApprovalsView, ExecutionsView, IncidentView } from './RecordViews'

type Selection = { kind: 'decision'; approval: Approval; decision: 'APPROVED' | 'REJECTED' } | { kind: 'receipt'; incident: IncidentDetail }
type Command = { kind: 'start'; eventId: string; level: AutonomyLevel } | Selection

const levels: { value: AutonomyLevel; name: string; detail: string; icon: typeof Eye }[] = [
  { value: 'L1', name: 'Observe', detail: 'Read evidence only. No proposal or purchase.', icon: Eye },
  { value: 'L2', name: 'Advise', detail: 'Recommend a response. No executable proposal.', icon: Lightbulb },
  { value: 'L3', name: 'Human approval', detail: 'Pause for a binding, authorized human decision.', icon: Hand },
  { value: 'L4', name: 'Within limits', detail: 'At most USD 5,000, within server policy and budget. Above-limit actions stop.', icon: ShieldCheck },
]

function commandReference(command: Command): CommandReference {
  return {
    id: crypto.randomUUID(), kind: command.kind, phase: 'pending',
    reference: command.kind === 'start' ? command.eventId : command.kind === 'decision' ? command.approval.id : command.incident.id,
    event_id: command.kind === 'start' ? command.eventId : command.kind === 'receipt' ? command.incident.event_id ?? null : null,
    target_status: command.kind === 'decision' ? command.decision : command.kind === 'receipt' ? 'RECEIVED' : null,
  }
}

export function Workspace() {
  const auth = useAuth()
  const api = useMemo(() => createApi(auth.getToken), [auth.getToken])
  const cache = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const selectedId = /^\/incidents\/([A-Za-z0-9_-]+)$/.exec(location.pathname)?.[1]
  const [level, setLevel] = useState<AutonomyLevel>('L3')
  const [selection, setSelection] = useState<Selection | null>(null)
  const [journal, setJournalState] = useState<CommandReference | null>(readCommandReference)
  const journalRef = useRef(journal)
  const busyRef = useRef(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const [storageFailed, setStorageFailed] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [lastEvent, setLastEvent] = useState<string | null>(journal?.event_id ?? null)
  const identity = useQuery({ queryKey: ['connected', 'me'], queryFn: ({ signal }) => api.me(signal) })
  const enabled = identity.isSuccess
  const runtime = useQuery({ queryKey: ['connected', 'runtime'], queryFn: ({ signal }) => api.runtime(signal), enabled })
  const incidents = useQuery({ queryKey: ['connected', 'incidents'], queryFn: ({ signal }) => api.incidents(signal), enabled, refetchInterval: boundedReadInterval })
  const approvals = useQuery({ queryKey: ['connected', 'approvals'], queryFn: ({ signal }) => api.approvals(signal), enabled, refetchInterval: boundedReadInterval })
  const executions = useQuery({ queryKey: ['connected', 'executions'], queryFn: ({ signal }) => api.executions(signal), enabled, refetchInterval: boundedReadInterval })
  const incident = useQuery({
    queryKey: ['connected', 'incident', selectedId], queryFn: ({ signal }) => api.incident(selectedId!, signal), enabled: enabled && Boolean(selectedId),
    refetchInterval: (query) => query.state.data && ['RESOLVED', 'REJECTED', 'FAILED', 'CANCELLED', 'OBSERVED', 'RECOMMENDED'].includes(query.state.data.status) ? false : boundedReadInterval(query),
  })

  function setJournal(value: CommandReference | null) {
    journalRef.current = value
    setJournalState(value)
    if (!saveCommandReference(value)) setStorageFailed(true)
  }

  const mutation = useMutation({
    retry: false,
    mutationFn: async (command: Command) => {
      if (command.kind === 'start') return { kind: 'start' as const, record: await api.start(command.eventId, command.level) }
      if (command.kind === 'decision') return { kind: 'decision' as const, record: await api.decide(command.approval.id, command.decision, command.approval.digest) }
      return { kind: 'receipt' as const, record: await api.receive(command.incident.id) }
    },
    onMutate(command) {
      setJournal(commandReference(command))
      setFeedback(null)
      if (command.kind === 'start') setLastEvent(command.eventId)
    },
    onSuccess(result) {
      setJournal(null)
      triggerRef.current = null
      setSelection(null)
      setFeedback(result.kind === 'start' ? 'The API recorded the event. The worker owns inference, proposal and purchase.'
        : result.kind === 'decision' ? 'The API recorded the decision. Any purchase is owned by the worker after server revalidation.' : 'The API confirmed goods receipt.')
      void cache.invalidateQueries({ queryKey: ['connected'] })
      if (result.kind === 'start') void navigate(`/incidents/${result.record.id}`)
    },
    onError(error) {
      if (error instanceof RequestError && !error.uncertain) setJournal(null)
      else if (journalRef.current) setJournal({ ...journalRef.current, phase: 'uncertain' })
    },
    onSettled() { busyRef.current = false },
  })

  function issue(command: Command) {
    if (busyRef.current || journalRef.current) return
    busyRef.current = true
    mutation.mutate(command)
  }

  function openSelection(value: Selection, trigger: HTMLButtonElement) {
    mutation.reset()
    triggerRef.current = trigger
    setSelection(value)
  }

  const refresh = () => { void cache.invalidateQueries({ queryKey: ['connected'] }) }
  const blocked = mutation.isPending || journal !== null
  const availableScenario = runtime.data?.available_scenarios.some((item) => item.industry_id === 'retail' && item.scenario_id === 'supplier-disruption') ?? false
  const matchedIncident = journal?.kind === 'start' && journal.event_id ? incidents.data?.find((item) => item.event_id === journal.event_id) : undefined
  const reconciled = Boolean(matchedIncident ||
    (journal?.kind === 'decision' && approvals.data?.some((item) => item.id === journal.reference && item.status === journal.target_status)) ||
    (journal?.kind === 'receipt' && incident.data?.id === journal.reference && incident.data.order?.status === 'RECEIVED'))
  const page = location.pathname === '/approvals' ? 'approvals' : location.pathname === '/executions' ? 'executions' : 'console'

  return <main id="main-content" className="workspace" tabIndex={-1}>
    <div className="workspace-ribbon"><div><Cloud size={18} aria-hidden="true" /><strong>Connected · Retail</strong><span>Backend records only</span></div>
      <SimulationLink compact /></div>
    <nav className="workspace-nav" aria-label="Connected workspace">
      <NavLink end to="/">Command centre</NavLink><NavLink to="/approvals">Approval centre</NavLink><NavLink to="/executions">Recorded executions</NavLink>
      <Button variant="ghost" onClick={refresh}><RefreshCw size={14} aria-hidden="true" />Refresh reads</Button>
    </nav>
    <p className="polling-note">Automatic GET polling: at most {maximumAutomaticReads} reads per record view, every 5 seconds while visible; stops on errors. Commands are never retried automatically.</p>
    {identity.isPending && <Loading>Validating your identity with the API…</Loading>}
    {identity.error && <><Failure title="API identity unavailable" error={identity.error} retry={() => { void identity.refetch() }} />
      <Button variant="secondary" onClick={() => { void auth.signIn() }}>Sign in again with Microsoft</Button></>}
    {identity.data && <div className="identity-line"><span>API identity: <strong>{identity.data.id}</strong></span><span>Authentication: {identity.data.authentication}</span><span>Server role (informational): {label(identity.data.role)}</span></div>}
    {auth.error && <Failure title="Authentication needs attention" error={auth.error} />}
    {enabled && <>
      {runtime.isPending && <Loading>Checking backend runtime evidence…</Loading>}
      {runtime.error && <Failure title="Runtime dependency check unavailable" error={runtime.error} retry={() => { void runtime.refetch() }} />}
      {runtime.data && <section className="runtime-card" aria-label="Connected runtime evidence">
        <div className="runtime-heading"><h2>Runtime evidence</h2><Badge tone="warning">{label(runtime.data.status)}</Badge><small>Checked {date(runtime.data.checked_at)}</small></div>
        <p>{runtime.data.detail}</p><dl className="runtime-facts">
          <div><dt>API data source</dt><dd>{runtime.data.data_source}</dd></div><div><dt>Database</dt><dd>{runtime.data.database}</dd></div>
          <div><dt>Foundry configuration</dt><dd>{runtime.data.foundry_configured ? 'Configured — inference not established by this check' : 'Not configured'}</dd></div>
          <div><dt>Recorded role executions</dt><dd>{runtime.data.recorded_role_executions}</dd></div><div><dt>Quarantined outbox events</dt><dd>{runtime.data.quarantined_outbox_events}</dd></div>
        </dl>
      </section>}
      {journal?.phase === 'uncertain' && <div className="notice notice-warning reconciliation" role="alert"><ShieldCheck size={22} aria-hidden="true" /><div>
        <h2>Command outcome uncertain — reconcile before continuing</h2><p>No mutation will be replayed. Keep these references, refresh server records, and reconcile with the backend before another action.</p>
        <dl className="facts"><div><dt>Command</dt><dd>{label(journal.kind)}</dd></div><div><dt>Reference</dt><dd className="mono">{journal.reference}</dd></div>
          {journal.event_id && <div><dt>Event ID</dt><dd className="mono">{journal.event_id}</dd></div>}</dl>
        <div className="inline-actions"><Button variant="secondary" onClick={refresh}>Recheck records only</Button>
          {matchedIncident && <Link className="text-link" to={`/incidents/${matchedIncident.id}`}>Open matching server incident</Link>}
          {journal.kind === 'receipt' && <Link className="text-link" to={`/incidents/${journal.reference}`}>Read referenced incident</Link>}
          {reconciled && <Button variant="secondary" onClick={() => { setJournal(null); mutation.reset() }}>Matching server outcome found — clear warning</Button>}
        </div><p className="fine-print">This reference survives reload in this tab. The independent Simulation receives none of it.</p>
      </div></div>}
      {storageFailed && <Failure title="Reference persistence unavailable" error="This browser could not save the command reference. Keep the visible event/reference ID before leaving this tab." />}
      {mutation.error && <Failure title="Command not confirmed" error={mutation.error} />}
      {feedback && <p className="notice notice-success" role="status">{feedback}</p>}
      {lastEvent && <p className="event-reference">Most recent event reference <span className="mono">{lastEvent}</span></p>}
      {page === 'approvals' ? <>
        {approvals.isPending && <Loading />}{approvals.error && <Failure error={approvals.error} retry={() => { void approvals.refetch() }} />}
        {approvals.data && <ApprovalsView approvals={approvals.data} blocked={blocked} onDecision={(approval, decision, trigger) => openSelection({ kind: 'decision', approval, decision }, trigger)} />}
      </> : page === 'executions' ? <>
        {executions.isPending && <Loading />}{executions.error && <Failure error={executions.error} retry={() => { void executions.refetch() }} />}
        {executions.data && <ExecutionsView executions={executions.data} />}
      </> : selectedId ? <>
        {incident.isPending && <Loading />}{incident.error && <Failure error={incident.error} retry={() => { void incident.refetch() }} />}
        {incident.data && <IncidentView incident={incident.data} blocked={blocked} onReceipt={(record, trigger) => openSelection({ kind: 'receipt', incident: record }, trigger)} />}
      </> : <section className="stack">
        <div className="page-title"><p className="eyebrow">Retail · One connected acceptance boundary</p><h1>Supplier disruption command centre</h1><p className="secondary">Submit an explicit event. Follow the worker’s actual progress, authorize exact server proposals, then separately confirm receipt.</p></div>
        <Card title="Choose the next run’s autonomy" note={<Badge tone="primary">{level}</Badge>}>
          <fieldset className="autonomy-grid"><legend className="sr-only">Autonomy level for the next supplier-disruption event</legend>{levels.map(({ value, name, detail, icon: Icon }) => <label className="autonomy-option" key={value}>
            <span className="autonomy-heading"><Icon size={18} aria-hidden="true" /><strong>{value} · {name}</strong><input type="radio" name="autonomy" value={value} checked={value === level} disabled={blocked} onChange={() => setLevel(value)} /></span><span>{detail}</span>
          </label>)}</fieldset>
          <div className="scenario-action"><div><p>Only Retail Supplier Disruption is exposed.</p><small>Submitting an event does not establish cloud acceptance. The API enforces the chosen level.</small></div>
            <Button disabled={blocked || !availableScenario} onClick={() => issue({ kind: 'start', eventId: crypto.randomUUID(), level })}><Play size={15} aria-hidden="true" />{mutation.isPending ? 'Awaiting server response…' : 'Submit supplier disruption'}</Button></div>
          {!availableScenario && <p className="warning-text">This backend has not advertised the supported scenario. Submission is unavailable.</p>}
        </Card>
        <Card title="Server incidents">
          {incidents.isPending && <Loading />}{incidents.error && <Failure error={incidents.error} retry={() => { void incidents.refetch() }} />}
          {incidents.data?.length === 0 && <Empty title="No incidents recorded">Start an explicit supplier-disruption event when the authenticated backend advertises the scenario.</Empty>}
          <ul className="incident-list">{incidents.data?.map((record) => <li key={record.id}><Link to={`/incidents/${record.id}`}><div><strong>{record.title}</strong><p>{record.summary || 'No server summary recorded yet.'}</p><small className="mono">{record.id}</small></div><Badge>{label(record.status)}</Badge><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul>
        </Card>
      </section>}
    </>}
    <div className="boundary-strip"><ShieldCheck size={17} aria-hidden="true" /><p>SQL, server policy and exact-parameter approvals own consequential actions. This app has no direct purchase, reset or seed endpoint. Failover is an external link, never a transaction transfer.</p></div>
    <Footer />
    <ConfirmationDialog open={selection !== null} pending={mutation.isPending} disabled={journal?.phase === 'uncertain'} returnFocus={triggerRef}
      title={selection?.kind === 'decision' ? selection.decision === 'APPROVED' ? 'Approve this exact proposal?' : 'Reject this exact proposal?' : 'Record goods received?'}
      description={selection?.kind === 'decision' ? 'Review the supplier, quantity, total and binding below. This decision applies only to this server proposal.' : 'Confirm actual receipt against the server order below. Only the API can update inventory.'}
      destructive={selection?.kind === 'decision' && selection.decision === 'REJECTED'}
      confirmLabel={selection?.kind === 'decision' ? selection.decision === 'APPROVED' ? 'Confirm approval' : 'Confirm rejection' : 'Confirm receipt'}
      onClose={() => { setSelection(null); mutation.reset() }} onConfirm={() => { if (selection) issue(selection) }}>
      {selection?.kind === 'decision' && <ApprovalFacts approval={selection.approval} />}
      {selection?.kind === 'receipt' && selection.incident.order && <dl className="facts">
        <div><dt>Incident</dt><dd>{selection.incident.title}<small className="mono">{selection.incident.id}</small></dd></div>
        <div><dt>Product</dt><dd>{selection.incident.analysis.product.name} · {selection.incident.analysis.product.sku}</dd></div>
        <div><dt>Order</dt><dd className="mono">{selection.incident.order.id}</dd></div>
        <div><dt>Server status</dt><dd>{label(selection.incident.order.status)}</dd></div>
        <div><dt>Server total</dt><dd className="financial">{money(selection.incident.order.total_cents)}</dd></div>
        <div><dt>Event ID</dt><dd className="mono">{selection.incident.event_id ?? 'Not recorded'}</dd></div>
      </dl>}
      {mutation.error && <Failure title="Command not confirmed" error={mutation.error} />}
    </ConfirmationDialog>
  </main>
}
