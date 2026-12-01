import type { ReactNode } from 'react'
import { Activity, CircleCheck, Eye, Lightbulb, LockKeyhole, PackageCheck, ShieldAlert, Zap, type LucideIcon } from 'lucide-react'
import { money, number } from '../lib/format'
import type { IncidentDetail, SupplierOption } from '../services/api'
import { autonomousPurchaseLimitCents, simulationAutonomyLabel, type SimulationAutonomyLevel } from '../services/simulation-autonomy'
import type { SimulationScenario } from '../services/simulation-scenarios'
import { costAdvantage, formatDays, simulationRunIsWorking } from '../services/simulation-story'

type OutcomeActions = { approval: ReactNode; receipt: ReactNode; overLimit: ReactNode }
type Outcome = {
  tone: 'observed' | 'advisory' | 'waiting' | 'complete' | 'working' | 'stopped'
  icon: LucideIcon
  title: string
  summary: string
  metric?: { value: string; caption: string }
  evidence?: ReactNode
  boundary?: string
  action?: ReactNode
}

function OutcomeFacts({ facts }: { facts: [string, string][] }) {
  return <dl className="outcome-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

function MarketReadings({ markets, scenario, recovered = false }: {
  markets: IncidentDetail['analysis']['markets']; scenario: SimulationScenario; recovered?: boolean
}) {
  return <ul className="outcome-readings">{markets.map((market) => {
    const original = scenario.markets.find(({ country_id }) => country_id === market.country_id)
    const sales = original?.recent_sales_per_day
    const cover = formatDays(Number(market.coverage_days))
    return <li key={market.country_id}>
      <strong>{market.country}</strong><strong>{recovered && original ? `${formatDays(original.stock / original.daily_demand)} to ` : ''}{cover} of cover</strong>
      <small>{number(market.stock)} units on hand{!recovered && sales !== undefined && ` · ${number(sales)} sold/day recently`}</small>
    </li>
  })}</ul>
}

function QuoteFacts({ quote }: { quote: SupplierOption }) {
  return <OutcomeFacts facts={[
    ['Supplier', quote.supplier],
    ['Quantity', `${number(quote.quantity)} units`],
    ['Quote price', money(quote.total_cents)],
    ['Delivery estimate', formatDays(quote.lead_days)],
  ]} />
}

function describeOutcome(incident: IncidentDetail, scenario: SimulationScenario, level: SimulationAutonomyLevel, actions: OutcomeActions): Outcome {
  const { analysis, order, proposal } = incident
  const recommended = analysis.options.find((quote) => quote.quote_id === analysis.recommended_quote_id)
  const chosen = analysis.options.find((quote) => quote.quote_id === proposal?.quote_id)

  if (incident.status === 'OBSERVED') {
    const shortest = Math.min(...analysis.markets.map((market) => Number(market.coverage_days)))
    return {
      tone: 'observed', icon: Eye, title: analysis.at_risk_cents > 0 ? 'Stock risk uncovered' : 'Stock and sales checked',
      summary: shortest < incident.disruption_days
        ? `Stock could run out after ${formatDays(shortest)}, before the ${incident.disruption_days}-day ${scenario.window_label.toLowerCase()} ends.`
        : 'The agents checked stock and recent sales for the affected markets.',
      metric: { value: money(analysis.at_risk_cents), caption: 'Estimated sales at risk at current stock levels' },
      evidence: <MarketReadings markets={analysis.markets} scenario={scenario} />,
      boundary: 'Observation complete. No recommendation, approval or purchase was made.',
    }
  }
  if (incident.status === 'RECOMMENDED' && recommended) {
    const difference = costAdvantage(analysis.options, recommended)
    return {
      tone: 'advisory', icon: Lightbulb, title: `Recommend ${recommended.supplier}`,
      summary: 'This supplier has the lowest estimated cost after accounting for both purchase price and forecast sales lost while waiting.',
      metric: difference !== undefined && difference > 0
        ? { value: `${money(difference)} lower`, caption: 'Estimated total business cost vs. the next-best eligible quote' }
        : { value: money(recommended.business_cost_cents), caption: 'Estimated total business cost' },
      evidence: <QuoteFacts quote={recommended} />,
      boundary: 'Advisory only. No purchase or approval was created.',
    }
  }
  if (order?.status === 'RECEIVED' && proposal) return {
    tone: 'complete', icon: PackageCheck, title: 'Inventory recovered',
    summary: 'Delivery is recorded and stock cover has been restored in the affected markets.',
    metric: { value: number(proposal.quantity), caption: 'Units received and added to inventory' },
    evidence: <><MarketReadings markets={analysis.markets} scenario={scenario} recovered /><OutcomeFacts facts={[['Purchase order', order.id]]} /></>,
    boundary: level === 'L3' ? 'A person approved the purchase. Receipt, not order placement, restored stock.'
      : 'The agents bought within policy. Receipt, not order placement, restored stock.',
  }
  if (order && proposal) {
    const facts: [string, string][] = [['Purchase order', order.id], ['Quantity ordered', `${number(proposal.quantity)} units`]]
    if (chosen) facts.push(['Supplier', chosen.supplier])
    return {
      tone: 'complete', icon: level === 'L4' ? Zap : CircleCheck,
      title: level === 'L4' ? 'Order placed automatically' : 'Order placed after approval',
      summary: level === 'L4' ? 'The eligible purchase passed the spending and budget checks without a human decision.'
        : 'A human approved the proposal. The agents rechecked policy and placed the simulated order.',
      metric: { value: money(order.total_cents), caption: level === 'L4'
        ? `Order value within the ${money(autonomousPurchaseLimitCents)} cap` : 'Approved order value' },
      evidence: <OutcomeFacts facts={facts} />,
      boundary: 'Budget reserved. Stock is unchanged until goods receipt.',
      action: actions.receipt,
    }
  }
  if (proposal?.status === 'AWAITING_APPROVAL') return {
    tone: 'waiting', icon: LockKeyhole, title: 'Waiting for human approval',
    summary: 'The agents have a proposal ready. A person must decide before an order can be placed.',
    metric: { value: money(proposal.total_cents), caption: 'Proposed spend, not yet committed' },
    evidence: chosen && <OutcomeFacts facts={[
      ['Supplier', chosen.supplier],
      ['Quantity proposed', `${number(proposal.quantity)} units`],
      ['Delivery estimate', formatDays(chosen.lead_days)],
    ]} />,
    boundary: 'Policy pause. No purchase order has been created.',
    action: actions.approval,
  }
  if (incident.status === 'LIMIT_BLOCKED') return {
    tone: 'waiting', icon: ShieldAlert, title: 'Spending limit stopped the order',
    summary: `The recommended purchase is above the ${money(autonomousPurchaseLimitCents)} autonomous limit.`,
    metric: recommended && { value: money(recommended.total_cents), caption: 'Recommended purchase value' },
    boundary: 'No purchase or approval request was created. L4 did not override the limit.',
    action: actions.overLimit,
  }
  if (incident.status === 'FAILED') return {
    tone: 'stopped', icon: ShieldAlert, title: 'Agents stopped safely',
    summary: 'A required check failed. The run stopped rather than making a decision without evidence.',
    boundary: 'No purchase order was created.',
  }
  if (incident.status === 'REJECTED' || incident.status === 'CANCELLED') {
    const denial = incident.timeline.findLast((event) => event.kind === 'policy' && event.message.startsWith('DENIED:'))
    return {
      tone: 'stopped', icon: ShieldAlert, title: 'No order was placed',
      summary: proposal?.status === 'REJECTED' ? 'A human rejected the proposal.' : denial?.message.slice('DENIED: '.length) ?? 'The run did not proceed to purchase.',
    }
  }
  if (simulationRunIsWorking(incident.status)) return {
    tone: 'working', icon: Activity, title: 'Agents are gathering evidence',
    summary: 'Follow the handoffs in the timeline. Their findings will appear here as soon as the cohort reaches an outcome.',
  }
  return {
    tone: 'stopped', icon: ShieldAlert, title: 'Outcome not available',
    summary: 'There is no outcome for this recorded state. Review the timeline for the last completed step.',
  }
}

export function SimulationOutcome({ incident, scenario, level, actions }: {
  incident: IncidentDetail; scenario: SimulationScenario; level: SimulationAutonomyLevel; actions: OutcomeActions
}) {
  const outcome = describeOutcome(incident, scenario, level, actions)
  const Icon = outcome.icon
  return <section id="simulation-outcome" tabIndex={-1} aria-label="Simulation outcome" className="run-outcome card" data-tone={outcome.tone}>
    <p className="sr-only" role="status">{outcome.title}</p>
    <div key={outcome.title} className={simulationRunIsWorking(incident.status) ? undefined : 'outcome-reveal'}>
      <div className="outcome-header"><span className="outcome-icon"><Icon size={20} aria-hidden="true" /></span>
        <div><p className="outcome-kicker">Simulated outcome</p><p className="outcome-level">{simulationAutonomyLabel(level)}</p></div></div>
      <h2>{outcome.title}</h2>
      <p className="outcome-copy">{outcome.summary}</p>
      {outcome.metric && <div className="outcome-metric"><strong>{outcome.metric.value}</strong><span>{outcome.metric.caption}</span></div>}
      {outcome.evidence}
      {outcome.boundary && <p className="outcome-boundary">{outcome.boundary}</p>}
      {outcome.action && <div className="outcome-action">{outcome.action}</div>}
    </div>
  </section>
}
