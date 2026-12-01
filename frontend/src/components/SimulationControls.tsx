import { useId } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useDataMode } from '../hooks/useDataMode'
import { autonomousPurchaseLimitCents, simulationAutonomyIds, simulationAutonomyLabel, simulationAutonomyLevels, type SimulationAutonomyLevel } from '../services/simulation-autonomy'
import { money } from '../lib/format'
import { Button, Confirm } from './ui'

export function AutonomySelector({ disabled = false }: { disabled?: boolean }) {
  const { industry, simulationLevel, setSimulationLevel } = useDataMode()
  const id = useId()
  const mitigation = industry.terms.action === 'mitigation'
  const boundaries: Record<SimulationAutonomyLevel, string> | undefined = mitigation ? {
    L1: 'Observe service health and cost. Do not select or apply a response.',
    L2: 'Recommend a runbook. Do not request approval or apply it.',
    L3: 'Pause for human authorization before applying a simulated runbook.',
    L4: `Apply only eligible runbooks up to ${money(autonomousPurchaseLimitCents)} and within budget.`,
  } : undefined
  const examples: Record<SimulationAutonomyLevel, string> | undefined = industry.terms.activity === 'sales' ? undefined : {
    L1: `Monitor ${industry.scenarios['supplier-disruption'].product.name.toLowerCase()} and recent usage.`,
    L2: `Compare ${mitigation ? 'approved plans' : 'suppliers'} in ${industry.scenarios['demand-surge'].name}.`,
    L3: `Review the proposed ${mitigation ? 'recovery plan' : 'order'} in ${industry.scenarios['supplier-disruption'].name}.`,
    L4: `Act within policy in ${industry.scenarios['stock-discrepancy'].name}.`,
  }
  return <section className="autonomy-selector" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>Choose an autonomy level</h2>
    <p>Pick what the agents are allowed to do, then run a scenario. The choice applies to the next run.</p>
    <fieldset className="autonomy-grid" disabled={disabled}>
      <legend className="sr-only">Agent autonomy level</legend>
      {simulationAutonomyIds.map((level) => <label key={level} className="autonomy-option">
        <span className="autonomy-option-heading">
          <input type="radio" name={`${id}-level`} checked={simulationLevel === level} value={level}
            aria-labelledby={`${id}-${level}`} aria-describedby={`${id}-${level}-detail`}
            onChange={() => setSimulationLevel(level)} />
          <strong id={`${id}-${level}`}>{simulationAutonomyLabel(level)}</strong>
        </span>
        <span id={`${id}-${level}-detail`} className="autonomy-option-detail">{boundaries?.[level] ?? simulationAutonomyLevels[level].boundary}
          <span><strong>Example:</strong> {examples?.[level] ?? simulationAutonomyLevels[level].example}</span>
        </span>
      </label>)}
    </fieldset>
  </section>
}

export function ResetDemoButton() {
  const { industry, resetDemo } = useDataMode()
  const busy = useIsMutating() > 0
  return <Confirm destructive confirmLabel="Confirm Reset" title="Reset Demo to Starting Data?"
    description={`Clear saved runs, approvals, actions, evidence and failure settings for AURORA ${industry.name} only. Original sample ${industry.terms.buffer} and budget will be restored. Other industries and connected data will not change.`}
    trigger={<Button variant="secondary" disabled={busy}><RotateCcw size={14} aria-hidden="true" />Reset Demo</Button>}
    pending={busy} onConfirm={resetDemo} />
}

export function DemoResetFeedback() {
  const { demoResetFeedback } = useDataMode()
  if (!demoResetFeedback) return null
  return <p className={demoResetFeedback.success ? 'demo-reset-success success-text' : 'mutation-error'}
    role={demoResetFeedback.success ? 'status' : 'alert'}>{demoResetFeedback.message}</p>
}
