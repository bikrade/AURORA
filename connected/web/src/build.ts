import type { BuildMetadata } from './contracts/build'

declare const __BUILD_METADATA__: BuildMetadata

export const build: Readonly<BuildMetadata> = Object.freeze(__BUILD_METADATA__)
