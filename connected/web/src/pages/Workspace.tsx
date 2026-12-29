import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Cloud, RefreshCw, ShieldCheck } from 'lucide-react'
import { createApi, RequestError } from '../api'
import { useAuth } from '../auth/context'
import type { Approval, IncidentDetail, StartCommand } from '../contracts/api'
import { date, label, money, receiptLabels } from '../format'
import { readCommandReference, saveCommandReference, type CommandReference } from '../journal'
import { boundedReadInterval, maximumAutomaticReads } from '../polling'
import { ConfirmationDialog } from '../ui/ConfirmationDialog'
import { Badge, Button, Card, Empty, Failure, Footer, Loading, SimulationLink } from '../ui/Primitives'
import { AzureEvidencePanel } from './AzureEvidence'
import { ApprovalFacts, ApprovalsView, ExecutionsView, IncidentView } from './RecordViews'
import { ScenarioPicker, type RunChoice } from './ScenarioPicker'

type Selection = { kind: 'decision'; approval: Approval; decision: 'APPROVED' | 'REJECTED' } | { kind: 'receipt'; incident: IncidentDetail }
type Command = { kind: 'start'; start: StartCommand } | Selection

const settled = ['RESOLVED', 'REJECTED', 'FAILED', 'CANCELLED', 'OBSERVED', 'RECOMMENDED']

function commandReference(command: Command): CommandReference {
  return {
    id: crypto.randomUUID(), kind: command.kind, phase: 'pending',
    reference: command.kind === 'start' ? command.start.eventId : command.kind === 'decision' ? command.approval.id : command.incident.id,
    event_id: command.kind === 'start' ? command.start.eventId : command.kind === 'receipt' ? command.incident.event_id ?? null : null,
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
  const [industryId, setIndustryId] = useState('retail')
  const [choice, setChoice] = useState<RunChoice>({ scenarioId: 'supplier-disruption', level: 'L3', injectFailure: false, resetBaseline: true })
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
  const incidents = useQuery({ queryKey: ['connected', 'incidents', industryId], queryFn: ({ signal }) => api.incidents(signal, industryId), enabled, refetchInterval: boundedReadInterval })
  // Reconciling a lost start must search every industry, because the choice resets on reload.
  const allIncidents = useQuery({ queryKey: ['connected', 'incidents'], queryFn: ({ signal }) => api.incidents(signal), enabled: enabled && journal?.kind === 'start' })
  const approvals = useQuery({ queryKey: ['connected', 'approvals'], queryFn: ({ signal }) => api.approvals(signal), enabled, refetchInterval: boundedReadInterval })
  const executions = useQuery({ queryKey: ['connected', 'executions'], queryFn: ({ signal }) => api.executions(signal), enabled, refetchInterval: boundedReadInterval })
  const incident = useQuery({
    queryKey: ['connected', 'incident', selectedId], queryFn: ({ signal }) => api.incident(selectedId!, signal), enabled: enabled && Boolean(selectedId),
    refetchInterval: (query) => query.state.data && settled.includes(query.state.data.status) ? false : boundedReadInterval(query),
  })
  const catalog = useQuery({ queryKey: ['connected', 'catalog'], queryFn: ({ signal }) => api.catalog(signal), enabled })
  const summary = useQuery({ queryKey: ['connected', 'summary'], queryFn: ({ signal }) => api.summary(signal), enabled, refetchInterval: boundedReadInterval })
  // Receipt resolves the incident before its events are delivered, so wait for delivery too.
  const evidence = useQuery({
    queryKey: ['connected', 'evidence', selectedId], queryFn: ({ signal }) => api.evidence(selectedId!, signal), enabled: enabled && Boolean(selectedId),
    refetchInterval: (query) => incident.data && settled.includes(incident.data.status) && query.state.data?.events.every((event) => event.consumed_at) ? false : boundedReadInterval(query),
  })

  function setJournal(value: CommandReference | null) {
    journalRef.current = value
    setJournalState(value)
    if (!saveCommandReference(value)) setStorageFailed(true)
  }

  const mutation = useMutation({
    retry: false,
    mutationFn: async (command: Command) => {
      if (command.kind === 'start') return { kind: 'start' as const, record: await api.start(command.start) }
      if (command.kind === 'decision') return { kind: 'decision' as const, record: await api.decide(command.approval.id, command.decision, command.approval.digest) }
      return { kind: 'receipt' as const, record: await api.receive(command.incident.id) }
    },
    onMutate(command) {
      setJournal(commandReference(command))
      setFeedback(null)
      if (command.kind === 'start') setLastEvent(command.start.eventId)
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
  const availableScenario = runtime.data?.available_scenarios.some((item) => item.industry_id === industryId && item.scenario_id === choice.scenarioId) ?? false
  const industryName = catalog.data?.find((item) => item.id === industryId)?.name ?? 'Retail'
  const receipt = selection?.kind === 'receipt' ? receiptLabels(selection.incident.scenario) : null
  const matchedIncident = journal?.kind === 'start' && journal.event_id ? allIncidents.data?.find((item) => item.event_id === journal.event_id) : undefined
  const reconciled = Boolean(matchedIncident ||
    (journal?.kind === 'decision' && approvals.data?.some((item) => item.id === journal.reference && item.status === journal.target_status)) ||
    (journal?.kind === 'receipt' && incident.data?.id === journal.reference && incident.data.order?.status === 'RECEIVED'))
  const page = location.pathname === '/approvals' ? 'approvals' : location.pathname === '/executions' ? 'executions' : 'console'

  return <main id="main-content" className="workspace" tabIndex={-1}>
    <div className="workspace-ribbon"><div><Cloud size={18} aria-hidden="true" /><strong>Connected · {selectedId && incident.data ? incident.data.scenario.industry : industryName}</strong><span>Backend records only</span></div>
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
        {evidence.error && <Failure title="Azure evidence unavailable" error={evidence.error} retry={() => { void evidence.refetch() }} />}
        {incident.data && evidence.data && <AzureEvidencePanel evidence={evidence.data} incident={incident.data} />}
      </> : <section className="stack">
        {catalog.isPending && <Loading>Reading the industry catalog…</Loading>}
        {catalog.error && <Failure title="Industry catalog unavailable" error={catalog.error} retry={() => { void catalog.refetch() }} />}
        {catalog.data && catalog.data.length > 0 && <ScenarioPicker industries={catalog.data} summaries={summary.data ?? null} industryId={industryId} choice={choice}
          blocked={blocked} pending={mutation.isPending} available={availableScenario}
          onIndustry={(id) => { setIndustryId(id); setChoice({ ...choice, scenarioId: catalog.data.find((item) => item.id === id)?.scenarios[0]?.id ?? choice.scenarioId }) }}
          onChoice={setChoice}
          onStart={() => issue({ kind: 'start', start: { industryId, eventId: crypto.randomUUID(), ...choice } })} />}
        <Card title={`${industryName} server incidents`}>
          {incidents.isPending && <Loading />}{incidents.error && <Failure error={incidents.error} retry={() => { void incidents.refetch() }} />}
          {incidents.data?.length === 0 && <Empty title="No incidents recorded">Submit a scenario above to create the first one.</Empty>}
          <ul className="incident-list">{incidents.data?.map((record) => <li key={record.id}><Link to={`/incidents/${record.id}`}><div><strong>{record.title}</strong><p>{record.summary || 'No server summary recorded yet.'}</p><small className="mono">{record.id}</small></div><Badge>{label(record.status)}</Badge><ArrowRight size={17} aria-hidden="true" /></Link></li>)}</ul>
        </Card>
      </section>}
    </>}
    <div className="boundary-strip"><ShieldCheck size={17} aria-hidden="true" /><p>SQL, server policy and exact-parameter approvals own consequential actions. This app has no direct purchase, reset or seed endpoint. Failover is an external link, never a transaction transfer.</p></div>
    <Footer />
    <ConfirmationDialog open={selection !== null} pending={mutation.isPending} disabled={journal?.phase === 'uncertain'} returnFocus={triggerRef}
      title={selection?.kind === 'decision' ? selection.decision === 'APPROVED' ? 'Approve this exact proposal?' : 'Reject this exact proposal?' : receipt?.title ?? 'Record goods received?'}
      description={selection?.kind === 'decision' ? 'Review the supplier, quantity, total and binding below. This decision applies only to this server proposal.' : 'Confirm actual completion against the server order below. Only the API can update inventory.'}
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
