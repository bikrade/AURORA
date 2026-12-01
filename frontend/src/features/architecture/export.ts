function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function exportDiagram(source: string, svg: SVGSVGElement, id: string, format: 'svg' | 'png') {
  const original = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  if (format === 'svg') { download(original, `${id}.svg`); return }
  const { width, height } = svg.viewBox.baseVal
  const url = URL.createObjectURL(original)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width * 2
    canvas.height = height * 2
    const drawing = canvas.getContext('2d')
    if (!drawing) throw new Error('PNG rendering is unavailable in this browser.')
    drawing.drawImage(image, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!png) throw new Error('PNG rendering did not return an image.')
    download(png, `${id}.png`)
  } finally { URL.revokeObjectURL(url) }
}
