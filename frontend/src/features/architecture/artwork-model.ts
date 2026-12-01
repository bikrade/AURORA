import { Activity, Bot, Cloud, Code2, Database, Link2, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { getService } from './services'
import type { Category, IconKind, Node } from './types'

const assets = import.meta.glob<string>('./icons/*.svg', { query: '?inline', import: 'default', eager: true })
const icons: Record<IconKind, LucideIcon> = { code: Code2, cloud: Cloud, agent: Bot, data: Database, shield: ShieldCheck, link: Link2, work: Users, observe: Activity }
const categoryIcons: Record<Category, IconKind> = { build: 'code', experience: 'work', govern: 'shield', reason: 'agent', connect: 'link', data: 'data', execute: 'cloud', secure: 'shield' }

export function serviceIcon(node: Node) {
  const service = getService(node.service)
  return { src: service.asset && assets[`./icons/${service.asset}`], Icon: icons[service.icon ?? categoryIcons[service.category]] }
}
