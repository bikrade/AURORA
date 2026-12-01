import { useEffect } from 'react'

export function ArchitecturePresentation({ index, total, dialogOpen, onMove, onFullscreen, onExit, onZoom }: {
  index: number; total: number; dialogOpen: boolean; onMove: (index: number) => void; onFullscreen: () => void;
  onExit: () => void; onZoom: (key: 'in' | 'out' | 'fit') => void
}) {
  useEffect(() => {
    if (dialogOpen) return
    const handle = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
          (event.target instanceof Element && event.target.closest('input, select, textarea, [contenteditable="true"], [role="dialog"]'))) return
      const positions: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: total - 1 }
      if (Object.hasOwn(positions, event.key)) {
        event.preventDefault()
        onMove(positions[event.key])
      } else if (event.key.toLowerCase() === 'f') {
        event.preventDefault()
        onFullscreen()
      } else if (event.key === 'Escape' && !document.fullscreenElement) {
        event.preventDefault()
        onExit()
      } else if (['+', '=', '-', '0'].includes(event.key)) {
        event.preventDefault()
        onZoom(event.key === '0' ? 'fit' : event.key === '-' ? 'out' : 'in')
      }
    }
    document.addEventListener('keydown', handle)
    return () => document.removeEventListener('keydown', handle)
  }, [dialogOpen, index, onExit, onFullscreen, onMove, onZoom, total])

  return <progress className="arch-progress" max={total} value={index + 1} aria-label="Presentation progress" />
}
