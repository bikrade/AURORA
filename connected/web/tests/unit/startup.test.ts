// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { runtimeConfig } from '../fixtures/records'

const root = `.test-output/runtime-${process.pid}`
const host = 'ca-aurora-connected-api.blackriver-9f70cae0.swedencentral.azurecontainerapps.io'
const internalHost = 'ca-aurora-connected-api.internal.blackriver-9f70cae0.swedencentral.azurecontainerapps.io'
const configured = {
  CONNECTED_TENANT_ID: runtimeConfig.tenantId, CONNECTED_CLIENT_ID: runtimeConfig.clientId,
  CONNECTED_SCOPE: runtimeConfig.scope, CONTAINER_APP_REVISION: runtimeConfig.revision,
  CONNECTED_API_HOST: host, CONNECTED_API_ALLOWED_HOSTS: host,
}

function startup(values: Record<string, string>) {
  mkdirSync(root, { recursive: true })
  const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('CONNECTED_') && name !== 'CONTAINER_APP_REVISION'))
  return spawnSync('sh', ['nginx/40-connected-runtime.sh'], {
    encoding: 'utf8',
    env: { ...clean, ...values, CONNECTED_WEB_ROOT: root, CONNECTED_NGINX_API_CONFIG: `${root}/api.conf` },
  })
}
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('non-secret container runtime generation', () => {
  it.each([host, internalHost])('writes public runtime configuration and pins HTTPS/SNI without mutation retries for %s', (upstream) => {
    expect(startup({ ...configured, CONNECTED_API_HOST: upstream, CONNECTED_API_ALLOWED_HOSTS: upstream }).status).toBe(0)
    expect(JSON.parse(readFileSync(`${root}/runtime.json`, 'utf8'))).toEqual(runtimeConfig)
    const proxy = readFileSync(`${root}/api.conf`, 'utf8')
    expect(proxy).toContain(`proxy_pass https://${upstream};`)
    expect(proxy).toContain(`proxy_set_header Host ${upstream};`)
    expect(proxy).toContain(`proxy_ssl_name ${upstream};`)
    expect(proxy).toContain('proxy_ssl_server_name on;')
    expect(proxy).toContain('proxy_ssl_verify on;')
    expect(proxy).toContain('proxy_next_upstream off;')
    expect(proxy).not.toContain('http://')
  })

  it('leaves sign-in unavailable and API refused in an unconfigured container', () => {
    expect(startup({}).status).toBe(0)
    expect(existsSync(`${root}/runtime.json`)).toBe(false)
    expect(readFileSync(`${root}/api.conf`, 'utf8')).toContain('return 503')
  })

  it.each([
    { CONNECTED_TENANT_ID: 'common' },
    { CONNECTED_CLIENT_ID: 'not-a-uuid' },
    { CONNECTED_SCOPE: `${runtimeConfig.scope}\n"; injected` },
    { CONTAINER_APP_REVISION: `${runtimeConfig.revision}\nextra` },
    { CONNECTED_API_HOST: '127.0.0.1' },
    { CONNECTED_API_HOST: `https://${host}` },
    { CONNECTED_API_HOST: `${host}/arbitrary` },
    { CONNECTED_API_HOST: `${host}.evil.invalid` },
    { CONNECTED_API_HOST: `${host}\nproxy_pass http://169.254.169.254;` },
    { CONNECTED_API_HOST: internalHost },
    { CONNECTED_API_ALLOWED_HOSTS: 'another-api.blackriver-9f70cae0.swedencentral.azurecontainerapps.io' },
  ])('fails closed before publishing runtime configuration for unsafe input %#', (invalid) => {
    const result = startup({ ...configured, ...invalid })
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('Connected startup refused')
    expect(existsSync(`${root}/runtime.json`)).toBe(false)
  })
})
