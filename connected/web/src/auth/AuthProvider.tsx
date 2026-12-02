import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { readRuntimeConfig } from '../contracts/runtime'
import { AuthContext } from './context'
import type { AuthDriver } from './types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const cache = useQueryClient()
  const runtime = useQuery({ queryKey: ['runtime-config'], queryFn: ({ signal }) => readRuntimeConfig(signal), staleTime: Infinity, retry: false })
  const driver = useRef<AuthDriver | null>(null)
  const [available, setAvailable] = useState(false)
  const [signedIn, setSignedIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!runtime.data) return
    let active = true
    const config = runtime.data
    void Promise.resolve().then(async () => {
      const { createAuthDriver } = await import('#auth-driver')
      const next = createAuthDriver(config)
      const authenticated = await next.initialize()
      if (!active) return
      driver.current = next
      setAvailable(true)
      setSignedIn(authenticated)
      setError(null)
    }).catch(() => {
      if (!active) return
      driver.current = null
      setAvailable(false)
      setError('Microsoft authentication could not initialize. Check this deployment’s identity configuration and reload.')
    })
    return () => { active = false; driver.current = null }
  }, [runtime.data])

  const signIn = useCallback(async () => {
    if (!driver.current || busy) return
    setBusy(true)
    setError(null)
    try { await driver.current.signIn(); setSignedIn(true) }
    catch { setSignedIn(false); setError('Microsoft sign-in did not complete. Retry sign-in; no local identity was substituted.') }
    finally { setBusy(false) }
  }, [busy])

  const signOut = useCallback(async () => {
    setSignedIn(false)
    await cache.cancelQueries({ queryKey: ['connected'] })
    cache.removeQueries({ queryKey: ['connected'] })
    try { await driver.current?.signOut() }
    catch { setError('Microsoft sign-out could not complete. This app has cleared its Connected records; close this tab to discard its in-memory identity.') }
  }, [cache])

  const getToken = useCallback(async () => {
    if (!driver.current) throw new Error('Authentication unavailable.')
    return driver.current.getToken()
  }, [])

  return <AuthContext.Provider value={{
    config: runtime.data, configPending: runtime.isPending, configError: runtime.error,
    available, signedIn, busy, error, getToken, signIn, signOut,
    retryConfig: () => { void runtime.refetch() },
  }}>{children}</AuthContext.Provider>
}
