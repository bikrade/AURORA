export const maximumAutomaticReads = 12

export function boundedReadInterval(query: { state: { dataUpdateCount: number; errorUpdateCount: number } }): number | false {
  return query.state.errorUpdateCount > 0 || query.state.dataUpdateCount >= maximumAutomaticReads ? false : 5000
}
