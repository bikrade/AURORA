import { match, object, revision, uuid } from './validate'

export interface RuntimeConfig {
  tenantId: string
  clientId: string
  scope: string
  revision: string
  environment: 'connected'
}

export function parseRuntimeConfig(value: unknown): RuntimeConfig {
  const data = object(value)
  if (data.environment !== 'connected') throw new Error('This is not a Connected runtime.')
  const tenantId = uuid(data.tenantId).toLowerCase()
  const clientId = uuid(data.clientId).toLowerCase()
  if (/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(tenantId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(clientId)) {
    throw new Error('An actual tenant and SPA client are required.')
  }
  return {
    tenantId, clientId, environment: 'connected', revision: revision(data.revision),
    scope: match(data.scope, /^api:\/\/[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}\/[A-Za-z][A-Za-z0-9._-]{0,79}$/, 128),
  }
}

export async function readRuntimeConfig(signal?: AbortSignal): Promise<RuntimeConfig> {
  try {
    const response = await fetch('/runtime.json', {
      cache: 'no-store', credentials: 'omit', redirect: 'error',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000),
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Missing configuration.')
    return parseRuntimeConfig(await response.json())
  } catch {
    throw new Error('Sign-in unavailable. This host has no valid Connected tenant, SPA scope and serving revision configuration.')
  }
}
