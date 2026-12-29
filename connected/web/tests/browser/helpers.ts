import { expect, type Page } from '@playwright/test'
import type { AutonomyLevel } from '../../src/contracts/api'
import { parseApproval, parseIncident } from '../../src/contracts/api'
import {
  approval, catalog, evidence, incident, incidentDetail, order, releaseHistory, runtimeConfig, runtimeEvidence, summary,
} from '../fixtures/records'

export async function mockConnected(page: Page, empty = false) {
  const state = {
    current: parseIncident(structuredClone(incident)),
    incidents: empty ? [] : [parseIncident(structuredClone(incident))],
    approval: parseApproval(structuredClone(approval)),
    order: null as null | typeof order,
    posts: [] as { path: string; body: Record<string, unknown> }[],
    loseStartResponse: false,
    failIdentity: false,
    failIncidents: false,
    incidentReads: 0,
    decisionGate: null as Promise<void> | null,
  }
  await page.route('**/runtime.json', (route) => route.fulfill({ json: runtimeConfig }))
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (path === '/api/connected/releases') {
      expect(request.headers().authorization).toBeUndefined()
      return route.fulfill({ json: releaseHistory })
    }
    expect(request.headers().authorization).toBe('Bearer test-only-access-token')
    if (request.method() === 'GET') {
      if (path === '/api/me') return route.fulfill(state.failIdentity ? { status: 403, json: { detail: 'Refused' } } : { json: { id: 'test-only-human', role: 'executive_approver', roles: ['executive_approver'], authentication: 'test-only-module-mock' } })
      if (path === '/api/connected/runtime') return route.fulfill({ json: runtimeEvidence })
      if (path === '/api/incidents') {
        state.incidentReads++
        return route.fulfill(state.failIncidents ? { status: 503, json: { detail: 'Unavailable test fixture' } } : { json: state.incidents })
      }
      if (path === `/api/incidents/${state.current.id}`) return route.fulfill({ json: {
        ...incidentDetail, ...state.current, order: state.order,
        proposal: state.current.autonomy_level === 'L1' || state.current.autonomy_level === 'L2' ? null : incidentDetail.proposal,
        workflow: { state: state.current.status, version: 3, error: '' },
      } })
      if (path === '/api/approvals') return route.fulfill({ json: [state.approval] })
      if (path === '/api/agents/executions') return route.fulfill({ json: [] })
      if (path === '/api/connected/catalog') return route.fulfill({ json: catalog })
      if (path === '/api/connected/summary') return route.fulfill({ json: summary })
      if (path === `/api/connected/incidents/${state.current.id}/evidence`) return route.fulfill({ json: evidence })
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON() as Record<string, unknown>
      state.posts.push({ path, body })
      if (path.startsWith('/api/connected/scenarios/')) {
        const level = body.autonomy_level as AutonomyLevel
        state.current = {
          ...state.current, event_id: String(body.event_id), autonomy_level: level,
          status: level === 'L1' ? 'OBSERVED' : level === 'L2' ? 'RECOMMENDED' : level === 'L4' ? 'LIMIT_BLOCKED' : 'AWAITING_APPROVAL',
        }
        state.incidents = [state.current]
        if (state.loseStartResponse) return route.abort('failed')
        return route.fulfill({ json: state.current })
      }
      if (path === `/api/approvals/${state.approval.id}/decision`) {
        if (state.decisionGate) await state.decisionGate
        expect(body.digest).toBe(state.approval.digest)
        state.approval = { ...state.approval, status: String(body.decision) }
        if (body.decision === 'APPROVED') {
          state.order = structuredClone(order)
          state.current.status = 'MONITORING'
        } else state.current.status = 'REJECTED'
        return route.fulfill({ json: {
          id: state.approval.id, proposal_id: state.approval.proposal.id, digest: state.approval.digest,
          required_role: state.approval.required_role, status: state.approval.status, expires_at: state.approval.expires_at,
          decided_by: 'test-only-human',
        } })
      }
      if (path === `/api/incidents/${state.current.id}/goods-received`) {
        state.order = { ...order, status: 'RECEIVED' }
        state.current.status = 'RESOLVED'
        return route.fulfill({ json: state.order })
      }
    }
    throw new Error(`Unexpected test request: ${request.method()} ${path}`)
  })
  return state
}

export async function signIn(page: Page) {
  await page.goto('/')
  const button = page.getByRole('button', { name: 'Sign in with Microsoft', exact: true })
  await expect(button).toBeEnabled()
  await button.click()
  await expect(page.getByRole('heading', { name: 'Runtime evidence' })).toBeVisible()
}

export async function noHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}
