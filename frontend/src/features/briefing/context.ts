export const briefingActs = ['1', '2', '3', '4', '5', '6'] as const
export type BriefingAct = (typeof briefingActs)[number]
export type BriefingProgress = { act: BriefingAct; incidentId?: string }

export function readBriefingAct(value: unknown): BriefingAct | undefined {
  return briefingActs.find((act) => act === value)
}

export function briefingPath(act?: BriefingAct): string {
  return act ? `/briefing?act=${act}` : '/briefing'
}
