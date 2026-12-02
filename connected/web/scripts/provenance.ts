import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { BuildMetadata } from '../src/contracts/build.ts'

export interface GitEvidence {
  commit: string
  source_ref: string | null
  dirty: boolean
}

const sha = /^[a-f0-9]{40}$/
const run = /^[1-9][0-9]{0,29}$/
const ref = /^refs\/(?:heads\/|tags\/|pull\/[1-9][0-9]*\/)(?!.*(?:\.\.|\/\/))[A-Za-z0-9_./-]{1,180}$/
const excluded = new Set(['node_modules', 'dist', 'dist-e2e', 'test-results', 'playwright-report', '.cache', '.test-output', '.build-input.json'])

export function sourceFingerprint(root: string): string {
  const hash = createHash('sha256')
  function visit(directory: string) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      if (excluded.has(entry.name) || entry.name.startsWith('.env') || entry.name.endsWith('.tsbuildinfo')) continue
      const path = join(directory, entry.name)
      if (entry.isDirectory()) visit(path)
      else if (entry.isFile()) hash.update(relative(root, path)).update('\0').update(readFileSync(path)).update('\0')
      else throw new Error('Connected build input must not contain symbolic links.')
    }
  }
  visit(root)
  return hash.digest('hex')
}

export function deriveMetadata(version: string, git: GitEvidence | null, env: NodeJS.ProcessEnv, fingerprint: string): BuildMetadata {
  const ci = env.GITHUB_ACTIONS === 'true'
  if (git && !sha.test(git.commit)) throw new Error('Git HEAD is not an exact lowercase commit.')
  if (ci && (!git || !sha.test(env.GITHUB_SHA ?? '') || env.GITHUB_SHA !== git.commit)) {
    throw new Error('GITHUB_SHA must exactly match the checked-out Git HEAD.')
  }
  if (ci && (git?.dirty || [env.GITHUB_REF, env.GITHUB_RUN_ID, env.GITHUB_RUN_ATTEMPT].some((value) => !value || /\s/.test(value)) ||
    !ref.test(env.GITHUB_REF ?? '') || !run.test(env.GITHUB_RUN_ID ?? '') || !run.test(env.GITHUB_RUN_ATTEMPT ?? ''))) {
    throw new Error('A GitHub Actions build requires a clean checkout, source ref, run ID and attempt.')
  }
  const verification = ci ? 'github-actions' : git ? git.dirty ? 'local-dirty' : 'local-clean' : 'unverified'
  return {
    schema_version: 1, environment: 'connected', version,
    commit: git?.commit ?? null,
    source_ref: ci ? env.GITHUB_REF! : git?.source_ref ?? null,
    build_id: ci ? `gha-${env.GITHUB_RUN_ID}-${env.GITHUB_RUN_ATTEMPT}` : `local-${git?.commit.slice(0, 12) ?? 'unverified'}`,
    run_id: ci ? env.GITHUB_RUN_ID! : null,
    run_attempt: ci ? env.GITHUB_RUN_ATTEMPT! : null,
    summary: ci
      ? 'Connected Retail Supplier Disruption. Runtime and cloud acceptance are reported separately.'
      : `Local ${git?.dirty ? 'dirty ' : ''}build — not a verified deployment.`,
    verification, source_dirty: git?.dirty ?? null, source_tree_sha256: fingerprint,
  }
}

function checkout(root: string): GitEvidence | null {
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  try {
    const commit = git('rev-parse', 'HEAD')
    let source_ref: string | null = null
    try { source_ref = git('symbolic-ref', '-q', 'HEAD') } catch { /* Detached checkouts use GITHUB_REF in CI. */ }
    return { commit, source_ref, dirty: git('status', '--porcelain', '--untracked-files=normal') !== '' }
  } catch { return null }
}

export function buildMetadata(root: string, env: NodeJS.ProcessEnv = process.env): BuildMetadata {
  const version = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version
  const fingerprint = sourceFingerprint(root)
  const evidence = checkout(root)
  if (evidence) return deriveMetadata(version, evidence, env, fingerprint)
  const input = join(root, '.build-input.json')
  if (!existsSync(input)) return deriveMetadata(version, null, env, fingerprint)
  const value = JSON.parse(readFileSync(input, 'utf8')) as BuildMetadata
  if (value.schema_version !== 1 || value.environment !== 'connected' || value.version !== version || value.source_tree_sha256 !== fingerprint) {
    throw new Error('The Connected source manifest does not match these exact build inputs.')
  }
  if (value.verification === 'github-actions') {
    const expected = deriveMetadata(version, { commit: value.commit ?? '', source_ref: value.source_ref, dirty: value.source_dirty !== false }, {
      GITHUB_ACTIONS: 'true', GITHUB_SHA: value.commit ?? '', GITHUB_REF: value.source_ref ?? '',
      GITHUB_RUN_ID: value.run_id ?? '', GITHUB_RUN_ATTEMPT: value.run_attempt ?? '',
    }, fingerprint)
    if (JSON.stringify(value) !== JSON.stringify(expected)) throw new Error('Invalid GitHub Actions source manifest.')
    for (const [key, expectedValue] of Object.entries({
      GITHUB_SHA: value.commit, GITHUB_REF: value.source_ref, GITHUB_RUN_ID: value.run_id, GITHUB_RUN_ATTEMPT: value.run_attempt,
    })) {
      if (env[key] !== undefined && env[key] !== expectedValue) throw new Error(`${key} differs from the verified source manifest.`)
    }
    return expected
  }
  if (env.GITHUB_ACTIONS === 'true') throw new Error('CI cannot use an unverified source manifest.')
  return deriveMetadata(version, value.commit && sha.test(value.commit) ? {
    commit: value.commit, source_ref: value.source_ref, dirty: value.source_dirty !== false,
  } : null, {}, fingerprint)
}
