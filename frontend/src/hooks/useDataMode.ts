import { createContext, useContext } from 'react'
import type { BriefingProgress } from '../features/briefing/context'
import type { createApi } from '../services/api'
import type { DataMode } from '../services/data-source'
import type { SimulationAutonomyLevel } from '../services/simulation-autonomy'
import type { SimulationIndustryId } from '../services/simulation-industries'
import type { SimulationIndustry } from '../services/simulation-scenarios'

export type ModeDestination = { kind: 'readiness' } | { kind: 'resume'; path: string }

interface ModeContext {
  mode: DataMode | null
  choose: (mode: DataMode | null, destination?: ModeDestination) => void
  industry: SimulationIndustry
  industryId: SimulationIndustryId
  selectIndustry: (industry: SimulationIndustryId) => void
  api: ReturnType<typeof createApi>
  connectionError: string | null
  clearConnectionError: () => void
  simulationLevel: SimulationAutonomyLevel
  setSimulationLevel: (level: SimulationAutonomyLevel) => void
  resetDemo: () => void
  demoResetFeedback: { success: boolean; message: string } | null
  briefing: BriefingProgress | null
  setBriefing: (progress: BriefingProgress) => void
}

export const DataModeContext = createContext<ModeContext | null>(null)

export function useDataMode(): ModeContext {
  const context = useContext(DataModeContext)
  if (!context) throw new Error('Data mode provider is missing.')
  return context
}
