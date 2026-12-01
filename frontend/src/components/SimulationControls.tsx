import { useId } from 'react'
import { useIsMutating } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useDataMode } from '../hooks/useDataMode'
import { simulationAutonomyIds, simulationAutonomyLabel, simulationAutonomyLevels } from '../services/simulation-autonomy'
import { Button, Confirm } from './ui'

export function AutonomySelector({ disabled = false }: { disabled?: boolean }) {
  const { simulationLevel, setSimulationLevel } = useDataMode()
  const id = useId()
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
        <span id={`${id}-${level}-detail`} className="autonomy-option-detail">{simulationAutonomyLevels[level].boundary}
          <span><strong>Example:</strong> {simulationAutonomyLevels[level].example}</span>
        </span>
      </label>)}
    </fieldset>
  </section>
}

export function ResetDemoButton() {
  const { resetDemo } = useDataMode()
  const busy = useIsMutating() > 0
  return <Confirm destructive confirmLabel="Confirm Reset" title="Reset Demo to Starting Data?"
    description="Clear all saved simulation runs, approvals, purchases, evidence and failure settings in this browser. Original sample inventory and budgets will be restored. Connected data will not change."
    trigger={<Button variant="secondary" disabled={busy}><RotateCcw size={14} aria-hidden="true" />Reset Demo</Button>}
    pending={busy} onConfirm={resetDemo} />
}

export function DemoResetFeedback() {
  const { demoResetFeedback } = useDataMode()
  if (!demoResetFeedback) return null
  return <p className={demoResetFeedback.success ? 'demo-reset-success success-text' : 'mutation-error'}
    role={demoResetFeedback.success ? 'status' : 'alert'}>{demoResetFeedback.message}</p>
}
