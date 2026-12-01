import { platformOverviewId } from './diagrams'
import { lightSvg } from './svg-palette'
import platformDark from './assets/diagrams/aurora-2-platform-overview-dark.svg?raw'
import platformDarkUrl from './assets/diagrams/aurora-2-platform-overview-dark.svg?url'
import platformLight from './assets/diagrams/aurora-2-platform-overview-light.svg?raw'
import platformLightUrl from './assets/diagrams/aurora-2-platform-overview-light.svg?url'

const sources = import.meta.glob<string>('./assets/diagrams/[0-9][0-9]-*.svg', { query: '?raw', import: 'default', eager: true })
const urls = import.meta.glob<string>('./assets/diagrams/[0-9][0-9]-*.svg', { query: '?url', import: 'default', eager: true })
const assets = new Map(Object.entries(sources).map(([path, svg]) => {
  const light = lightSvg(svg)
  return [path.split('/').at(-1)?.replace(/^\d{2}-|\.svg$/g, ''), {
    dark: { markup: { __html: svg }, url: urls[path] },
    light: { markup: { __html: light }, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(light)}` },
  }]
}))
assets.set(platformOverviewId, {
  dark: { markup: { __html: platformDark }, url: platformDarkUrl },
  light: { markup: { __html: platformLight }, url: platformLightUrl },
})

export function getSvgAsset(id: string, light = false) {
  const asset = assets.get(id)
  if (!asset) throw new Error(`Missing architecture SVG for ${id}.`)
  return light ? asset.light : asset.dark
}
