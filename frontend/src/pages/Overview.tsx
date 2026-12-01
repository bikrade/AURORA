import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowDownUp, ArrowRight, CircleDollarSign, ShieldCheck, Siren, TrendingUp } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../services/api'
import { money, number, timestamp } from '../lib/format'
import { Badge, Card, EmptyState, ErrorState, Loading, PageHeader, Status } from '../components/ui'
import { AgentNetwork } from '../components/AgentNetwork'
import { useDataMode } from '../hooks/useDataMode'

export function OverviewPage() {
  const simulated = useDataMode().mode === 'simulation'
  const health = useQuery({ queryKey: ['health'], queryFn: api.health })
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, refetchInterval: 10000 })
  const incidents = useQuery({ queryKey: ['incidents'], queryFn: api.incidents, refetchInterval: 5000 })
  if (overview.isPending) return <Loading />
  if (overview.error) return <ErrorState error={overview.error} retry={() => void overview.refetch()} />
  const data = overview.data
  const metrics = [
    { title: 'Enterprise revenue', value: money(data.revenue_cents, true), note: data.period, icon: CircleDollarSign, tone: 'primary' },
    { title: 'Gross margin', value: `${(data.gross_margin_bps / 100).toFixed(1)}%`, note: 'Revenue less cost of goods sold', icon: TrendingUp, tone: 'teal' },
    { title: 'Estimated revenue protected', value: money(data.estimated_protected_cents, true), note: 'Projected, not realized customer ROI', icon: ShieldCheck, tone: 'violet' },
    { title: 'Active incidents', value: number(data.active_incidents), note: `${data.pending_approvals} pending executive decisions`, icon: Siren, tone: 'amber' },
  ]
  return <>
    <PageHeader eyebrow="Enterprise intelligence" title="Your enterprise, in focus." description="One connected view of operations, decisions and business resilience."
      action={<Link className="button button-default" to="/simulator">Open Simulator<ArrowRight size={16} /></Link>} />
    <div className="context-line"><Badge tone="teal">6 Asian markets</Badge><span>USD reporting</span><span>{simulated ? 'Simulated enterprise data' : `${health.data?.data ?? 'Backend'} enterprise data`}</span><span className="refresh-stamp">Refreshed {timestamp(data.refreshed_at)}</span></div>
    <div className="kpi-grid">{metrics.map(({ title, value, note, icon: Icon, tone }) => <section className="kpi-card" key={title}>
      <div className="kpi-label">{title}<span className={`metric-icon ${tone}`}><Icon size={17} aria-hidden="true" /></span></div>
      <p className="kpi-value">{value}</p><p className="kpi-note">{note}</p>
    </section>)}</div>
    <div className="overview-primary-grid">
      <Card title="Agent workforce" note={<Link className="text-link" to="/agents">Explore workforce<ArrowRight size={14} /></Link>}>
        <p className="card-subtitle">A coordinated operating model, with governance at its core.</p><AgentNetwork compact />
      </Card>
      <Card title="Enterprise revenue" note={<Badge>{simulated ? 'Simulated history' : health.data?.data === 'synthetic' ? 'Synthetic history' : 'Backend history'}</Badge>}>
        <div className="chart-summary"><strong>{money(data.revenue_cents, true)}</strong><span>Across all six markets</span></div>
        <div className="revenue-chart" role="img" aria-label={simulated ? 'Monthly revenue from simulated market stubs' : 'Monthly revenue from backend sales records'}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.trend.map((row) => ({ period: new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(row.year, row.month - 1)), revenue: row.revenue_cents / 100 }))} margin={{ left: 0, right: 12, top: 16, bottom: 0 }}>
              <defs><linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} /></linearGradient></defs>
              <CartesianGrid stroke="var(--border)" vertical={false} strokeDasharray="3 5" />
              <XAxis dataKey="period" tickLine={false} axisLine={false} tick={{ fill: 'var(--secondary)', fontSize: 11 }} />
              <YAxis tickLine={false} axisLine={false} tickFormatter={(value: number) => money(value * 100, true)} tick={{ fill: 'var(--secondary)', fontSize: 11 }} width={58} />
              <Tooltip formatter={(value) => money(Number(value) * 100)} contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8 }} />
              <Area type="monotone" dataKey="revenue" name="Revenue (USD)" stroke="var(--primary-light)" strokeWidth={2} fill="url(#revenueFill)" isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div><p className="chart-footnote">{simulated ? 'Source: illustrative browser dataset. Simulated market revenue, not actual sales.' : 'Source: backend historical sales transactions. No forecast values.'}</p>
      </Card>
    </div>
    <div className="overview-secondary-grid">
      <Card title="Business incidents" note={<Link className="text-link" to="/incidents">View all<ArrowRight size={14} /></Link>}>
        {incidents.isPending ? <Loading /> : incidents.error ? <ErrorState error={incidents.error} retry={() => void incidents.refetch()} />
          : incidents.data.length === 0 ? <EmptyState title="A clear operating picture">No incidents recorded. Start a supplier disruption in the scenario simulator.</EmptyState>
            : <div className="incident-feed">{incidents.data.slice(0, 4).map((incident) => <Link className="incident-feed-row" key={incident.id} to={`/incidents/${incident.id}`}>
              <span className="feed-icon"><ArrowDownUp size={18} /></span><span><strong>{incident.title}</strong><small>{timestamp(incident.created_at)}</small></span><Status value={incident.status} /><ArrowRight size={16} />
            </Link>)}</div>}
      </Card>
      <Card title="Market performance" note={<span className="secondary text-xs">Revenue · USD</span>}>
        <div className="market-list">{data.markets.map((market) => <div className="market-row" key={market.code}><span className="market-code">{market.code}</span><div><div className="market-row-label"><span>{market.name}</span><strong>{money(market.revenue_cents, true)}</strong></div><div className="market-track"><span style={{ width: `${market.revenue_cents / Math.max(...data.markets.map((item) => item.revenue_cents)) * 100}%` }} /></div></div></div>)}</div>
      </Card>
    </div>
    <div className="assurance-strip"><ShieldCheck size={18} aria-hidden="true" /><span>Deterministic policy. Bound human approval. Auditable execution.</span><span>{data.completed_actions} governed transactions recorded</span></div>
  </>
}
