import type { BuildMetadata } from '../../src/contracts/build.ts'

export const testMetadata: BuildMetadata = {
  schema_version: 1, environment: 'connected', version: '2.1.0',
  commit: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', source_ref: 'refs/heads/main',
  build_id: 'gha-9001-1', run_id: '9001', run_attempt: '1',
  summary: 'TEST ONLY: artifact and authentication fixtures, not a deployment.',
  verification: 'test-only', source_dirty: true, source_tree_sha256: '0'.repeat(64),
}
