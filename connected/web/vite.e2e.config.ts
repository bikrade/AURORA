import { fileURLToPath } from 'node:url'
import { defineConfig, mergeConfig } from 'vite'
import { connectedConfig } from './vite.config.ts'
import { testMetadata } from './tests/fixtures/metadata.ts'

export default defineConfig(mergeConfig(connectedConfig(testMetadata), {
  resolve: { alias: { '#auth-driver': fileURLToPath(new URL('./tests/fixtures/auth-driver.ts', import.meta.url)) } },
  build: { outDir: 'dist-e2e' },
  preview: { port: 4312 },
}))
