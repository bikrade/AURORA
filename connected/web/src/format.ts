const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
const dates = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })

export const money = (serverCents: number) => dollars.format(serverCents / 100)

export function receiptLabels({ action, buffer }: { action: 'purchase' | 'mitigation'; buffer: 'stock' | 'capacity' }) {
  if (action === 'mitigation') return { button: 'Confirm recovery check', title: 'Record the recovery check?', order: 'Response order' }
  if (buffer === 'capacity') return { button: 'Confirm capacity activation', title: 'Record capacity activation?', order: 'Capacity order' }
  return { button: 'Confirm goods received', title: 'Record goods received?', order: 'Purchase order' }
}
export const label = (value: string) => value.replaceAll('_', ' ').replaceAll('-', ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase())
export function date(value: string): string {
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`
  return `${dates.format(new Date(zoned))} UTC`
}
