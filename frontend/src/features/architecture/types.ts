import type { ServiceId } from './services'

export type Category = 'build' | 'experience' | 'govern' | 'reason' | 'connect' | 'data' | 'execute' | 'secure'
export type ProductMaturity = 'Generally available' | 'Preview' | 'Announced' | 'Availability not verified' | 'Capability / concept'
export type ImplementationStatus = 'Local implementation' | 'Browser simulation' | 'Connected backend' | 'Verified Azure deployment' | 'Planned integration' | 'Reference capability'
export type IconKind = 'code' | 'cloud' | 'agent' | 'data' | 'shield' | 'link' | 'work' | 'observe'

export interface Service {
  name: string
  subtext: string
  category: Category
  value: string
  docs: string
  maturity: ProductMaturity
  status: ImplementationStatus
  icon?: IconKind
  asset?: string
  capabilities?: readonly string[]
  related?: readonly string[]
  caveat?: string
}

export interface Node {
  id: string
  service: ServiceId
  label: string
  subtext: string
  bullets: string[]
}

export interface WalkthroughStep {
  title: string
  message: string
  nodes: readonly string[]
}

export interface Diagram {
  id: string
  shortTitle: string
  gallerySubtitle: string
  title: string
  subtitle: string
  category: Category
  takeaway: string
  talkingPoints: readonly [string, string, string]
  transition: string
  steps: readonly WalkthroughStep[]
  walkthroughLabel?: string
  featured?: { category: string; action: string }
}
