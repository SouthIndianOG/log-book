import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { todayISO } from '../../lib/date'
import type { PlannedSurgery } from '../../lib/db/types'
import { isCallDue } from './plan'

export interface PlannedSurgeries {
  /** Waiting: calls due first, then oldest added first. */
  waiting: PlannedSurgery[]
  /** Booked: soonest surgery date first. */
  booked: PlannedSurgery[]
  /** Done and cancelled, newest first. */
  closed: PlannedSurgery[]
  all: PlannedSurgery[]
  callsDue: number
}

const EMPTY: PlannedSurgeries = { waiting: [], booked: [], closed: [], all: [], callsDue: 0 }

export function usePlannedSurgeries(): PlannedSurgeries {
  return (
    useLiveQuery(async () => {
      const all = await db.planned_surgeries.toArray()
      const today = todayISO()
      const due = (p: PlannedSurgery) => (isCallDue(p, today) ? 0 : 1)
      const waiting = all
        .filter((p) => p.status === 'waiting')
        .sort((a, b) => due(a) - due(b) || (a.created_at < b.created_at ? -1 : 1))
      const booked = all
        .filter((p) => p.status === 'booked')
        .sort((a, b) => ((a.surgery_date ?? '') < (b.surgery_date ?? '') ? -1 : 1))
      const closed = all
        .filter((p) => p.status === 'done' || p.status === 'cancelled')
        .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
      const callsDue = all.filter((p) => isCallDue(p, today)).length
      return { waiting, booked, closed, all, callsDue }
    }, []) ?? EMPTY
  )
}
