import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type UserConfig } from 'vite'
import { buildMetadata } from './scripts/provenance.ts'
import type { BuildMetadata } from './src/contracts/build.ts'

export function connectedConfig(metadata: BuildMetadata): UserConfig {
  return {
    plugins: [
      react(),
      { name: 'connected-artifact-metadata', generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build.json', source: `${JSON.stringify(metadata, null, 2)}\n` })
      } },
    ],
    define: { __BUILD_METADATA__: JSON.stringify(metadata) },
    resolve: { alias: { '#auth-driver': fileURLToPath(new URL('./src/auth/msal-driver.ts', import.meta.url)) } },
    server: { host: '127.0.0.1', port: 5181, strictPort: true },
    preview: { host: '127.0.0.1', port: 4311, strictPort: true },
    build: {
      sourcemap: false,
      rolldownOptions: { input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        redirect: fileURLToPath(new URL('./redirect.html', import.meta.url)),
      } },
    },
  }
}

export default defineConfig(() => connectedConfig(buildMetadata(fileURLToPath(new URL('.', import.meta.url)))))
