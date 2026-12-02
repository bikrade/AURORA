import type { BuildMetadata } from './build'
import { commit, list, match, object, revision, sourceRef, text, timestamp } from './validate'

export interface ReleaseRecord {
  id: string
  environment: 'connected'
  version: string
  source_ref: string
  commit: string
  build_id: string
  frontend_revision: string
  images: { frontend: string; api: string; worker: string }
  deployed_at: string
  verified_at: string
  run_id: string
  summary: string
}

export interface Releases {
  schema_version: 1
  environment: 'connected'
  current: ReleaseRecord | null
  releases: ReleaseRecord[]
}

export function parseRelease(value: unknown): ReleaseRecord {
  const data = object(value)
  if (data.environment !== 'connected') throw new Error('Invalid release environment.')
  const id = match(data.id, /^[1-9][0-9]{0,29}-[1-9][0-9]{0,9}$/, 41)
  const run_id = match(data.run_id, /^[1-9][0-9]{0,29}$/, 30)
  const build_id = match(data.build_id, /^gha-[1-9][0-9]{0,29}-[1-9][0-9]{0,9}$/, 45)
  if (!id.startsWith(`${run_id}-`)) throw new Error('Deployment run and release record identities differ.')
  const source_ref = sourceRef(data.source_ref)
  if (!/^refs\/(?:heads|tags)\//.test(source_ref)) throw new Error('Pull request builds are not verified releases.')
  const images = object(data.images)
  const image = (value: unknown) => match(value, /^[a-z0-9][a-z0-9.-]*\.azurecr\.io\/[a-z0-9][a-z0-9._/-]*@sha256:[a-f0-9]{64}$/, 512)
  const deployed_at = timestamp(data.deployed_at, true)
  const verified_at = timestamp(data.verified_at, true)
  if (Date.parse(verified_at) < Date.parse(deployed_at)) throw new Error('Verification predates deployment.')
  return {
    id, environment: 'connected', run_id, build_id,
    version: match(data.version, /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?(?:\+[A-Za-z0-9.-]+)?$/, 80),
    source_ref, commit: commit(data.commit),
    frontend_revision: revision(data.frontend_revision),
    images: { frontend: image(images.frontend), api: image(images.api), worker: image(images.worker) },
    deployed_at, verified_at,
    summary: text(data.summary, 4000),
  }
}

export function parseReleases(value: unknown): Releases {
  const data = object(value)
  if (data.schema_version !== 1 || data.environment !== 'connected') throw new Error('Unsupported release history.')
  const releases = list(data.releases, parseRelease, 100)
  if (new Set(releases.map((release) => release.id)).size !== releases.length) throw new Error('Duplicate release identities.')
  const current = data.current === null ? null : parseRelease(data.current)
  const duplicated = current ? releases.find((release) => release.id === current.id) : null
  if (duplicated && JSON.stringify(duplicated) !== JSON.stringify(current)) throw new Error('Conflicting immutable release records.')
  return { schema_version: 1, environment: 'connected', current, releases }
}

export function currentDeployment(history: Releases, build: Readonly<BuildMetadata>, servingRevision?: string): ReleaseRecord | null {
  if (!servingRevision || !/^gha-[1-9][0-9]*-[1-9][0-9]*$/.test(build.build_id)) return null
  return [history.current, ...history.releases].filter((item): item is ReleaseRecord =>
    item !== null && item.build_id === build.build_id && item.commit === build.commit &&
    item.version === build.version && item.source_ref === build.source_ref &&
    item.frontend_revision === servingRevision)
    .sort((left, right) => Date.parse(right.deployed_at) - Date.parse(left.deployed_at) ||
      Date.parse(right.verified_at) - Date.parse(left.verified_at))[0] ?? null
}

export function githubRun(runId: string): string {
  return `https://github.com/bikrade/AURORA/actions/runs/${match(runId, /^[1-9][0-9]{0,29}$/, 30)}`
}

export function githubCommit(sha: string): string {
  return `https://github.com/bikrade/AURORA/commit/${commit(sha)}`
}

export async function readReleases(buildId: string, servingRevision: string | undefined, signal: AbortSignal): Promise<Releases> {
  const query = new URLSearchParams({ build_id: buildId, revision: servingRevision ?? 'unavailable' })
  try {
    const response = await fetch(`/api/connected/releases?${query}`, {
      credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Unavailable history.')
    return parseReleases(await response.json())
  } catch {
    throw new Error('Version history is unavailable or invalid. The artifact version above has not changed.')
  }
}
