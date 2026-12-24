import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { postOpDay, todayISO } from '../../lib/date'
import type { Case, CaseEntry } from '../../lib/db/types'

export interface ActiveCaseRow {
  case: Case
  lastEntry: CaseEntry | null
  lastLoggedAt: string | null
  postOpDay: number | null
  hasEntryToday: boolean
  flagged: boolean
}

// Staleness sort: oldest last-logged-at first (never-logged cases fall
// back to admit_date so a same-day admission isn't treated as infinitely
// stale). "Zero-entries-today sorts above logged-today" falls out of this
// automatically — an unlogged-today case's lastLoggedAt is always older.
export function useActiveCases(): ActiveCaseRow[] | undefined {
  return useLiveQuery(async () => {
    const cases = await db.cases.where('status').equals('active').toArray()
    const today = todayISO()

    const rows: ActiveCaseRow[] = await Promise.all(
      cases.map(async (c) => {
        const entries = await db.case_entries.where('case_id').equals(c.id).sortBy('logged_at')
        const lastEntry = entries.length > 0 ? entries[entries.length - 1] : null
        const lastLoggedAt = lastEntry?.logged_at ?? null
        // Derived from dates rather than the stored post_op_day, which older
        // entries saved counting surgery day as POD 0.
        const pod = postOpDay(c.admit_date, lastEntry?.entry_date ?? today)
        const hasEntryToday = entries.some((e) => e.entry_date === today)
        const flagged = Boolean(lastEntry?.complication_type)
        return { case: c, lastEntry, lastLoggedAt, postOpDay: pod, hasEntryToday, flagged }
      }),
    )

    rows.sort((a, b) => {
      const aTime = new Date(a.lastLoggedAt ?? a.case.admit_date).getTime()
      const bTime = new Date(b.lastLoggedAt ?? b.case.admit_date).getTime()
      return aTime - bTime
    })

    return rows
  }, [])
}
