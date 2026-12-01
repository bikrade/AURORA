import {
  memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState,
  type KeyboardEvent, type MouseEvent, type PointerEvent, type Ref,
} from 'react'
import { getSvgAsset } from '../svg-assets'
import { highlightSvgConnectors, svgBindings, type SvgBinding } from '../svg-bindings'
import type { Node } from '../types'

type Point = { x: number; y: number }
type View = Point & { scale: number }
const initialView: View = { x: 0, y: 0, scale: 1 }

export type SvgViewportHandle = { fit: () => void; zoomIn: () => void; zoomOut: () => void; getSvg: () => SVGSVGElement | null }

const SvgMarkup = memo(function SvgMarkup({ host, markup }: {
  host: Ref<HTMLDivElement>; markup: ReturnType<typeof getSvgAsset>['markup']
}) {
  // Only checked-in artwork enters this sink; it is not rewritten for interaction.
  return <div ref={host} className="arch-svg-content" dangerouslySetInnerHTML={markup} />
})

const controlGroup = (target: EventTarget | null) => {
  const element = target instanceof Element ? target.closest('[data-arch-key]') : null
  return element?.getAttribute('data-arch-key')
}

function gesture(points: Map<number, Point>) {
  const [a, b] = points.values()
  return b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
    : { ...a, distance: 0 }
}

export function SvgArchitectureViewer({ ref, diagramId, title, light, selected, highlight, activeStep,
  onSelect, onSelectStep, onIndex }: {
  ref: Ref<SvgViewportHandle>; diagramId: string; title: string; light: boolean;
  selected?: string; highlight?: ReadonlySet<string>; activeStep: number;
  onSelect: (node: Node, trigger: Element) => void; onSelectStep: (step: number) => void; onIndex: (nodes: Node[]) => void
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const bindings = useRef(new Map<string, SvgBinding>())
  const pointers = useRef(new Map<number, Point>())
  const dragged = useRef(false)
  const [view, setView] = useState(initialView)
  const { markup } = getSvgAsset(diagramId, light)
  const getSvg = useCallback(() => {
    const svg = host.current?.firstElementChild
    return svg instanceof SVGSVGElement ? svg : null
  }, [])

  useLayoutEffect(() => {
    const svg = getSvg()
    if (!svg || !viewport.current) throw new Error(`Architecture asset ${diagramId} has no SVG root.`)
    const { width, height } = svg.viewBox.baseVal
    if (!width || !height) throw new Error(`Architecture asset ${diagramId} has no usable viewBox.`)
    svg.setAttribute('role', 'group')
    svg.setAttribute('aria-label', title)
    svg.setAttribute('data-architecture-scene', '')
    viewport.current.style.setProperty('--diagram-width', String(width))
    viewport.current.style.setProperty('--diagram-height', String(height))
    const controls = svgBindings(svg, diagramId)
    bindings.current = new Map(controls.map((binding) => [binding.key, binding]))
    for (const binding of controls) {
      const { target, shape, painted, node } = binding
      for (const element of painted) element.setAttribute('data-arch-key', binding.key)
      target.setAttribute('data-arch-key', binding.key)
      target.setAttribute('role', 'button')
      target.setAttribute('tabindex', '0')
      target.setAttribute('aria-label', node ? `${node.label}: ${node.subtext}` : binding.label)
      shape.toggleAttribute('data-arch-shape', true)
    }
    onIndex(controls.flatMap(({ node }) => node ? [node] : []))
  }, [diagramId, getSvg, markup, onIndex, title])

  useLayoutEffect(() => {
    const svg = getSvg()
    if (!svg) return
    for (const { key, target, shape, painted, node, step } of bindings.current.values()) {
      if (node) {
        shape.toggleAttribute('data-arch-focus', node.id === selected || !!highlight?.has(key))
        for (const element of painted) element.toggleAttribute('data-arch-muted', !!highlight && !highlight.has(key))
      } else {
        target.setAttribute('aria-pressed', String(step === activeStep))
        shape.toggleAttribute('data-arch-focus', step === activeStep)
        for (const element of painted) element.toggleAttribute('data-arch-muted', activeStep >= 0 && step !== activeStep)
      }
    }
    highlightSvgConnectors(svg, diagramId, highlight)
  }, [activeStep, diagramId, getSvg, highlight, markup, selected])

  const changeView = useCallback((factor: number, anchor?: Point, offset: Point = initialView) => {
    const bounds = viewport.current?.getBoundingClientRect()
    const x = anchor && bounds ? anchor.x - bounds.left - bounds.width / 2 : 0
    const y = anchor && bounds ? anchor.y - bounds.top - bounds.height / 2 : 0
    setView((previous) => {
      const scale = Math.min(4, Math.max(0.5, previous.scale * factor))
      const ratio = scale / previous.scale
      return { x: x + offset.x - (x - previous.x) * ratio, y: y + offset.y - (y - previous.y) * ratio, scale }
    })
  }, [])

  useImperativeHandle(ref, () => ({
    fit: () => setView(initialView),
    zoomIn: () => changeView(1.25),
    zoomOut: () => changeView(0.8),
    getSvg,
  }), [changeView, getSvg])

  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      changeView(Math.pow(1.0018, -event.deltaY * (event.deltaMode ? 16 : 1)), { x: event.clientX, y: event.clientY })
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [changeView])

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.shiftKey || pointers.current.size >= 2) return
    if (!pointers.current.size) dragged.current = false
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return
    const before = gesture(pointers.current)
    const current = { x: event.clientX, y: event.clientY }
    const last = pointers.current.get(event.pointerId)
    if (!dragged.current && !before.distance && last && Math.hypot(current.x - last.x, current.y - last.y) < 4) return
    pointers.current.set(event.pointerId, current)
    const after = gesture(pointers.current)
    dragged.current = true
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId)
    changeView(before.distance && after.distance ? after.distance / before.distance : 1, before, { x: after.x - before.x, y: after.y - before.y })
  }
  const onEnd = (event: PointerEvent<HTMLDivElement>) => { pointers.current.delete(event.pointerId) }
  const onLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) onEnd(event)
  }

  const activate = (key: string) => {
    const binding = bindings.current.get(key)
    if (binding?.node) onSelect(binding.node, binding.target)
    else if (binding) onSelectStep(binding.step)
  }
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    if (dragged.current && event.detail > 0) return
    const group = controlGroup(event.target)
    if (group) activate(group)
  }
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const group = controlGroup(event.target)
    if (!group) return
    event.preventDefault()
    event.stopPropagation()
    activate(group)
  }
  return <div ref={viewport} className="arch-viewport" data-diagram-id={diagramId} data-zoomed={view.scale > 1 || undefined} aria-label="Interactive diagram canvas"
    onClick={onClick} onKeyDown={onKey} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd}
    onPointerCancel={onEnd} onLostPointerCapture={onEnd} onPointerLeave={onLeave}>
    <div className="arch-svg-transform" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}>
      <SvgMarkup host={host} markup={markup} />
    </div>
  </div>
}
