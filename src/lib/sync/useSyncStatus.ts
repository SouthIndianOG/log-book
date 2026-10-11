import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/schema'

export interface SyncStatus {
  pending: number
  /** Queue items the server rejected (they keep retrying but have an error). */
  failed: number
  lastError: string | null
}

/** Live view of the outbox, for the small sync dot in the nav. */
export function useSyncStatus(): SyncStatus {
  return (
    useLiveQuery(async () => {
      const items = await db.sync_queue.toArray()
      const failedItems = items.filter((i) => i.attempts > 0 && i.lastError)
      return {
        pending: items.length,
        failed: failedItems.length,
        lastError: failedItems.length > 0 ? (failedItems[failedItems.length - 1].lastError ?? null) : null,
      }
    }, []) ?? { pending: 0, failed: 0, lastError: null }
  )
}
