// @vitest-environment node
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import { deriveMetadata, sourceFingerprint } from '../../scripts/provenance'

const root = `.test-output/provenance-${process.pid}`
const git = { commit: 'a'.repeat(40), source_ref: 'refs/heads/main', dirty: false }
const env = { GITHUB_ACTIONS: 'true', GITHUB_SHA: git.commit, GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '12345', GITHUB_RUN_ATTEMPT: '2' }
afterEach(() => rmSync(root, { force: true, recursive: true }))

describe('checkout provenance', () => {
  it('binds exact package version, Git HEAD, source ref and immutable workflow attempt', () => {
    expect(deriveMetadata('2.1.0', git, env, 'f'.repeat(64))).toMatchObject({
      version: '2.1.0', commit: git.commit, source_ref: 'refs/heads/main', build_id: 'gha-12345-2',
      run_id: '12345', run_attempt: '2', verification: 'github-actions', source_dirty: false,
    })
  })

  it('accepts a detached pull-request merge checkout with its exact merge SHA, not the PR head SHA', () => {
    const mergeCommit = 'c'.repeat(40)
    const merge = { commit: mergeCommit, source_ref: null, dirty: false }
    const pullRequest = { ...env, GITHUB_SHA: mergeCommit, GITHUB_REF: 'refs/pull/42/merge' }
    expect(deriveMetadata('2.1.0', merge, pullRequest, 'f'.repeat(64))).toMatchObject({
      commit: mergeCommit, source_ref: 'refs/pull/42/merge', build_id: 'gha-12345-2',
      verification: 'github-actions', source_dirty: false,
    })
    expect(() => deriveMetadata('2.1.0', merge, { ...pullRequest, GITHUB_SHA: git.commit }, 'f'.repeat(64))).toThrow('HEAD')
  })

  it.each([
    { ...env, GITHUB_SHA: 'b'.repeat(40) },
    { ...env, GITHUB_REF: 'main' },
    { ...env, GITHUB_RUN_ATTEMPT: '' },
    { ...env, GITHUB_RUN_ID: '12345;bad' },
  ])('refuses inconsistent workflow evidence %#', (invalid) => {
    expect(() => deriveMetadata('2.1.0', git, invalid, 'f'.repeat(64))).toThrow()
  })

  it('refuses a dirty or missing checkout in GitHub Actions', () => {
    expect(() => deriveMetadata('2.1.0', { ...git, dirty: true }, env, 'f'.repeat(64))).toThrow()
    expect(() => deriveMetadata('2.1.0', null, env, 'f'.repeat(64))).toThrow()
  })

  it('does not advertise local or unknown source as a GitHub deployment', () => {
    expect(deriveMetadata('2.1.0', { ...git, dirty: true }, {}, 'f'.repeat(64))).toMatchObject({ verification: 'local-dirty', build_id: 'local-aaaaaaaaaaaa', run_id: null })
    expect(deriveMetadata('2.1.0', null, {}, 'f'.repeat(64))).toMatchObject({ verification: 'unverified', commit: null, source_ref: null })
  })

  it('detects changed source while excluding generated artifacts from the container source manifest', () => {
    mkdirSync(`${root}/src`, { recursive: true })
    writeFileSync(`${root}/src/main.ts`, 'source one')
    const original = sourceFingerprint(root)
    mkdirSync(`${root}/dist`, { recursive: true })
    writeFileSync(`${root}/dist/build.json`, 'generated')
    writeFileSync(`${root}/.build-input.json`, 'manifest')
    expect(sourceFingerprint(root)).toBe(original)
    writeFileSync(`${root}/src/main.ts`, 'source two')
    expect(sourceFingerprint(root)).not.toBe(original)
  })
})
