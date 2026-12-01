const sources = import.meta.glob<string>('./assets/diagrams/*.svg', { query: '?raw', import: 'default', eager: true })
const urls = import.meta.glob<string>('./assets/diagrams/*.svg', { query: '?url', import: 'default', eager: true })
const assets = new Map(Object.entries(sources).map(([path, svg]) => [
  path.split('/').at(-1)?.replace(/^\d{2}-|\.svg$/g, ''), { markup: { __html: svg }, url: urls[path] },
]))

export function getSvgAsset(id: string) {
  const asset = assets.get(id)
  if (!asset) throw new Error(`Missing architecture SVG for ${id}.`)
  return asset
}
