/** YYYY-MM-DD of a Date in the device's local timezone (IST on the phone), not UTC. */
export function localDateISO(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function todayISO(): string {
  return localDateISO(new Date())
}

export function addDaysISO(baseISODate: string, days: number): string {
  const date = new Date(baseISODate + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function daysBetween(fromISODate: string, toISODate: string): number {
  const from = new Date(fromISODate + 'T00:00:00Z').getTime()
  const to = new Date(toISODate + 'T00:00:00Z').getTime()
  return Math.round((to - from) / 86_400_000)
}

/**
 * Post-operative day, counting the day of surgery as POD 1 (there is no POD 0).
 * Surgery on the 1st → the 1st is POD 1, the 5th is POD 5.
 */
export function postOpDay(surgeryISODate: string, onISODate: string): number {
  return daysBetween(surgeryISODate, onISODate) + 1
}

export function formatRelativeTime(isoTimestamp: string | undefined): string {
  if (!isoTimestamp) return 'never'
  const diffMs = Date.now() - new Date(isoTimestamp).getTime()
  const hours = Math.floor(diffMs / 3_600_000)
  if (hours < 1) return 'just now'
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}
