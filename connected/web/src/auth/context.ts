import { createContext, useContext } from 'react'
import type { RuntimeConfig } from '../contracts/runtime'

export interface AuthState {
  config: RuntimeConfig | undefined
  configPending: boolean
  configError: Error | null
  available: boolean
  busy: boolean
  signedIn: boolean
  error: string | null
  retryConfig(): void
  signIn(): Promise<void>
  signOut(): Promise<void>
  getToken(): Promise<string>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const state = useContext(AuthContext)
  if (!state) throw new Error('Connected authentication provider is missing.')
  return state
}
