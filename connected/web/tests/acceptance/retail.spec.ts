import { expect, test, type Page, type Response } from '@playwright/test'
import {
  parseApproval, parseApprovalDecision, parseExecution, parseIdentity, parseIncident,
  parseIncidentDetail, parseOrder, parseRuntimeEvidence,
  type Approval, type IncidentDetail,
} from '../../src/contracts/api'
import { parseRuntimeConfig } from '../../src/contracts/runtime'
import { list, object, uuid } from '../../src/contracts/validate'
import { readCloudActivation } from '../cloud/receipt'

const activation = readCloudActivation()
const humanTimeout = 360_000
const workflowTimeout = 720_000
const roles = ['chief-operating', 'finance', 'procurement', 'supply-chain']

function isResponse(response: Response, path: string, method: 'GET' | 'POST') {
  const url = new URL(response.url())
  return url.origin === activation.origin && url.pathname === path && response.request().method() === method
}

async function observe<T>(
  page: Page, path: string, method: 'GET' | 'POST', parse: (data: unknown) => T,
  action: () => Promise<void>, timeout = 30_000,
) {
  const [response] = await Promise.all([
    page.waitForResponse((response) => isResponse(response, path, method), { timeout }),
    action(),
  ])
  expect(response.ok(), `${method} ${path} returned HTTP ${response.status()}`).toBe(true)
  return { data: parse(await response.json()), request: response.request() }
}

async function prompt(page: Page, message: string) {
  await page.bringToFront()
  process.stdout.write(`\nConnected acceptance: ${message}\n`)
}

async function signIn(page: Page, role: 'Operator' | 'Executive Approver') {
  await page.goto(activation.origin)
  await expect(page.getByRole('button', { name: 'Sign in with Microsoft', exact: true })).toBeEnabled()
  const response = await observe(page, '/api/me', 'GET', parseIdentity, () =>
    prompt(page, `Sign in using the approved internal ${role} account in this window.`), humanTimeout)
  expect(response.data.authentication).toBe('Microsoft Entra ID')
  expect(response.data.roles).toEqual([role])
  uuid(response.data.id)
  return response.data.id
}

async function getByRefresh<T>(page: Page, path: string, parse: (data: unknown) => T) {
  const refresh = page.getByRole('button', { name: 'Refresh reads', exact: true })
  return (await observe(page, path, 'GET', parse, () => refresh.click())).data
}

async function awaitIncident(page: Page, id: string, state: string): Promise<IncidentDetail> {
  let observed: IncidentDetail | undefined
  await expect.poll(async () => {
    observed = await getByRefresh(page, `/api/incidents/${id}`, parseIncidentDetail)
    if (['FAILED', 'CANCELLED'].includes(observed.status)) {
      throw new Error('The live Connected workflow reported a terminal failure. Do not retry its command.')
    }
    return observed.workflow?.state
  }, { timeout: workflowTimeout, intervals: [2_000, 5_000, 10_000] }).toBe(state)
  if (!observed || observed.id !== id) throw new Error('Expected the exact persisted Connected incident.')
  return observed
}

async function startByHuman(page: Page, outcome: string) {
  await page.getByRole('link', { name: 'Command centre', exact: true }).click()
  const path = '/api/connected/scenarios/retail/supplier-disruption'
  const result = await observe(page, path, 'POST', parseIncident, () => prompt(
    page, `For the ${outcome} case, keep Retail and Supplier Disruption, select L3 and submit one event as Operator.`,
  ), humanTimeout)
  const body = object(result.request.postDataJSON())
  expect(body.autonomy_level).toBe('L3')
  expect(result.data.event_id).toBe(uuid(body.event_id))
  const id = uuid(result.data.id)
  await expect(page).toHaveURL(`${activation.origin}/incidents/${id}`)
  const paused = await awaitIncident(page, id, 'AWAITING_APPROVAL')
  expect(paused.order).toBeNull()
  expect(paused.proposal?.status).toBe('AWAITING_APPROVAL')
  return paused
}

async function humanDecision(
  approver: Page, incident: IncidentDetail, decision: 'APPROVED' | 'REJECTED',
) {
  const proposal = incident.proposal
  if (!proposal) throw new Error('No persisted proposal to review.')
  await approver.getByRole('link', { name: 'Approval centre', exact: true }).click()
  let pending: Approval | undefined
  await expect.poll(async () => {
    const records = await getByRefresh(approver, '/api/approvals', (data) => list(data, parseApproval))
    pending = records.find((item) => item.proposal.incident_id === incident.id)
    return pending?.status
  }, { timeout: 60_000, intervals: [2_000, 5_000] }).toBe('PENDING')
  if (!pending) throw new Error('The chosen incident has no server approval record.')
  const id = uuid(pending.id)
  expect(pending.digest).toBe(proposal.digest)
  expect(pending.proposal.id).toBe(proposal.id)
  expect(pending.proposal.total_cents).toBe(proposal.total_cents)
  expect(pending.proposal.quantity).toBe(proposal.quantity)
  const result = await observe(
    approver, `/api/approvals/${id}/decision`, 'POST', parseApprovalDecision,
    () => prompt(approver, `Review incident ${incident.id}, approval ${id}; manually ${decision === 'APPROVED' ? 'approve' : 'reject'} its exact server proposal.`),
    humanTimeout,
  )
  expect(object(result.request.postDataJSON())).toEqual({ decision, digest: pending.digest })
  expect(result.data).toMatchObject({ id, proposal_id: proposal.id, status: decision, digest: pending.digest })
  return id
}

async function liveExecutions(page: Page, incidentId: string) {
  const records = await getByRefresh(page, '/api/agents/executions', (data) => list(data, parseExecution))
  const completed = records.filter((row) => row.incident_id === incidentId && row.status === 'COMPLETED')
  expect(completed.map((row) => row.agent_id).sort()).toEqual(roles)
  expect(completed.every((row) => row.model === 'aurora-connected-reasoning' && row.response_id !== null)).toBe(true)
  return completed.map((row) => ({ execution_id: row.id, role: row.agent_id, response_id: row.response_id }))
}

test('real Entra users exercise independent L3 approval, denial and receipt', async ({ browser, request }, info) => {
  const entry = await request.get('/build.json')
  expect(entry.ok()).toBe(true)
  expect(object(await entry.json())).toMatchObject({
    environment: 'connected', verification: 'github-actions',
    build_id: activation.buildId, commit: activation.commit,
  })
  const runtime = await request.get('/runtime.json')
  expect(runtime.ok()).toBe(true)
  expect(parseRuntimeConfig(await runtime.json()).revision).toBe(activation.servingRevision)
  expect((await request.get('/api/me')).status()).toBe(401)

  const operatorBrowser = await browser.newContext()
  const approverBrowser = await browser.newContext()
  try {
    const operator = await operatorBrowser.newPage()
    const approver = await approverBrowser.newPage()
    const operatorId = await signIn(operator, 'Operator')
    const approverId = await signIn(approver, 'Executive Approver')
    expect(operatorId === approverId, 'Distinct internal Entra principals are required.').toBe(false)
    const scope = await getByRefresh(operator, '/api/connected/runtime', parseRuntimeEvidence)
    expect(scope.data_source).toBe('synthetic')
    expect(scope.database).toBe('mssql')
    expect(scope.available_scenarios).toContainEqual({ industry_id: 'retail', scenario_id: 'supplier-disruption' })

    const approved = await startByHuman(operator, 'approval and receipt')
    const approvalId = await humanDecision(approver, approved, 'APPROVED')
    const monitoring = await awaitIncident(operator, approved.id, 'MONITORING')
    const order = monitoring.order
    if (!order) throw new Error('The live worker did not record a purchase order.')
    expect(order.status).toBe('ORDERED')
    expect(order.total_cents).toBe(approved.proposal?.total_cents)
    const received = await observe(
      operator, `/api/incidents/${approved.id}/goods-received`, 'POST', parseOrder,
      () => prompt(operator, `Confirm the separate goods receipt for the exact order ${order.id}.`),
      humanTimeout,
    )
    expect(received.data).toMatchObject({ id: order.id, status: 'RECEIVED' })
    const recovered = await awaitIncident(operator, approved.id, 'RESOLVED')
    expect(recovered.order).toMatchObject({ id: order.id, status: 'RECEIVED' })
    const approvedRoles = await liveExecutions(operator, approved.id)

    const rejected = await startByHuman(operator, 'human denial')
    const rejectionId = await humanDecision(approver, rejected, 'REJECTED')
    const denied = await awaitIncident(operator, rejected.id, 'REJECTED')
    expect(denied.order).toBeNull()
    const deniedRoles = await liveExecutions(operator, rejected.id)

    await info.attach('connected-retail-browser-observation', {
      contentType: 'application/json',
      body: JSON.stringify({
        schema_version: 1, scope: 'live-synthetic-retail-l3-browser-observation',
        commit: activation.commit, build_id: activation.buildId,
        frontend_revision: activation.servingRevision, arm_deployed_at: activation.deployedAt,
        observed_at: new Date().toISOString(),
        approved_incident: approved.id, approved_request: approvalId,
        order: order.id, approved_roles: approvedRoles,
        rejected_incident: rejected.id, rejected_request: rejectionId, rejected_roles: deniedRoles,
        not_verified: ['SQL reservation and consumer receipts', 'worker restart', 'concurrency', 'rollback'],
      }, null, 2),
    })
    process.stdout.write(`\nObserved approved incident ${approved.id} and denied incident ${rejected.id}.\n`)
  } finally {
    await approverBrowser.close()
    await operatorBrowser.close()
  }
})
