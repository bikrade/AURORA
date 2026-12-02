import { describe, expect, it } from 'vitest'
import { parseCloudActivation } from '../cloud/receipt'

const original = {
  origin: 'https://ca-aurora-connected-web.isolated.swedencentral.azurecontainerapps.io',
  commit: 'a'.repeat(40),
  build_id: 'gha-8001-1',
  serving_revisions: { frontend: 'ca-aurora-connected-web--rb9002-1' },
  arm_deployed_at: '2026-12-02T12:00:00+00:00',
  verified: 'artifact-routing-anonymous-refusal',
}

describe('observed Connected activation receipt', () => {
  it('keeps the original build separate from the actual rollback revision', () => {
    expect(parseCloudActivation(original)).toEqual({
      origin: original.origin,
      commit: original.commit,
      buildId: 'gha-8001-1',
      servingRevision: 'ca-aurora-connected-web--rb9002-1',
      deployedAt: original.arm_deployed_at,
    })
  })

  it.each([
    { origin: 'https://ca-aurora-static.isolated.swedencentral.azurecontainerapps.io' },
    { origin: 'https://ca-aurora-connected-web.isolated.swedencentral.azurecontainerapps.io.invalid' },
    { origin: `${original.origin}/?copy=anything` },
    { build_id: 'local-dirty' },
    { serving_revisions: { frontend: 'ca-aurora-static--rb9002-1' } },
    { arm_deployed_at: '2026-12-02T12:00:00' },
    { verified: 'template-validated' },
  ])('refuses incomplete or unrelated activation evidence: %j', (change) => {
    expect(() => parseCloudActivation({ ...original, ...change })).toThrow()
  })
})
