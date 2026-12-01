import { createContext, useContext } from 'react'
import type { DataMode } from '../services/data-source'

interface ModeContext {
  mode: DataMode | null
  choose: (mode: DataMode | null) => void
  connectionError: string | null
  clearConnectionError: () => void
}

export const DataModeContext = createContext<ModeContext | null>(null)

export function useDataMode(): ModeContext {
  const context = useContext(DataModeContext)
  if (!context) throw new Error('Data mode provider is missing.')
  return context
}
