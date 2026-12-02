export interface BuildMetadata {
  schema_version: 1
  environment: 'connected'
  version: string
  commit: string | null
  source_ref: string | null
  build_id: string
  run_id: string | null
  run_attempt: string | null
  summary: string
  verification: 'github-actions' | 'local-clean' | 'local-dirty' | 'unverified' | 'test-only'
  source_dirty: boolean | null
  source_tree_sha256: string
}
