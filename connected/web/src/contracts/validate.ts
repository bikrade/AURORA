export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid response object.')
  return value as Record<string, unknown>
}

export function text(value: unknown, maximum = 500): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > maximum || Array.from(value).some((character) => {
    const code = character.charCodeAt(0)
    return (code < 32 && ![9, 10, 13].includes(code)) || code === 127
  })) {
    throw new Error('Invalid response text.')
  }
  return value
}

export function integer(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid response number.')
  return value
}

export function boolean(value: unknown): boolean {
  if (typeof value !== 'boolean') throw new Error('Invalid response boolean.')
  return value
}

export function list<T>(value: unknown, parse: (item: unknown) => T, maximum = 500): T[] {
  if (!Array.isArray(value) || value.length > maximum) throw new Error('Invalid response list.')
  return value.map(parse)
}

export function match(value: unknown, pattern: RegExp, maximum = 500): string {
  const parsed = text(value, maximum)
  if (/[\r\n\t]/.test(parsed) || !pattern.test(parsed)) throw new Error('Invalid response identifier.')
  return parsed
}

export const identifier = (value: unknown) => match(value, /^[A-Za-z0-9][A-Za-z0-9_-]*$/, 128)
export const commit = (value: unknown) => match(value, /^[a-f0-9]{40}$/, 40)
export const uuid = (value: unknown) => match(value, /^[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$/, 36)
export const revision = (value: unknown) => match(value, /^[a-z][a-z0-9-]*--[a-z0-9][a-z0-9-]*$/, 100)
export const sourceRef = (value: unknown) => match(value, /^refs\/(?:heads\/|tags\/|pull\/[1-9][0-9]*\/)(?!.*(?:\.\.|\/\/))[A-Za-z0-9_./-]+$/, 200)

export function timestamp(value: unknown, requireZone = false): string {
  const result = text(value, 40)
  const pattern = requireZone
    ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/
    : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})?$/
  if (!pattern.test(result) || !Number.isFinite(Date.parse(result))) throw new Error('Invalid response timestamp.')
  return result
}
