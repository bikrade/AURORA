import { writeFileSync } from 'node:fs'
import { buildMetadata } from './provenance.ts'

const metadata = buildMetadata(process.cwd())
writeFileSync('.build-input.json', `${JSON.stringify(metadata, null, 2)}\n`, { mode: 0o644 })
console.log(`Connected source manifest: ${metadata.version} · ${metadata.build_id} · ${metadata.verification}`)
