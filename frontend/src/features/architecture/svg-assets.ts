import { lightSvg } from './svg-palette'

const sources = import.meta.glob<string>('./assets/diagrams/*.svg', { query: '?raw', import: 'default', eager: true })
const urls = import.meta.glob<string>('./assets/diagrams/*.svg', { query: '?url', import: 'default', eager: true })
const assets = new Map(Object.entries(sources).map(([path, svg]) => {
  const light = lightSvg(svg)
  return [path.split('/').at(-1)?.replace(/^\d{2}-|\.svg$/g, ''), {
    dark: { markup: { __html: svg }, url: urls[path] },
    light: { markup: { __html: light }, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(light)}` },
  }]
}))

export function getSvgAsset(id: string, light = false) {
  const asset = assets.get(id)
  if (!asset) throw new Error(`Missing architecture SVG for ${id}.`)
  return light ? asset.light : asset.dark
}
