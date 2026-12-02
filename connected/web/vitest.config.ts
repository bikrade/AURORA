import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { testMetadata } from './tests/fixtures/metadata.ts'

export default defineConfig({
  plugins: [react()],
  define: { __BUILD_METADATA__: JSON.stringify(testMetadata) },
  test: { include: ['tests/unit/**/*.test.{ts,tsx}'], environment: 'jsdom', setupFiles: ['tests/setup.ts'], restoreMocks: true },
})
