import { describe, expect, it } from 'vitest'
import { currentDeployment, githubCommit, githubRun, parseReleases } from '../../src/contracts/releases'
import { testMetadata } from '../fixtures/metadata'
import { newRelease, oldRelease, releaseHistory, rollbackRelease, runtimeConfig } from '../fixtures/records'

describe('artifact and runtime bound release history', () => {
  it('matches a rollback activation from a different deployment run to the original artifact and actual revision', () => {
    const history = parseReleases(releaseHistory)
    expect(currentDeployment(history, testMetadata, runtimeConfig.revision)).toMatchObject({
      id: rollbackRelease.id, run_id: rollbackRelease.run_id, build_id: testMetadata.build_id,
      deployed_at: rollbackRelease.deployed_at, verified_at: rollbackRelease.verified_at,
    })
    expect(rollbackRelease.run_id).not.toBe(testMetadata.run_id)
    expect(history.current?.id).toBe(newRelease.id)
  })

  it('prefers the latest verified activation even when the server hint matches an older activation', () => {
    const history = parseReleases({ ...releaseHistory, current: oldRelease })
    expect(currentDeployment(history, testMetadata, runtimeConfig.revision)?.id).toBe(rollbackRelease.id)
  })

  it.each([
    ['different revision', { ...testMetadata }, 'ca-aurora-connected-web--unknown'],
    ['missing runtime', { ...testMetadata }, undefined],
    ['different commit', { ...testMetadata, commit: 'c'.repeat(40) }, runtimeConfig.revision],
    ['different version', { ...testMetadata, version: '2.0.0' }, runtimeConfig.revision],
    ['different artifact build', { ...testMetadata, build_id: 'gha-8999-1' }, runtimeConfig.revision],
    ['different source ref', { ...testMetadata, source_ref: 'refs/heads/another' }, runtimeConfig.revision],
    ['local artifact', { ...testMetadata, build_id: 'local-aaaaaaaaaaaa', verification: 'local-dirty' as const }, runtimeConfig.revision],
  ])('does not claim current with %s', (_name, metadata, revision) => {
    expect(currentDeployment(parseReleases(releaseHistory), metadata, revision)).toBeNull()
  })

  it.each([
    { ...oldRelease, run_id: '9001/../../settings' },
    { ...oldRelease, commit: 'A'.repeat(40) },
    { ...oldRelease, build_id: 'gha-9002-malformed' },
    { ...rollbackRelease, run_id: '9011' },
    { ...oldRelease, source_ref: 'javascript:alert(1)' },
    { ...oldRelease, source_ref: 'refs/pull/42/merge' },
    { ...oldRelease, frontend_revision: 'host--revision\ninjected' },
    { ...oldRelease, deployed_at: 'yesterday' },
    { ...oldRelease, verified_at: '2026-11-01T10:00:00Z' },
    { ...oldRelease, images: { ...oldRelease.images, frontend: 'registry.azurecr.io/connected-web:latest' } },
    { ...oldRelease, images: { frontend: 'image' } },
  ])('rejects malformed or unsafe provenance %#', (release) => {
    expect(() => parseReleases({ schema_version: 1, environment: 'connected', current: release, releases: [] })).toThrow()
  })

  it('keeps hostile notes as ordinary text and constructs only pinned GitHub links', () => {
    const summary = '<img src=x onerror=alert(1)> [run](javascript:alert(1))'
    const history = parseReleases({ ...releaseHistory, releases: [{ ...oldRelease, summary }] })
    expect(history.releases[0].summary).toBe(summary)
    expect(githubRun('9001')).toBe('https://github.com/bikrade/AURORA/actions/runs/9001')
    expect(githubCommit(oldRelease.commit)).toBe(`https://github.com/bikrade/AURORA/commit/${oldRelease.commit}`)
    expect(() => githubRun('https://evil.invalid')).toThrow()
    expect(() => githubCommit(`${oldRelease.commit}\n/evil`)).toThrow()
  })

  it('rejects unsupported schemas and duplicate history identities', () => {
    expect(() => parseReleases({ ...releaseHistory, schema_version: 2 })).toThrow()
    expect(() => parseReleases({ ...releaseHistory, environment: 'simulation' })).toThrow()
    expect(() => parseReleases({ ...releaseHistory, releases: [oldRelease, oldRelease] })).toThrow()
    expect(() => parseReleases({ ...releaseHistory, current: { ...newRelease, summary: 'Conflicting immutable record' } })).toThrow()
  })
})
