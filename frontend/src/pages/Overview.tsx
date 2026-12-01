import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowDownUp, ArrowRight, CircleDollarSign, FileCheck2, ShieldCheck, Siren, TrendingUp, type LucideIcon } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../services/api'
import { money, number, timestamp } from '../lib/format'
import { Badge, Card, EmptyState, ErrorState, Loading, PageHeader, Status } from '../components/ui'
import { AgentNetwork } from '../components/AgentNetwork'
import { useDataMode } from '../hooks/useDataMode'

const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' })

function OverviewMetric({ title, value, note, icon: Icon, tone, action }: {
  title: string; value: string; note: string; icon: LucideIcon; tone: string; action?: ReactNode
}) {
  return <section className="kpi-card">
    <h3 className="kpi-label">{title}<span className={`metric-icon ${tone}`}><Icon size={17} aria-hidden="true" /></span></h3>
    <p className="kpi-value">{value}</p><p className="kpi-note">{note}</p>
    {action && <div className="kpi-action">{action}</div>}
  </section>
}

export function OverviewPage() {
  const simulated = useDataMode().mode === 'simulation'
  const health = useQuery({ queryKey: ['health'], queryFn: api.health })
  const overview = useQuery({ queryKey: ['overview'], queryFn: api.overview, refetchInterval: simulated ? 2000 : 10000, refetchOnMount: 'always' })
  const incidents = useQuery({ queryKey: ['incidents'], queryFn: api.incidents, refetchInterval: 5000 })
  if (overview.isPending) return <Loading />
  if (overview.error) return <ErrorState error={overview.error} retry={() => void overview.refetch()} />
  const data = overview.data
  const steps = [
    { title: 'Detect an issue', detail: simulated ? 'Run a scenario to flag a supply delay, demand surge or stock shortfall.' : 'Create a supplier incident using backend records.' },
    { title: 'Compare responses', detail: simulated ? 'Four scripted roles check stock, compare suppliers and estimate sales at risk.' : 'Compare stock, supplier quotes and sales at risk.' },
    { title: 'Apply spending rules', detail: 'Policy checks the proposed purchase and determines if a person must approve it.' },
    { title: 'Verify recovery', detail: 'Record the delivery to see stock recover. Placing an order alone does not add stock.' },
  ]
  const monthlySales = data.trend.map((row) => ({ period: monthFormat.format(new Date(row.year, row.month - 1)), revenue: row.revenue_cents / 100, cents: row.revenue_cents }))
  const largestMarket = Math.max(0, ...data.markets.map((market) => market.revenue_cents))
  const marginPerHundred = money(Math.abs(data.gross_margin_bps))
  const marginDescription = data.revenue_cents === 0 ? 'There are no sales to calculate a margin from.'
    : data.gross_margin_bps < 0 ? `Product costs exceeded sales by about ${marginPerHundred} for every $100 sold. Operating expenses are not included.`
      : `About ${marginPerHundred} of every $100 in sales remained after paying for products, before operating expenses.`
  return <>
    <PageHeader eyebrow="Executive overview" title="How AURORA responds to disruptions" description={simulated
      ? 'Follow a simulated business problem from the first alert to a recommended purchase and inventory recovery.'
      : 'Follow an incident using backend records. This rehearsal is human-led and does not run live agents.'}
      action={<Link className="button button-default" to="/simulator">{simulated ? 'Choose a Scenario' : 'Open Simulator'}<ArrowRight size={16} aria-hidden="true" /></Link>} />
    <section className="overview-guide" aria-labelledby="overview-guide-title">
      <h2 id="overview-guide-title">From alert to recovery</h2>
      <ol className="overview-steps">{steps.map(({ title, detail }, index) => <li key={title}>
        <span className="overview-step-number" aria-hidden="true">{index + 1}</span><div><h3>{title}</h3><p>{detail}</p></div>
      </li>)}</ol>
    </section>
    <section className="overview-section" aria-labelledby="overview-impact-title">
      <header className="overview-section-heading">
        <h2 id="overview-impact-title">{simulated ? 'Demo progress and impact' : 'Incident progress and impact'}</h2>
        <p>{simulated ? 'These numbers update as you run scenarios. They describe the demo, not actual business activity.' : 'These counts and estimates reflect incidents and purchases recorded by the backend.'}</p>
      </header>
      <div className="kpi-grid">
        <OverviewMetric title="Incidents needing follow-up" value={number(data.active_incidents)} icon={Siren} tone="amber"
          note="Issues still being handled or needing attention. Resolved, rejected and cancelled cases are excluded." />
        <OverviewMetric title="Purchases awaiting approval" value={number(data.pending_approvals)} icon={FileCheck2} tone="primary"
          note="Proposed purchases paused until someone approves or rejects them. No order has been placed for these proposals."
          action={data.pending_approvals > 0 && <Link className="text-link" to="/approvals">Review pending approvals<ArrowRight size={14} aria-hidden="true" /></Link>} />
        <OverviewMetric title="Estimated sales protected" value={money(data.estimated_protected_cents, true)} icon={ShieldCheck} tone="violet"
          note={data.completed_actions === 0 ? 'Potential sales loss avoided by orders already placed. No purchase has been placed yet.'
            : 'Potential sales loss avoided by orders already placed, compared with taking no action. This is an estimate, not recorded sales.'} />
      </div>
    </section>
    <div className="overview-primary-grid overview-work">
      <Card title="What each agent does" note={<Link className="text-link" to="/agents">Explore workforce<ArrowRight size={14} aria-hidden="true" /></Link>}>
        <p className="card-subtitle">The Chief Operating Agent coordinates three checks: Supply Chain checks stock and demand, Procurement compares suppliers, and Finance estimates costs and sales at risk.</p>
        <AgentNetwork compact />
      </Card>
      <Card title="Recent incidents" note={<Link className="text-link" to="/incidents">View all incidents<ArrowRight size={14} aria-hidden="true" /></Link>}>
        <p className="card-subtitle">Open an incident to see the evidence, recommended purchase, approval status and recovery.</p>
        {incidents.isPending ? <Loading /> : incidents.error ? <ErrorState error={incidents.error} retry={() => void incidents.refetch()} />
          : incidents.data.length === 0 ? <EmptyState title="No incidents recorded yet">{simulated ? 'Choose a scenario to see its progress here.' : 'Start a supplier disruption in the scenario simulator.'}</EmptyState>
            : <div className="incident-feed">{incidents.data.slice(0, 4).map((incident) => <Link className="incident-feed-row" key={incident.id} to={`/incidents/${incident.id}`}>
              <span className="feed-icon"><ArrowDownUp size={18} /></span><span><strong>{incident.title}</strong><small>{timestamp(incident.created_at)}</small></span><Status value={incident.status} /><ArrowRight size={16} />
            </Link>)}</div>}
      </Card>
    </div>
    <div className="assurance-strip"><ShieldCheck size={18} aria-hidden="true" /><span>{simulated ? 'Agents recommend. Policy decides what can proceed and when a person must approve.' : 'The backend checks policy and any required approval before a purchase can proceed.'}</span><span>{number(data.completed_actions)} {simulated ? 'simulated ' : ''}{data.completed_actions === 1 ? 'purchase placed' : 'purchases placed'}</span></div>
    <section className="overview-section overview-baseline" aria-labelledby="overview-baseline-title">
      <header className="overview-section-heading">
        <h2 id="overview-baseline-title">Business baseline</h2>
        <p>{simulated ? 'Illustrative sales history sets the scale of the simulated business. It is not revenue generated by agents.' : 'Historical backend sales provide context. These figures are not outcomes of the incident response.'}</p>
      </header>
      <div className="context-line"><Badge tone="teal">{data.period}</Badge><span>{number(data.markets.length)} markets with sales</span><span>Amounts in USD</span><span className="refresh-stamp">Updated {timestamp(data.refreshed_at)}</span></div>
      <div className="overview-secondary-grid">
        <OverviewMetric title="Total sales" value={money(data.revenue_cents, true)}
          note="Sales across all markets in the baseline period, before subtracting product costs." icon={CircleDollarSign} tone="primary" />
        <OverviewMetric title="Gross margin" value={data.revenue_cents === 0 ? 'N/A' : `${(data.gross_margin_bps / 100).toFixed(1)}%`}
          note={marginDescription} icon={TrendingUp} tone="teal" />
      </div>
      <div className="overview-secondary-grid">
        <Card title="Monthly sales" note={<Badge>{simulated ? 'Simulated history' : health.data?.data === 'synthetic' ? 'Synthetic history' : 'Backend history'}</Badge>}>
          <p className="card-subtitle">Each point is the total sales for that month across all markets, not a forecast.</p>
          {monthlySales.length === 0 ? <EmptyState title="No sales history">No months have sales records to chart.</EmptyState> : <>
            <div className="revenue-chart" role="img" aria-label="Monthly baseline sales in USD across all markets">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySales} margin={{ left: 0, right: 20, top: 16, bottom: 0 }}>
                  <defs><linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.25} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid stroke="var(--border)" vertical={false} strokeDasharray="3 5" />
                  <XAxis dataKey="period" tickLine={false} axisLine={false} tick={{ fill: 'var(--secondary)', fontSize: 11 }} />
                  <YAxis tickLine={false} axisLine={false} tickFormatter={(value: number) => money(value * 100, true)} tick={{ fill: 'var(--secondary)', fontSize: 11 }} width={58} />
                  <Tooltip formatter={(value) => money(Number(value) * 100)} contentStyle={{ background: 'var(--surface)', borderColor: 'var(--border)', borderRadius: 8 }} />
                  <Area type="monotone" dataKey="revenue" name="Sales (USD)" stroke="var(--primary-light)" strokeWidth={2} fill="url(#revenueFill)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <details className="monthly-sales-details"><summary>Show monthly sales values</summary>
              <table><thead><tr><th>Month</th><th>Sales (USD)</th></tr></thead><tbody>
                {monthlySales.map(({ period, cents }) => <tr key={period}><th scope="row">{period}</th><td>{money(cents)}</td></tr>)}
              </tbody></table>
            </details>
          </>}
        </Card>
        <Card title="Sales by market" note={<span className="secondary text-xs">USD</span>}>
          <p className="card-subtitle">Sales for the same period, split by market. The longest bar marks the highest sales total.</p>
          {data.markets.length === 0 ? <EmptyState title="No market sales">There are no market totals for this period.</EmptyState> :
            <div className="market-list">{data.markets.map((market) => <div className="market-row" key={market.code}>
              <span className="market-code" aria-hidden="true">{market.code}</span><div><div className="market-row-label"><span>{market.name}</span><strong>{money(market.revenue_cents)}</strong></div><div className="market-track" aria-hidden="true"><span style={{ width: `${largestMarket > 0 ? market.revenue_cents / largestMarket * 100 : 0}%` }} /></div></div>
            </div>)}</div>}
        </Card>
      </div>
    </section>
  </>
}
