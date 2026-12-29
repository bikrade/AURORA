export const runtimeConfig = {
  tenantId: '11111111-1111-4111-8111-111111111111',
  clientId: '22222222-2222-4222-8222-222222222222',
  scope: 'api://33333333-3333-4333-8333-333333333333/access_as_user',
  revision: 'ca-aurora-connected-web--rollback',
  environment: 'connected',
} as const

export const incidentId = '44444444-4444-4444-8444-444444444444'
export const eventId = '55555555-5555-4555-8555-555555555555'
export const digest = 'd'.repeat(64)
export const proposal = {
  id: '66666666-6666-4666-8666-666666666666', incident_id: incidentId, quote_id: 17,
  supplier_id: 7, product_id: 22, quantity: 1200, total_cents: 4200000, digest, status: 'PENDING',
}
export const approval = {
  id: '77777777-7777-4777-8777-777777777777', proposal_id: proposal.id, digest, required_role: 'executive_approver',
  status: 'PENDING', expires_at: '2026-12-03T12:00:00Z', proposal, supplier: 'Malaysia Alternate Supply',
  incident_title: 'Vietnam supplier disruption',
}
export const order = { id: 'PO-connected-42', status: 'ORDERED', total_cents: 4200000, supplier_id: 7 }
export const incident = {
  id: incidentId, event_id: eventId, title: 'Vietnam supplier disruption', industry_id: 'retail', scenario_id: 'supplier-disruption',
  status: 'AWAITING_APPROVAL', summary: 'Server-recorded test fixture; human approval is required.',
  autonomy_level: 'L3', created_at: '2026-12-02T09:00:00Z',
}
export const incidentDetail = {
  ...incident,
  scenario: {
    industry: 'Retail', name: 'Supplier Disruption', boundary: 'Synthetic records only.', time_unit: 'day',
    unit_label: 'units', buffer: 'stock', action: 'purchase', impact: 'sales',
  },
  analysis: {
    product: { id: 22, name: 'Retail essential', sku: 'AUR-022' },
    markets: [{ country: 'Singapore', stock: 300, daily_demand: 100, coverage_days: '3.0' }],
    options: [{
      quote_id: 17, supplier_id: 7, supplier: 'Malaysia Alternate Supply', country: 'Malaysia',
      total_cents: 4200000, lead_days: 2, quantity: 1200, reliability_bps: 9900,
      lost_revenue_cents: 0, business_cost_cents: 4200000, eligible: true, response: null,
    }],
    recommended_quote_id: 17, at_risk_cents: 8000000, methodology: 'Fixed backend test evidence, not customer ROI.',
  },
  proposal, order: null, workflow: { state: 'AWAITING_APPROVAL', version: 3, error: '' },
  timeline: [{
    id: 'timeline-1', actor: 'system', kind: 'POLICY', message: 'Server policy requires an executive approval.',
    created_at: '2026-12-02T09:00:01Z',
  }],
}
export const runtimeEvidence = {
  profile: 'connected-core', status: 'acceptance-required', checked_at: '2026-12-02T09:00:00Z',
  data_source: 'synthetic', database: 'azure-sql-unverified', foundry_configured: false,
  recorded_role_executions: 0, quarantined_outbox_events: 0,
  available_scenarios: [
    { industry_id: 'retail', scenario_id: 'supplier-disruption' },
    { industry_id: 'banking', scenario_id: 'supplier-disruption' },
  ],
  detail: 'Cloud acceptance has not been verified. This is a browser-test API fixture.',
}
const scenario = (id: string, name: string, time_unit = 'day', unit_label = 'units') => ({
  id, name, title: `${name} title`, description: `${name} description.`, source: 'Simulated test signal', time_unit, unit_label,
})
const specialists = ['chief-operating', 'supply-chain', 'procurement', 'finance'].map((id) => ({ id, name: `${id} specialist`, responsibility: 'Test responsibility.' }))
export const catalog = {
  industries: [
    {
      id: 'retail', name: 'Retail', description: 'Commerce and supply chain', scope: 'Test scope', boundary: 'Synthetic records only.',
      buffer: 'stock', action: 'purchase', specialists, scenarios: [scenario('supplier-disruption', 'Supplier Disruption')],
    },
    {
      id: 'banking', name: 'Banking', description: 'Payment continuity', scope: 'Test scope', boundary: 'No payment is released.',
      buffer: 'capacity', action: 'purchase', specialists, scenarios: [scenario('supplier-disruption', 'Payment Cutoff at Risk', 'hour', 'payment instructions')],
    },
  ],
}
export const summary = {
  industries: ['retail', 'banking'].map((industry_id) => ({
    industry_id, open_runs: 1, pending_approvals: 1, resolved_runs: 0, estimated_protected_cents: 0,
    budget_allocated_cents: 20000000, budget_reserved_cents: 4200000,
  })),
}
export const evidence = {
  industry_id: 'retail', scenario_id: 'supplier-disruption', workflow_instance: `aurora-${incidentId}`,
  events: [{
    id: '88888888-8888-4888-8888-888888888888', type: 'IncidentCreated', topic: 'business-events',
    committed_at: '2026-12-02T09:00:00+00:00', published_at: '2026-12-02T09:00:01+00:00', consumed_at: '2026-12-02T09:00:02+00:00',
  }],
  agents: [{
    role: 'finance', name: 'Finance specialist', status: 'COMPLETED', model: 'recorded-model', attempts: 1, tool_reads: 2,
    response_id: 'resp-test-1', duration_ms: 840, hosted_version: null,
    findings: ['Budget covers the recommended quote.'], recommendations: ['Approve quote 17.'],
  }],
}
export const oldRelease = {
  id: '9001-1', environment: 'connected', version: '2.1.0', source_ref: 'refs/heads/main',
  commit: 'a'.repeat(40), build_id: 'gha-9001-1', frontend_revision: runtimeConfig.revision,
  images: {
    frontend: `registry.azurecr.io/connected-web@sha256:${'1'.repeat(64)}`,
    api: `registry.azurecr.io/connected-api@sha256:${'2'.repeat(64)}`,
    worker: `registry.azurecr.io/connected-worker@sha256:${'3'.repeat(64)}`,
  },
  deployed_at: '2026-12-01T10:00:00Z', verified_at: '2026-12-01T10:05:00Z', run_id: '9001',
  summary: 'Original deployment of the older immutable artifact.',
}
export const newRelease = {
  ...oldRelease, id: '9002-1', version: '2.2.0', build_id: 'gha-9002-1', commit: 'b'.repeat(40),
  frontend_revision: 'ca-aurora-connected-web--newer', run_id: '9002',
  deployed_at: '2026-12-02T10:00:00Z', verified_at: '2026-12-02T10:05:00Z', summary: 'Newer history entry; not the serving artifact.',
}
export const rollbackRelease = {
  ...oldRelease, id: '9010-2', run_id: '9010',
  deployed_at: '2026-12-03T08:30:00Z', verified_at: '2026-12-03T08:35:00Z',
  summary: 'A new verified deployment run reactivated the original artifact and revision.',
}
export const releaseHistory = { schema_version: 1, environment: 'connected', current: newRelease, releases: [newRelease, oldRelease, rollbackRelease] }
