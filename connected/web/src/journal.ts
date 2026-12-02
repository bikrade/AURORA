import { identifier, object, text, uuid } from './contracts/validate'

export interface CommandReference {
  id: string
  kind: 'start' | 'decision' | 'receipt'
  reference: string
  event_id: string | null
  target_status: string | null
  phase: 'pending' | 'uncertain'
}

const key = 'aurora.connected.command-reference.v1'

export function readCommandReference(): CommandReference | null {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const value = object(JSON.parse(raw))
    if (!['start', 'decision', 'receipt'].includes(String(value.kind))) throw new Error('Invalid command reference.')
    return {
      id: uuid(value.id), kind: value.kind as CommandReference['kind'], reference: identifier(value.reference),
      event_id: value.event_id === null ? null : uuid(value.event_id),
      target_status: value.target_status === null ? null : text(value.target_status, 80),
      phase: 'uncertain',
    }
  } catch {
    return {
      id: '00000000-0000-0000-0000-000000000000', kind: 'start', reference: 'unreadable-session-reference',
      event_id: null, target_status: null, phase: 'uncertain',
    }
  }
}

export function saveCommandReference(value: CommandReference | null): boolean {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
    return true
  } catch { return false }
}
