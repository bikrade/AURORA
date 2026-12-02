import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, GitBranch, X } from 'lucide-react'
import { build } from '../build'
import { useAuth } from '../auth/context'
import { currentDeployment, githubCommit, githubRun, readReleases, type ReleaseRecord } from '../contracts/releases'
import { date } from '../format'
import { Badge, Button, Failure, Loading } from './Primitives'

function ReleaseEntry({ release, current }: { release: ReleaseRecord; current: boolean }) {
  return <li className="release-entry" data-current={current ? 'true' : undefined}>
    <div className="release-entry-heading"><h3>v{release.version}</h3>{current && <Badge tone="primary">Current</Badge>}
      <span className="secondary">Run {release.id}</span></div>
    <p className="release-note">{release.summary}</p>
    <dl className="facts compact-facts">
      <div><dt>Source</dt><dd className="mono">{release.source_ref}</dd></div>
      <div><dt>Revision</dt><dd className="mono">{release.frontend_revision}</dd></div>
      <div><dt>Deployed</dt><dd>{date(release.deployed_at)}</dd></div>
      <div><dt>Verified</dt><dd>{date(release.verified_at)}</dd></div>
    </dl>
    <div className="inline-actions"><a className="text-link" href={githubRun(release.run_id)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">GitHub workflow<ArrowUpRight size={13} aria-hidden="true" /></a>
      <a className="text-link" href={githubCommit(release.commit)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Commit {release.commit.slice(0, 7)}<ArrowUpRight size={13} aria-hidden="true" /></a></div>
    <details className="technical-details"><summary>Recorded image provenance</summary><dl className="facts">
      {Object.entries(release.images).map(([name, image]) => <div key={name}><dt>{name}</dt><dd className="mono">{image}</dd></div>)}
    </dl></details>
  </li>
}

export function ReleasePanel() {
  const [open, setOpen] = useState(false)
  const { config } = useAuth()
  const history = useQuery({
    queryKey: ['releases', build.build_id, config?.revision],
    queryFn: ({ signal }) => readReleases(build.build_id, config?.revision, signal),
    enabled: open, retry: false, staleTime: 30000,
  })
  const current = history.data ? currentDeployment(history.data, build, config?.revision) : null
  const local = build.verification !== 'github-actions'
  const entries = history.data ? [...history.data.releases] : []
  if (history.data?.current && !entries.some((entry) => entry.id === history.data?.current?.id)) entries.unshift(history.data.current)

  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Trigger asChild><button type="button" className="release-badge" aria-label={`Connected · v${build.version} · ${build.commit?.slice(0, 7) ?? 'unknown'} — release information`}>
      <span className="badge-dot" aria-hidden="true" />Connected <span aria-hidden="true">·</span> v{build.version} <span aria-hidden="true">·</span> <span className="mono">{build.commit?.slice(0, 7) ?? 'unknown'}</span>
    </button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className="dialog-content release-dialog" aria-describedby="release-description">
        <div className="dialog-heading"><div><p className="eyebrow">Artifact-bound provenance</p><Dialog.Title>Release information</Dialog.Title></div>
          <Dialog.Close asChild><Button variant="ghost" aria-label="Close release information"><X size={20} aria-hidden="true" /></Button></Dialog.Close></div>
        <Dialog.Description id="release-description">The version embedded in these files is independent of release history. Current requires both this build and the actual serving revision.</Dialog.Description>
        <section className="current-deployment" aria-labelledby="current-deployment-title">
          <div className="card-heading"><h2 id="current-deployment-title">Current deployment</h2><Badge tone={local || !current ? 'warning' : 'success'}>
            {build.verification === 'test-only' ? 'Test-only artifact' : local ? 'Local / unverified' : current ? 'Matched build + revision' : 'Deployment not verified'}
          </Badge></div>
          <p className="artifact-version">Connected <strong>v{build.version}</strong> <span className="mono">{build.commit?.slice(0, 7) ?? 'unknown source'}</span></p>
          <p className="secondary">{build.summary}</p>
          {build.source_dirty && <p className="warning-text">Uncommitted source is present. This is not a verified release.</p>}
          <dl className="facts">
            <div><dt>Build ID</dt><dd className="mono">{build.build_id}</dd></div>
            <div><dt>Commit</dt><dd className="mono">{build.commit ?? 'Unavailable — no Git evidence'}</dd></div>
            <div><dt>Source ref</dt><dd className="mono">{build.source_ref ?? 'Unavailable'}</dd></div>
            <div><dt>Serving revision</dt><dd className="mono">{config?.revision ?? 'Unavailable — runtime configuration missing'}</dd></div>
            {current && <>
              <div><dt>Deployed</dt><dd><time dateTime={current.deployed_at}>{date(current.deployed_at)}</time></dd></div>
              <div><dt>Verified</dt><dd><time dateTime={current.verified_at}>{date(current.verified_at)}</time></dd></div>
              <div><dt>Deployment run</dt><dd><a className="text-link" href={githubRun(current.run_id)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                Verified deployment {current.id}<ArrowUpRight size={13} aria-hidden="true" />
              </a></dd></div>
            </>}
          </dl>
          {!current && !local && <p className="warning-text">No verified record matches both this artifact and this runtime revision. A newer release is not assumed to be current.</p>}
        </section>
        <section aria-labelledby="version-history-title"><div className="card-heading"><h2 id="version-history-title"><GitBranch size={16} aria-hidden="true" />Version history</h2>
          <Button variant="ghost" disabled={history.isFetching} onClick={() => { void history.refetch() }}>Refresh history</Button></div>
          {history.isPending && <Loading>Reading verified release history…</Loading>}
          {history.error && <Failure title="History unavailable" error={history.error} retry={() => { void history.refetch() }} />}
          {history.error && entries.length > 0 && <p className="warning-text">Previously fetched history is shown below; refresh did not succeed.</p>}
          {history.data && entries.length === 0 && <p className="empty-inline">No verified Connected releases have been recorded.</p>}
          <ol className="release-list">{entries.map((release) => <ReleaseEntry key={release.id} release={release} current={release.id === current?.id && release.frontend_revision === current.frontend_revision} />)}</ol>
        </section>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
