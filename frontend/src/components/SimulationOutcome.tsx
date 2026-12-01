import type { ReactNode } from 'react'
import { Activity, CircleCheck, Eye, Lightbulb, LockKeyhole, PackageCheck, ShieldAlert, Zap, type LucideIcon } from 'lucide-react'
import { money, number } from '../lib/format'
import type { IncidentDetail, SupplierOption } from '../services/api'
import { autonomousPurchaseLimitCents, simulationAutonomyLabel, type SimulationAutonomyLevel } from '../services/simulation-autonomy'
import type { SimulationScenario, SimulationTerms } from '../services/simulation-scenarios'
import { costAdvantage, formatDuration, simulationRunIsWorking } from '../services/simulation-story'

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

function MarketReadings({ markets, scenario, terms, recovered = false }: {
  markets: IncidentDetail['analysis']['markets']; scenario: SimulationScenario; terms: SimulationTerms; recovered?: boolean
}) {
  return <ul className="outcome-readings">{markets.map((market) => {
    const original = scenario.markets.find(({ country_id }) => country_id === market.country_id)
    const recent = original?.recent_sales_per_day
    const time = scenario.time_unit ?? 'day'
    const cover = formatDuration(Number(market.coverage_days), time)
    return <li key={market.country_id}>
      <strong>{market.country}</strong><strong>{recovered && original ? `${formatDuration(original.stock / original.daily_demand, time)} to ` : ''}{cover} of cover</strong>
      <small>{number(market.stock)} units {terms.buffer === 'capacity' ? 'available' : 'on hand'}
        {!recovered && recent !== undefined && ` · ${number(recent)} ${terms.activity === 'sales' ? 'sold' : 'used'}/${time} recently`}</small>
    </li>
  })}</ul>
}

function QuoteFacts({ quote, scenario }: { quote: SupplierOption; scenario: SimulationScenario }) {
  return <OutcomeFacts facts={[
    [quote.response ? 'Plan owner' : 'Supplier', quote.supplier],
    [quote.response ? 'Capacity addressed' : 'Quantity', `${number(quote.quantity)} ${scenario.unit_label ?? 'units'}`],
    [quote.response ? 'Modeled plan cost' : 'Quote price', money(quote.total_cents)],
    [quote.response ? 'Time to effect' : 'Delivery estimate', formatDuration(quote.lead_days, scenario.time_unit)],
  ]} />
}

function describeOutcome(incident: IncidentDetail, scenario: SimulationScenario, level: SimulationAutonomyLevel, terms: SimulationTerms, actions: OutcomeActions): Outcome {
  const { analysis, order, proposal } = incident
  const capacity = terms.buffer === 'capacity'
  const mitigation = terms.action === 'mitigation'
  const sales = terms.impact === 'sales'
  const subject = capacity ? 'Capacity' : 'Stock'
  const time = scenario.time_unit ?? 'day'
  const recommended = analysis.options.find((quote) => quote.quote_id === analysis.recommended_quote_id)
  const chosen = analysis.options.find((quote) => quote.quote_id === proposal?.quote_id)

  if (incident.status === 'OBSERVED') {
    const shortest = Math.min(...analysis.markets.map((market) => Number(market.coverage_days)))
    const volume = scenario.unit_label ? analysis.at_risk_units : undefined
    return {
      tone: 'observed', icon: Eye, title: analysis.at_risk_cents > 0 ? `${subject} risk uncovered` : `${subject} and recent ${terms.activity} checked`,
      summary: shortest < incident.disruption_days
        ? `${subject} could run out after ${formatDuration(shortest, time)}, before the ${incident.disruption_days}-${time} ${scenario.window_label.toLowerCase()} ends.`
        : `The agents checked ${terms.buffer} and recent ${terms.activity} for the affected ${terms.locations}.`,
      metric: volume !== undefined ? { value: number(volume), caption: `Estimated ${scenario.unit_label} at risk of delay` }
        : { value: money(analysis.at_risk_cents), caption: sales ? 'Estimated sales at risk at current stock levels' : 'Estimated delay cost without additional supply' },
      evidence: <>{volume !== undefined && <OutcomeFacts facts={[['Estimated delay cost', money(analysis.at_risk_cents)]]} />}
        <MarketReadings markets={analysis.markets} scenario={scenario} terms={terms} /></>,
      boundary: `Observation complete. No recommendation, approval or ${mitigation ? 'change' : 'purchase'} was made.`,
    }
  }
  if (incident.status === 'RECOMMENDED' && recommended) {
    const difference = costAdvantage(analysis.options, recommended)
    return {
      tone: 'advisory', icon: Lightbulb, title: recommended.response ?? `Recommend ${recommended.supplier}`,
      summary: mitigation ? 'Recommended runbook: lowest estimated combined response and delay cost among eligible plans.'
        : `This supplier has the lowest estimated cost after accounting for both purchase price and ${sales ? 'forecast sales lost while waiting' : 'estimated delay costs'}.`,
      metric: difference !== undefined && difference > 0
        ? { value: `${money(difference)} lower`, caption: `Estimated total cost vs. the next-best eligible ${mitigation ? 'plan' : 'quote'}` }
        : { value: money(recommended.business_cost_cents), caption: 'Estimated total business cost' },
      evidence: <QuoteFacts quote={recommended} scenario={scenario} />,
      boundary: mitigation ? 'Advisory only. No response was executed or approval requested.' : 'Advisory only. No purchase or approval was created.',
    }
  }
  if (order?.status === 'RECEIVED' && proposal) return {
    tone: 'complete', icon: PackageCheck, title: mitigation ? 'Recovery verified' : capacity ? 'Capacity restored' : 'Inventory recovered',
    summary: mitigation ? 'The simulated recovery check confirmed the capacity restored by the plan. No live system changed.'
      : capacity ? 'Activation is recorded and capacity has been restored at the affected sites.'
      : `Delivery is recorded and stock cover has been restored in the affected ${terms.locations}.`,
    metric: { value: number(proposal.quantity), caption: mitigation ? `${scenario.unit_label ?? 'Units'} restored`
      : capacity ? 'Units activated and available to use' : 'Units received and added to inventory' },
    evidence: <>
      <MarketReadings markets={analysis.markets} scenario={scenario} terms={terms} recovered />
      {chosen?.response && <OutcomeFacts facts={[['Verified plan', chosen.response]]} />}
      <OutcomeFacts facts={[[mitigation ? 'Action reference' : 'Purchase order', order.id]]} />
    </>,
    boundary: mitigation ? 'The response and its verification were separate steps. No release authorization was granted.'
      : `${level === 'L3' ? 'A person approved the purchase.' : 'The agents bought within policy.'} ${capacity
      ? 'Activation, not order placement, restored capacity.' : 'Receipt, not order placement, restored stock.'}`,
  }
  if (order && proposal) {
    const facts: [string, string][] = [[mitigation ? 'Action reference' : 'Purchase order', order.id],
      [mitigation ? 'Capacity addressed' : 'Quantity ordered', `${number(proposal.quantity)} ${scenario.unit_label ?? 'units'}`]]
    if (chosen) facts.unshift([chosen.response ? 'Plan applied' : 'Supplier', chosen.response ?? chosen.supplier])
    return {
      tone: 'complete', icon: level === 'L4' ? Zap : CircleCheck,
      title: mitigation ? (level === 'L4' ? 'Mitigation applied automatically' : 'Mitigation applied after approval')
        : level === 'L4' ? 'Order placed automatically' : 'Order placed after approval',
      summary: mitigation ? 'The approved runbook passed the cost and budget checks. No live change was made.'
        : level === 'L4' ? 'The eligible purchase passed the spending and budget checks without a human decision.'
        : 'A human approved the proposal. The agents rechecked policy and placed the simulated order.',
      metric: { value: money(order.total_cents), caption: mitigation ? 'Modeled cost reserved for the response' : level === 'L4'
        ? `Order value within the ${money(autonomousPurchaseLimitCents)} cap` : 'Approved order value' },
      evidence: <OutcomeFacts facts={facts} />,
      boundary: mitigation ? 'Response recorded. Recovery remains unverified until the check is run.'
        : capacity ? 'Budget reserved. Available capacity is unchanged until activation.' : 'Budget reserved. Stock is unchanged until goods receipt.',
      action: actions.receipt,
    }
  }
  if (proposal?.status === 'AWAITING_APPROVAL') return {
    tone: 'waiting', icon: LockKeyhole, title: 'Waiting for human approval',
    summary: mitigation ? 'A person must authorize this response plan before it can be applied.' : 'The agents have a proposal ready. A person must decide before an order can be placed.',
    metric: { value: money(proposal.total_cents), caption: 'Proposed spend, not yet committed' },
    evidence: chosen && <OutcomeFacts facts={[
      [chosen.response ? 'Proposed plan' : 'Supplier', chosen.response ?? chosen.supplier],
      ['Quantity proposed', `${number(proposal.quantity)} ${scenario.unit_label ?? 'units'}`],
      [chosen.response ? 'Time to effect' : 'Delivery estimate', formatDuration(chosen.lead_days, time)],
    ]} />,
    boundary: mitigation ? 'Policy pause. No mitigation has been applied.' : 'Policy pause. No purchase order has been created.',
    action: actions.approval,
  }
  if (incident.status === 'LIMIT_BLOCKED') return {
    tone: 'waiting', icon: ShieldAlert, title: mitigation ? 'Spending limit stopped the response' : 'Spending limit stopped the order',
    summary: `The recommended ${mitigation ? 'response' : 'purchase'} is above the ${money(autonomousPurchaseLimitCents)} autonomous limit.`,
    metric: recommended && { value: money(recommended.total_cents), caption: mitigation ? 'Estimated response cost' : 'Recommended purchase value' },
    boundary: mitigation ? 'No response was applied or approval requested. L4 did not override the limit.' : 'No purchase or approval request was created. L4 did not override the limit.',
    action: actions.overLimit,
  }
  if (incident.status === 'FAILED') return {
    tone: 'stopped', icon: ShieldAlert, title: 'Agents stopped safely',
    summary: 'A required check failed. The run stopped rather than making a decision without evidence.',
    boundary: mitigation ? 'No mitigation was applied.' : 'No purchase order was created.',
  }
  if (incident.status === 'REJECTED' || incident.status === 'CANCELLED') {
    const denial = incident.timeline.findLast((event) => event.kind === 'policy' && event.message.startsWith('DENIED:'))
    return {
      tone: 'stopped', icon: ShieldAlert, title: mitigation ? 'No mitigation was applied' : 'No order was placed',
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

export function SimulationOutcome({ incident, scenario, level, terms, actions }: {
  incident: IncidentDetail; scenario: SimulationScenario; level: SimulationAutonomyLevel; terms: SimulationTerms; actions: OutcomeActions
}) {
  const outcome = describeOutcome(incident, scenario, level, terms, actions)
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
