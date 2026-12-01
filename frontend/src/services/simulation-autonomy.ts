import { money } from '../lib/format'

export const autonomousPurchaseLimitCents = 500000

export const simulationAutonomyLevels = {
  L1: {
    name: 'Observe',
    boundary: 'Read only. No recommendation, approval or purchase.',
    example: 'Monitor inventory and recent sales.',
  },
  L2: {
    name: 'Recommend',
    boundary: 'Suggest a response. Do not request approval or buy.',
    example: 'Recommend an alternative supplier.',
  },
  L3: {
    name: 'Act with approval',
    boundary: 'Always pause for a human decision before placing an order.',
    example: 'Place a high-value order after executive approval.',
  },
  L4: {
    name: 'Act autonomously within limits',
    boundary: `Buy without a human decision only up to ${money(autonomousPurchaseLimitCents)} and within budget.`,
    example: 'Replenish low-value inventory.',
  },
}

export type SimulationAutonomyLevel = keyof typeof simulationAutonomyLevels
export const defaultSimulationAutonomyLevel: SimulationAutonomyLevel = 'L3'

export function isSimulationAutonomyLevel(value: unknown): value is SimulationAutonomyLevel {
  return typeof value === 'string' && Object.hasOwn(simulationAutonomyLevels, value)
}

export const simulationAutonomyIds = Object.keys(simulationAutonomyLevels).filter(isSimulationAutonomyLevel)

export function simulationAutonomyLabel(level: SimulationAutonomyLevel): string {
  return `${level} · ${simulationAutonomyLevels[level].name}`
}
