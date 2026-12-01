import { describe, expect, it } from 'vitest'
import type { IncidentDetail } from '../../services/api'
import { simulationIndustries } from '../../services/simulation-industries'
import { autonomyHighlight, executionOutcome, industryRoleName } from './context'
import { diagrams } from './diagrams'
import { getService, isServiceId } from './services'
import { getSvgAsset } from './svg-assets'
import { svgBindings } from './svg-bindings'

function parse(id: string) {
  const document = new DOMParser().parseFromString(getSvgAsset(id).markup.__html, 'image/svg+xml')
  expect(document.querySelector('parsererror'), id).toBeNull()
  return document.documentElement
}

describe('fixed SVG architecture registry', () => {
  it('keeps checked-in assets self-contained and links real nodes to verified metadata and walkthroughs', () => {
    expect(new Set(diagrams.map(({ id }) => id)).size).toBe(10)
    for (const diagram of diagrams) {
      const svg = parse(diagram.id)
      expect(svg.localName).toBe('svg')
      expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet')
      expect(svg.querySelector('script, foreignObject, image, a, [onload], [onclick]')).toBeNull()
      const bindings = svgBindings(svg, diagram.id)
      const ids = new Set(bindings.map(({ key }) => key))
      expect(ids.size, diagram.id).toBe(bindings.length)
      for (const { node } of bindings) {
        if (!node) continue
        expect(node.label, diagram.id).toBeTruthy()
        expect(node.subtext, diagram.id).toBeTruthy()
        const service = getService(node.service)
        expect(service.docs).toMatch(/^https:\/\//)
        expect(service.status).not.toBe('Verified Azure deployment')
        expect(service.related?.every(isServiceId) ?? true, service.name).toBe(true)
      }
      for (const step of diagram.steps) for (const id of step.nodes) {
        if (diagram.id === 'zero-trust-security') expect(isServiceId(id)).toBe(true)
        else expect(ids, diagram.id).toContain(id)
      }
      for (const binding of bindings) if (binding.step !== undefined) expect(diagram.steps[binding.step]).toBeDefined()
    }
  })

  it('honors the exact portrait ecosystem grid and does not imply sequential runtime calls', () => {
    const svg = parse('microsoft-ecosystem')
    expect(svg.getAttribute('viewBox')).toBe('0 0 800 950')
    const layers = svgBindings(svg, 'microsoft-ecosystem').filter(({ step }) => step !== undefined)
    expect(layers).toHaveLength(8)
    const rect = (element: Element) => ['x', 'y', 'width', 'height', 'rx'].map((attribute) => Number(element.getAttribute(attribute)))
    for (const [index, layer] of layers.slice(0, 7).entries()) {
      const y = 72 + 112 * index
      expect(rect(layer.target.previousElementSibling!)).toEqual([10, y, 780, 96, 9])
      const nodes = [...svg.querySelectorAll('g[data-service-id] > rect')].filter((node) => Number(node.getAttribute('y')) === y + 32)
      expect(nodes.map(rect)).toEqual([22, 214, 406, 598].map((x) => [x, y + 32, 180, 51, 5]))
    }
    expect(layers[7].target.previousElementSibling?.getAttribute('y')).toBe('854')
    expect(svgBindings(svg, 'microsoft-ecosystem').filter(({ node }) => !!node)).toHaveLength(36)
    expect(svg.querySelector('[marker-end]')).toBeNull()
  })

  it('fills only industry choices and calls out a recorded policy stop without highlighting writes', () => {
    const incident: IncidentDetail = {
      id: 'blocked', event_id: 'event', product_id: 1, title: 'Blocked test',
      status: 'LIMIT_BLOCKED', disruption_days: 1, created_at: '2026-12-01', summary: '',
      analysis: { product: { id: 1, name: 'Test', sku: 'test' }, markets: [], options: [], at_risk_cents: 0, recommended_quote_id: null, methodology: '' },
      proposal: null, order: null, workflow: null, timeline: [],
    }
    const context = { industry: simulationIndustries.healthcare, level: 'L4', incident, source: 'simulation' } as const
    const outcome = executionOutcome(context, false)
    expect(industryRoleName('agent-1', context)).toBe('Care Flow Operations Agent')
    expect(outcome.operational).toContain('Policy stop')
    expect(outcome.value).toBe('No executed value to report')
    expect(outcome.provenance).toBe('Recorded browser simulation')
    expect(autonomyHighlight(context)).toContain('govern')
    expect(autonomyHighlight(context)).not.toContain('execute')
    expect(autonomyHighlight({ level: 'L1', source: null })).not.toContain('govern')
    expect(autonomyHighlight({ level: 'L2', source: null })).not.toContain('approve')
    expect(autonomyHighlight({ level: 'L3', source: null })).toContain('approve')
    expect(autonomyHighlight({ level: 'L4', source: null })).not.toContain('approve')
  })
})
