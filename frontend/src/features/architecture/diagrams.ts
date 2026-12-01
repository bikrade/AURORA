import type { Diagram, WalkthroughStep } from './types'

const step = (title: string, message: string, ...nodes: string[]): WalkthroughStep => ({ title, message, nodes })
const roles = ['agent-0', 'agent-1', 'agent-2', 'agent-3']

export const diagrams: readonly Diagram[] = [
  {
    id: 'microsoft-ecosystem', shortTitle: 'The Microsoft Agentic Enterprise', title: 'The Microsoft Agentic Enterprise',
    gallerySubtitle: 'One connected ecosystem — from software development to autonomous business outcomes.',
    subtitle: 'One connected ecosystem — from software development to autonomous business outcomes', category: 'experience',
    walkthroughLabel: 'Capability walkthrough',
    takeaway: 'Build, collaborate and act on one connected platform, with authority applied independently of the model.',
    talkingPoints: ['The seven bands are capabilities, not a series of runtime hops.', 'Foundry powers agent reasoning; Agent 365 governs the fleet alongside runtime.', 'Security and observability apply across the entire architecture.'],
    transition: 'Turn the capability map into a concrete AURORA solution design.',
    steps: [
      step('BUILD', 'Build and validate the application with GitHub and Copilot.', 'copilot', 'github', 'actions', 'ghas'),
      step('EXPERIENCE', 'Bring decisions to the people and surfaces that own them.', 'aurora', 'teams', 'm365', 'studio'),
      step('GOVERN', 'Register eligible independent agents and manage scope and ownership.', 'agent365', 'entraAgent', 'registry', 'lifecycle'),
      step('INTELLIGENCE', 'Compose model reasoning with orchestration and a configured harness.', 'foundryAgent', 'framework', 'model', 'harness'),
      step('CONNECT', 'Govern model, agent and tool access independently of spend authority.', 'aiGateway', 'mcp', 'a2a', 'enterpriseApi'),
      step('GROUND', 'Ground agents in permitted business, knowledge, work and optional public context.', 'fabricIQ', 'foundryIQ', 'workIQ', 'webIQ'),
      step('EXECUTE', 'Separate recoverable workflows, authoritative writes and analytical refresh.', 'onelake', 'aca', 'durableBus', 'sql'),
      step('SECURITY FOUNDATION', 'Security, compliance and observability apply across the layers.', 'entra', 'purview', 'defender', 'sentinel', 'azurePolicy', 'privateNetwork', 'monitor', 'securityCopilot'),
    ],
  },
  {
    id: 'solution-architecture', shortTitle: 'Solution Architecture', title: 'AURORA — Solution Architecture',
    gallerySubtitle: 'End-to-end AURORA platform',
    subtitle: 'A cloud-native, event-driven, governed multi-agent application', category: 'execute',
    takeaway: 'The runtime, data and management planes have distinct responsibilities and trust boundaries.',
    talkingPoints: ['Events start durable work, which coordinates specialist agents.', 'Read tools are not write authority. The transaction gateway revalidates permitted writes.', 'Only independently deployed agents get independent identities. Management is parallel to runtime.'],
    transition: 'Zoom in on what the harness adds around a model.',
    steps: [
      step('Signal to supervisor', 'Business events activate a recoverable workflow; Durable Task is a target addition.', 'bus', 'worker', 'durable', 'foundryAgent', 'agent-0'),
      step('Authorized context', 'Agents read through typed tools and configured sources.', ...roles, 'foundryAgent', 'aiGateway', 'readTools', 'onelake', 'foundryIQ'),
      step('Govern the write', 'A proposal only becomes an Azure SQL transaction when authorized.', 'agent-0', 'foundryAgent', 'aiGateway', 'policy', 'approve', 'transaction', 'sql'),
      step('Parallel governance', 'Published agents are governed without inserting Agent 365 in every request.', 'agent365', 'foundryAgent'),
    ],
  },
  {
    id: 'agent-harness', shortTitle: 'Agent Harness', title: 'Beyond the Model — The Agent Harness',
    gallerySubtitle: 'Beyond the AI model',
    subtitle: 'Microsoft Agent Framework + Foundry Agent Service', category: 'reason', walkthroughLabel: 'Model to enterprise agent',
    takeaway: 'A model generates reasoning; the harness and trusted controls turn that reasoning into bounded work.',
    talkingPoints: ['Context, planning and memory are composed around the model.', 'Tools and collaboration depend on the configured SDK and endpoint.', 'Durable state, identity and fleet governance require separate configuration.'],
    transition: 'Now look at where the harness gets governed business data.',
    steps: [
      step('Model Only', 'Model inference alone cannot invoke authorized business tools or persist a workflow.', 'model'),
      step('Enterprise Agent', 'The harness composes selected planning, context, memory, tools and collaboration capabilities.', 'model', 'planning', 'context', 'memory', 'skills', 'tools', 'collaboration', 'durability', 'safety'),
      step('Operational Controls', 'Add permissions, approval, durable execution and configuration-specific enterprise governance.', 'model', 'executionControls', 'durability', 'agent365'),
    ],
  },
  {
    id: 'fabric-onelake', shortTitle: 'Fabric & OneLake', title: 'OneLake — Intelligence Across Every Data Estate',
    gallerySubtitle: 'Unified enterprise data',
    subtitle: 'Unify distributed enterprise data without rebuilding each source system', category: 'data', walkthroughLabel: 'Show Data Flow',
    takeaway: 'Unify analytical context without losing the operational source of truth.',
    talkingPoints: ['Use replication, metadata mirroring, shortcuts, pipelines or streams per source.', 'Semantics and configured identities make data meaningful and governable.', 'Only authorized application services write back to Azure SQL.'],
    transition: 'Data is one kind of context; compare it with knowledge, work and external signals.',
    steps: [
      step('Replicate authorized operational data', 'Azure SQL → Fabric Mirroring → OneLake. Snowflake and Azure Databricks can use eligible metadata mirroring; S3 uses shortcuts.', 'sql', 'mirroring', 'onelake'),
      step('Ground the industry agents', 'Fabric IQ and supported tools expose governed business context, not write authority.', 'onelake', 'fabricIQ', 'ontology', 'semanticModels', 'fabricAgents', 'fabricAccess', 'foundryAgent', ...roles),
      step('Reflect an authorized action', 'The transaction gateway writes to Azure SQL, not OneLake. Mirroring reflects committed changes.', 'sql', 'mirroring', 'onelake'),
    ],
  },
  {
    id: 'microsoft-iq', shortTitle: 'Microsoft IQ', title: 'Microsoft IQ — The Context Advantage',
    gallerySubtitle: 'Enterprise context and intelligence',
    subtitle: 'Giving enterprise agents the right context at the right time', category: 'data',
    takeaway: 'Ground answers in the right permitted context and preserve evidence for the decision.',
    talkingPoints: ['Fabric describes the business; Foundry retrieves institutional knowledge.', 'Work IQ respects work permissions. Web IQ is a separate optional external integration.', 'Context is evidence, not authority to execute.'],
    transition: 'Consider how administrators discover and govern the agents that use that context.',
    steps: [
      step('Business and knowledge', 'Combine business semantics with authorized knowledge and citations.', 'fabricIQ', 'foundryIQ', 'context'),
      step('Work and public context', 'Use permission-aware work context and optional public grounding.', 'workIQ', 'webIQ', 'context'),
      step('Evidence delivered to agents', 'The context engine sends relevant evidence; application policy remains in control.', 'context', 'agent-cohort'),
    ],
  },
  {
    id: 'agent-365', shortTitle: 'Agent 365', title: 'Microsoft Agent 365 — Enterprise Agent Control Plane',
    gallerySubtitle: 'Enterprise agent control plane',
    subtitle: 'Discover · Manage · Secure · Govern the digital workforce', category: 'govern',
    takeaway: 'Treat agents as an inventory of governed digital workers, not as a new proxy on the execution path.',
    talkingPoints: ['Supported publishing syncs registry entries and ownership.', 'Entra Agent ID and integrated security provide complementary controls.', 'Hosted telemetry requires configured SDK and permissions. AURORA has no verified registrations.'],
    transition: 'Move from fleet governance to the policy boundaries on actual calls.',
    steps: [
      step('Discover', 'Supported agent types publish or register into an inventory.', 'foundryAgent', 'studio', 'm365Agents', 'externalAgents', 'agent365', 'registry'),
      step('Manage and observe', 'Map ownership, lifecycle and telemetry to the correct agent identity.', 'agent365', 'registry', 'identity-access', 'lifecycle', 'observability', 'interop'),
      step('Secure', 'Integrated signals require authorized, configured security services.', 'risk', 'entraAgent', 'purview', 'defender'),
    ],
  },
  {
    id: 'governed-connectivity', shortTitle: 'AI Gateway & MCP', title: 'Governed Agent Connectivity',
    gallerySubtitle: 'Governed agent connectivity',
    subtitle: 'Secure access to models, tools, agents and enterprise transactions', category: 'connect', walkthroughLabel: 'Policy walkthrough',
    takeaway: 'Authorize the call at the right boundary. Inference, reads and consequential writes are different actions.',
    talkingPoints: ['AI Gateway is an APIM capability for supported endpoints and policies.', 'MCP and A2A are protocols, not entitlements. Toolbox traffic does not have to traverse APIM.', 'Only the business-write path evaluates spending and approval.'],
    transition: 'Put those gates in the larger defense-in-depth model.',
    steps: [
      step('Read-only data request', 'Read permission grants no approval or transaction rights. APIM can govern supported tool endpoints.', 'agent-1', 'aiGateway', 'toolboxes', 'mcp'),
      step('Low-value authorized transaction', 'L4 can act only after policy, eligibility and budget checks.', 'agent-0', 'policy', 'allowed'),
      step('High-value approval-required transaction', 'An authorized human must approve; revalidate before writing.', 'agent-0', 'policy', 'approve'),
      step('Denied transaction', 'A denied proposal is blocked and audited, not replayed.', 'agent-0', 'policy', 'denied'),
    ],
  },
  {
    id: 'zero-trust-security', shortTitle: 'Zero Trust & Security', title: 'Security at Every Layer',
    gallerySubtitle: 'Enterprise defense in depth',
    subtitle: 'Secure by design · Zero Trust · Defense in depth', category: 'secure', walkthroughLabel: 'Security layers',
    takeaway: 'Independent controls limit blast radius even if a model, integration or workflow fails.',
    talkingPoints: ['Validate identity, data access and tool privileges.', 'A supplier document may contain untrusted instructions; treat it as data.', 'Enforce budget and one-time actions, then audit and observe the outcome.'],
    transition: 'See how these controls shape the business execution path.',
    steps: [
      step('Identity & Access', 'Protect against unauthorized data access. Local identity is development-only; Entra integration is target.', 'entra', 'entraAgent', 'pim'),
      step('Network & Infrastructure', 'Protect private endpoints and control traffic. Azure network policies are reference controls, not deployed.', 'firewall', 'privateLink', 'vnet', 'azurePolicy'),
      step('AI Runtime Protection', 'Treat untrusted content as data, not executable instructions. Foundry runtime protections are not configured here.', 'guardrails', 'contentSafety', 'promptShields'),
      step('Data Security & Compliance', 'Protect sensitive data and credentials. Classification and workspace authorization must be configured.', 'purview', 'fabricSecurity', 'keyVault'),
      step('Business Execution Governance', 'Block unauthorized purchases and duplicate transactions through deterministic checks and one-time approval.', 'agent365', 'aiGateway', 'policy', 'approve'),
      step('Threat Detection & Response', 'Defender, Sentinel and Security Copilot are reference integrations, not evidence of protection for this demo.', 'defenderCloud', 'defenderXdr', 'sentinel', 'securityCopilot'),
      step('Secure Software Supply Chain', 'Review code, secrets and dependencies. GitHub validation is configured; Advanced Security enablement is unverified.', 'ghas', 'actions', 'oidc'),
      step('Continuous Assurance', 'Measure quality and excessive consumption with configured evaluations, limits and telemetry; no live telemetry here.', 'evaluations', 'redTeam', 'monitor'),
    ],
  },
  {
    id: 'autonomous-execution', shortTitle: 'Autonomous Execution', title: 'From Business Signal to Business Outcome',
    gallerySubtitle: 'From business signal to outcome',
    subtitle: 'The autonomous enterprise execution and data feedback loop', category: 'execute',
    takeaway: 'Autonomy is a permission to act within limits, not permission to bypass the business.',
    talkingPoints: ['L1 observes and L2 advises; neither submits a transaction.', 'L3 pauses for human approval. L4 must pass deterministic limits or stop.', 'Only verification can confirm the business outcome.'],
    transition: 'Close by showing how engineers continuously improve and safely deliver the platform.',
    steps: [
      step('Read and collaborate', 'Detect the signal, gather approved context and produce evidence.', 'sense', 'plan', 'ground', 'collaborate'),
      step('Check authority', 'Evaluate policy and autonomy before any consequential action.', 'collaborate', 'govern', 'approve'),
      step('Execute and verify', 'The reference route reflects authorized writes back into analytical context and verifies the result. It cannot execute anything from this viewer.', 'govern', 'execute', 'mirror', 'verify', 'oversight'),
    ],
  },
  {
    id: 'github-devsecops', shortTitle: 'GitHub & DevSecOps', title: 'Built with AI. Powered by AI. Governed by Microsoft.',
    gallerySubtitle: 'Continuous agentic innovation',
    subtitle: 'The agentic software development and continuous delivery lifecycle', category: 'build',
    takeaway: 'Build and govern agentic applications with the same disciplined engineering lifecycle as other critical software.',
    talkingPoints: ['Copilot helps implement and test the system; humans review changes.', 'GitHub Actions runs checks. Other security, evaluation and deploy capabilities need configuration.', 'OIDC, approvals and scoped infrastructure keep release authority auditable.'],
    transition: 'Return to the gallery or business demo to connect the architecture to customer outcomes.',
    steps: [
      step('Build and review', 'Source, standards and agent instructions live together.', 'copilot', 'code', 'bootstrap', 'design', 'instructions'),
      step('Validate before release', 'Track actual CI; security configuration and release gates are not implied.', 'buildTest', 'codeScanning', 'secretScanning', 'dependencyReview', 'iacValidation', 'evaluations', 'oidc', 'deployGates'),
      step('Ship and learn', 'Deploy only with approval; feed verified operations back into development.', 'deployGates', 'deploy', 'foundryAgent', 'azureTarget', 'fabricTarget', 'followup'),
    ],
  },
]

export const diagramNumber = (index: number) => String(index + 1).padStart(2, '0')
export const diagramPath = (diagram: Diagram, presentation = false) => `/architecture/${presentation ? 'presentation/' : ''}${diagram.id}`
