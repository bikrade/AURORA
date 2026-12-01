import { platformOverviewId } from './diagrams'
import { getService, isServiceId, type ServiceId } from './services'
import type { Node } from './types'

const aliases: Readonly<Record<string, ServiceId>> = {
  'github-copilot': 'copilot', 'github-actions': 'actions', 'github-advanced-security': 'ghas',
  'microsoft-teams': 'teams', 'microsoft-365-copilot': 'm365', 'copilot-studio': 'studio',
  'microsoft-agent-365': 'agent365', 'microsoft-entra-agent-id': 'entraAgent', 'agent-registry': 'registry',
  'lifecycle-management': 'lifecycle', 'foundry-agent-service': 'foundryAgent', 'microsoft-agent-framework': 'framework',
  'foundry-models': 'model', 'harness-and-toolboxes': 'harness', 'azure-ai-gateway': 'aiGateway', 'enterprise-apis': 'enterpriseApi',
  'fabric-iq': 'fabricIQ', 'foundry-iq': 'foundryIQ', 'work-iq': 'workIQ', 'web-iq': 'webIQ',
  'fabric-onelake': 'onelake', 'azure-container-apps': 'aca', 'durable-task-/-service-bus': 'durableBus', 'azure-sql': 'sql',
  'github-copilot---github-actions': 'actions', 'aurora-enterprise-command-centre': 'aurora',
  'fastapi-backend': 'backend', 'event-worker': 'worker', 'durable-task-scheduler': 'durable',
  'foundry-models---model-router': 'model', 'foundry-toolboxes---skills---memory': 'toolboxes',
  'azure-api-management---ai-gateway---mcp---api-policies': 'aiGateway', 'business-tools': 'readTools',
  'policy-engine': 'policy', 'human-approval': 'approve', 'transaction-gateway': 'transaction', 'azure-service-bus': 'bus',
  'context-engineering': 'context', 'tools---actions': 'tools',
  'agent-identity---tool-permissions---human-approval---execution-limits': 'executionControls', 'enterprise-control-plane': 'agent365',
  'dynamics-365': 'dynamics', 'sql-server': 'sqlServer', 'aws-s3': 's3', 'saas---iot': 'iot', 'fabric-mirroring': 'mirroring',
  'onelake-shortcuts': 'shortcuts', 'data-factory': 'dataFactory', 'real-time-intelligence': 'rti', 'data-warehouse': 'warehouse',
  'sql-analytics-endpoint': 'sqlEndpoint', 'enterprise-ontology': 'ontology', 'power-bi-semantic-models': 'semanticModels',
  'fabric-data-agents': 'fabricAgents', 'governed-fabric-iq-integration---mcp---authorized-read-apis': 'fabricAccess',
  'identity-aware-context-retrieval---governed-tools---supporting-evidence': 'context',
  'foundry-agents': 'foundryAgent', 'microsoft-365': 'm365Agents', 'external-agents': 'externalAgents', 'identity---access': 'entraAgent',
  'lifecycle-governance': 'lifecycle', 'agent-observability': 'observability', 'risk---compliance': 'risk', 'interoperability': 'interop',
  'microsoft-purview': 'purview', 'microsoft-defender': 'defender', 'azure-api-management---ai-gateway': 'aiGateway',
  'foundry-toolboxes': 'toolboxes', 'agent-connectivity': 'a2a', 'enterprise-mcp-tools': 'mcp', 'specialized-agents': 'externalAgents',
  'deterministic-business-policy---approval-engine': 'policy', 'approval-required': 'approve',
  'developer---github-copilot': 'copilot', 'application-code': 'code', 'bootstrap-md': 'bootstrap', 'design-md': 'design',
  'bicep---iac': 'iac', 'agent-instructions': 'instructions', 'build---test': 'buildTest', 'code-scanning': 'codeScanning',
  'secret-scanning': 'secretScanning', 'dependency-review': 'dependencyReview', 'iac-validation': 'iacValidation',
  'agent-evaluations': 'evaluations', 'oidc-authentication': 'oidc', 'deployment-gates': 'deployGates',
  'azure-developer-cli---bicep---service-deployment-apis': 'iac', 'microsoft-foundry': 'foundryAgent',
  'microsoft-azure': 'azureTarget', 'microsoft-fabric': 'fabricTarget', 'aurora---continuously-improved-enterprise-ai': 'followup',
  'agent-365': 'agent365', 'entra-agent-id': 'entraAgent', 'azure-api-management': 'aiGateway',
  'container-apps': 'aca', 'durable-task': 'durable', 'service-bus': 'bus',
}
const platformNodeServices: Readonly<Record<string, ServiceId>> = {
  'simulation-mode': 'simulationMode',
  'chief-operating': 'targetAgentRole', operations: 'targetAgentRole', 'procurement-risk': 'targetAgentRole', finance: 'targetAgentRole',
  'agent-harness': 'harness', 'agent-governance': 'lifecycle', 'business-governance': 'policy',
  'azure-execution': 'azureTarget', 'enterprise-security': 'securityFoundation',
}
const specific: Readonly<Record<string, readonly [id: string, service: ServiceId]>> = {
  'identity---access': ['identity-access', 'entraAgent'],
  'aurora-autonomous-agents': ['agent-cohort', 'role'],
  'model-access': ['model-access', 'model'],
  'continuous-governance---observability': ['oversight', 'agent365'],
  'business-outcome': ['business-outcome', 'verify'],
  'operational-outcome': ['operational-outcome', 'verify'],
  'financial-outcome': ['financial-outcome', 'verify'],
  'azure-developer-cli---bicep---service-deployment-apis': ['deploy', 'iac'],
}
const roles = ['chief-operating', 'supply-chain', 'procurement', 'finance']

type FlatService = readonly [title: string, service: ServiceId, id?: string, label?: string]
const flatServices: Readonly<Record<string, readonly FlatService[]>> = {
  'microsoft-ecosystem': [
    ['Microsoft Entra', 'entra'], ['Microsoft Purview', 'purview'], ['Microsoft Defender', 'defender'], ['Microsoft Sentinel', 'sentinel'],
    ['Azure Policy', 'azurePolicy'], ['Private Networking', 'privateNetwork'], ['Azure Monitor', 'monitor'], ['Security Copilot', 'securityCopilot'],
  ],
  'solution-architecture': [['Microsoft Foundry Agent Service', 'foundryAgent']],
  'agent-harness': [['AI MODEL', 'model']],
  'fabric-onelake': [
    ['Fabric IQ — Business Semantic Intelligence', 'fabricIQ'],
    ['Microsoft Foundry — Enterprise Agent Workforce', 'foundryAgent'],
  ],
  'microsoft-iq': [['Fabric IQ', 'fabricIQ'], ['Foundry IQ', 'foundryIQ'], ['Work IQ', 'workIQ'], ['Web IQ', 'webIQ']],
  'agent-365': [['Agent 365 Control Plane', 'agent365']],
  'autonomous-execution': [
    ['01 · SENSE', 'signal', 'sense', 'Supplier disruption'],
    ['02 · PLAN', 'framework', 'plan', 'Supervisor activation'],
    ['03 · GROUND', 'fabricIQ', 'ground', 'Enterprise context'],
    ['04 · COLLABORATE', 'collaboration', 'collaborate', 'Specialist agents'],
    ['05 · GOVERN', 'policy', 'govern', 'Validate business action'],
    ['06 · APPROVE', 'approve', 'approve', 'Risk-based human decision'],
    ['07 · EXECUTE', 'transaction', 'execute', 'Create purchase order'],
    ['08 · MIRROR', 'mirroring', 'mirror', 'Replicate updated data'],
    ['09 · VERIFY', 'verify', 'verify', 'Monitor recovery'],
  ],
}
const layerTitles: Readonly<Record<string, readonly string[]>> = {
  'microsoft-ecosystem': [
    'BUILD — AGENTIC SOFTWARE ENGINEERING', 'EXPERIENCE — HUMAN & AGENT COLLABORATION', 'GOVERN — ENTERPRISE AGENT CONTROL PLANE',
    'INTELLIGENCE — MICROSOFT FOUNDRY', 'CONNECT — GOVERNED MODEL, AGENT & TOOL ACCESS', 'GROUND — MICROSOFT IQ & ENTERPRISE CONTEXT',
    'EXECUTE — AZURE & MICROSOFT FABRIC', 'CROSS-CUTTING SECURITY, COMPLIANCE & OBSERVABILITY',
  ],
  'zero-trust-security': [
    '01 Identity & Access', '02 Network & Infrastructure', '03 AI Runtime Protection', '04 Data Security & Compliance', '05 Business Execution Governance',
    '06 Threat Detection & Response', '07 Secure Software Supply Chain', '08 Continuous Assurance',
  ],
}

export type SvgBinding = {
  key: string
  target: SVGElement
  shape: Element
  painted: readonly Element[]
} & ({ node: Node; step?: never } | { node?: never; step: number; label: string })

const isText = (element: Element) => element.localName === 'text'
const text = (element: Element) => element.textContent?.trim().replace(/\s+/g, ' ') ?? ''

function nodeBinding(target: SVGElement, shape: Element, painted: Element[], id: string, service: ServiceId, title: string, descriptions: string[]): SvgBinding {
  const fallback = getService(service)
  return {
    key: id, target, shape, painted,
    node: { id, service, label: title || fallback.name, subtext: descriptions.find((line) => !line.startsWith('•')) ?? fallback.subtext,
      bullets: descriptions.filter((line) => line.startsWith('•')).map((line) => line.slice(1).trim()) },
  }
}

export function svgBindings(svg: Element, diagram: string): SvgBinding[] {
  const platform = diagram === platformOverviewId
  const grouped = [...svg.querySelectorAll<SVGGElement>(platform ? 'g[data-node-id]' : 'g[data-service-id]')].map((group) => {
    const alias = group.getAttribute('data-service-id') ?? ''
    const authoredId = platform ? group.getAttribute('data-node-id') : null
    const role = roles.indexOf(alias.replace(/-agent$/, ''))
    const resolved = authoredId ? undefined : role >= 0 ? [`agent-${role}`, 'role'] as const
      : diagram === 'solution-architecture' && alias === 'microsoft-fabric' ? ['onelake', 'onelake'] as const
        : Object.hasOwn(specific, alias) ? specific[alias] : undefined
    const service = authoredId && Object.hasOwn(platformNodeServices, authoredId) ? platformNodeServices[authoredId]
      : resolved?.[1] ?? (isServiceId(alias) ? alias : Object.hasOwn(aliases, alias) ? aliases[alias] : undefined)
    if (!service) throw new Error(`Unmapped SVG node "${authoredId ?? alias}" on diagram ${diagram}.`)
    const children = [...group.children]
    const labels = children.filter(isText)
    const shape = platform ? children.find((element) => element.matches('rect, circle')) ?? labels[0]
      : group.querySelector('rect, circle')
    if (!shape) throw new Error(`Authored node "${authoredId ?? alias}" is missing a focus shape or label.`)
    const [label, ...descriptions] = labels.map(text)
    const nested = platform && children.some((element) => element.hasAttribute('data-node-id'))
    // Dimming a parent group would also dim its highlighted child services.
    const painted = nested ? children.filter((element) => !element.hasAttribute('data-node-id')) : [group]
    const target = nested && shape instanceof SVGElement ? shape : group
    return nodeBinding(target, shape, painted, authoredId ?? resolved?.[0] ?? service, service, label, descriptions)
  })

  const order = [...svg.children]
  function flat(title: string) {
    const index = order.findIndex((element) => isText(element) && text(element) === title)
    if (index < 0) throw new Error(`Missing authored SVG label "${title}" on ${diagram}.`)
    let start = index - 1
    while (start >= 0 && isText(order[start])) start--
    const shape = order[start]
    if (!(shape instanceof SVGElement) || (shape.localName !== 'rect' && shape.localName !== 'circle')) throw new Error(`Missing authored shape for "${title}".`)
    const labels: Element[] = []
    for (let i = index; i < order.length && isText(order[i]); i++) labels.push(order[i])
    return { shape, labels }
  }
  const ungrouped = (flatServices[diagram] ?? []).map(([title, service, id = service, label]) => {
    const { shape, labels } = flat(title)
    return nodeBinding(shape, shape, [shape, ...labels], id, service, label ?? title,
      labels.slice(label ? 2 : 1).map(text))
  })
  const layers: SvgBinding[] = (layerTitles[diagram] ?? []).map((title, index) => {
    const { shape, labels } = flat(title)
    const security = diagram === 'zero-trust-security'
    const target = security ? shape : labels[0]
    if (!(target instanceof SVGElement)) throw new Error(`Missing keyboard target for "${title}".`)
    return {
      key: `layer-${index}`, target,
      shape: target, painted: security ? [shape, ...labels] : [target], step: index, label: title,
    }
  })
  return [...grouped, ...ungrouped, ...layers]
}

const executionConnectors: Readonly<Record<string, readonly [string, string]>> = {
  'M236 119 H268': ['sense', 'plan'], 'M492 119 H524': ['plan', 'ground'], 'M636 166 V202': ['ground', 'collaborate'],
  'M524 249 H492': ['collaborate', 'govern'], 'M268 249 H236': ['govern', 'approve'], 'M124 296 V332': ['approve', 'execute'],
  'M236 379 H268': ['execute', 'mirror'], 'M492 379 H524': ['mirror', 'verify'], 'M636 426 V451 H124 V426': ['verify', 'execute'],
}

export function highlightSvgConnectors(svg: SVGSVGElement, diagram: string, active?: ReadonlySet<string>) {
  for (const path of svg.querySelectorAll('path[data-source][data-target], :scope > path')) {
    const route = path.getAttribute('d') ?? ''
    const [from, to] = diagram === 'autonomous-execution' && Object.hasOwn(executionConnectors, route) ? executionConnectors[route]
      : [path.getAttribute('data-source'), path.getAttribute('data-target')]
    if (from && to) path.toggleAttribute('data-arch-muted', !!active && (!active.has(from) || !active.has(to)))
  }
}
