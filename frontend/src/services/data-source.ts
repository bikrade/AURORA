export type DataMode = 'simulation' | 'connected'

let activeMode: DataMode = 'simulation'

export function getDataMode(): DataMode {
  return activeMode
}

export function setDataMode(mode: DataMode): void {
  activeMode = mode
}

export function reportConnectionFailure(message: string): void {
  window.dispatchEvent(new CustomEvent('aurora:connection-failed', { detail: message }))
}
