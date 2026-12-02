import { readFileSync } from 'node:fs'
import { commit, match, object, revision, timestamp } from '../../src/contracts/validate'

export function parseCloudActivation(value: unknown) {
  const record = object(value)
  const origin = record.origin
  if (
    typeof origin !== 'string'
    || origin.length > 200
    || origin.trim() !== origin
    || !/^https:\/\/ca-aurora-connected-web\.[a-z0-9-]+\.swedencentral\.azurecontainerapps\.io$/.test(origin)
  ) {
    throw new Error('Cloud acceptance only accepts the isolated Sweden Central Connected HTTPS origin.')
  }
  const servingRevision = revision(object(record.serving_revisions).frontend)
  if (
    record.verified !== 'artifact-routing-anonymous-refusal'
    || !servingRevision.startsWith('ca-aurora-connected-web--')
  ) {
    throw new Error('A serving Connected activation must have verified routing and revision evidence.')
  }
  return {
    origin,
    commit: commit(record.commit),
    buildId: match(record.build_id, /^gha-[1-9]\d*-[1-9]\d*$/, 100),
    servingRevision,
    deployedAt: timestamp(record.arm_deployed_at, true),
  }
}

export function readCloudActivation() {
  const file = process.env.AURORA_CLOUD_ACTIVATION_FILE
  if (!file) throw new Error('Set AURORA_CLOUD_ACTIVATION_FILE to an observed Connected activation receipt.')
  return parseCloudActivation(JSON.parse(readFileSync(file, 'utf8')))
}
