// @vitest-environment node
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildMetadata, deriveMetadata, sourceFingerprint } from '../../scripts/provenance'

vi.mock('node:child_process', () => ({ execFileSync: () => { throw new Error('No git binary in the build container.') } }))

const root = `.test-output/manifest-${process.pid}`
beforeEach(() => {
  mkdirSync(`${root}/src`, { recursive: true })
  writeFileSync(`${root}/package.json`, JSON.stringify({ version: '2.1.0' }))
  writeFileSync(`${root}/src/main.ts`, 'checked-out source')
})
afterEach(() => rmSync(root, { force: true, recursive: true }))

function manifest(sourceRef = 'refs/heads/main', sourceCommit = 'a'.repeat(40)) {
  const metadata = deriveMetadata('2.1.0', { commit: sourceCommit, source_ref: null, dirty: false }, {
    GITHUB_ACTIONS: 'true', GITHUB_SHA: sourceCommit, GITHUB_REF: sourceRef, GITHUB_RUN_ID: '99', GITHUB_RUN_ATTEMPT: '2',
  }, sourceFingerprint(root))
  writeFileSync(`${root}/.build-input.json`, JSON.stringify(metadata))
  return metadata
}

describe('git-free container source handoff', () => {
  it('accepts only the unchanged source fingerprint and complete verified checkout tuple', () => {
    expect(buildMetadata(root, {})).toMatchObject({ verification: 'unverified', commit: null })
    const expected = manifest()
    expect(buildMetadata(root, {})).toEqual(expected)
  })

  it('preserves exact pull-request merge provenance through the git-free container handoff', () => {
    const expected = manifest('refs/pull/42/merge', 'c'.repeat(40))
    expect(buildMetadata(root, {
      GITHUB_ACTIONS: 'true', GITHUB_SHA: expected.commit!, GITHUB_REF: 'refs/pull/42/merge',
      GITHUB_RUN_ID: '99', GITHUB_RUN_ATTEMPT: '2',
    })).toEqual(expected)
  })

  it('rejects source changes or a different workflow revision rather than relabelling the artifact', () => {
    manifest()
    expect(() => buildMetadata(root, { GITHUB_SHA: 'b'.repeat(40) })).toThrow('differs')
    writeFileSync(`${root}/src/main.ts`, 'uncommitted source replacement')
    expect(() => buildMetadata(root, {})).toThrow('exact build inputs')
  })

  it('rejects an internally inconsistent workflow manifest and a CI build without git evidence', () => {
    expect(() => buildMetadata(root, { GITHUB_ACTIONS: 'true' })).toThrow('HEAD')
    const expected = manifest()
    writeFileSync(`${root}/.build-input.json`, JSON.stringify({ ...expected, build_id: 'gha-100-2' }))
    expect(() => buildMetadata(root, {})).toThrow('Invalid GitHub Actions')
  })
})
