import { supabase } from '../supabase/client'
import { db } from '../db/schema'
import type { SyncQueueItem } from '../db/types'

// Local-only fields that exist in Dexie but have no matching Postgres
// column — stripped before upserting to Supabase.
const LOCAL_ONLY_FIELDS: Partial<Record<string, string[]>> = {
  attachments: ['localBlob', 'uploadStatus'],
}

function remotePayload(item: SyncQueueItem): Record<string, unknown> | undefined {
  if (!item.payload) return undefined
  const strip = LOCAL_ONLY_FIELDS[item.table]
  if (!strip || strip.length === 0) return item.payload
  const clone = { ...item.payload }
  for (const key of strip) delete clone[key]
  return clone
}

async function applyItem(item: SyncQueueItem) {
  if (item.operation === 'delete') {
    const { error } = await supabase.from(item.table).delete().eq('id', item.recordId)
    if (error) throw error
    return
  }
  const payload = remotePayload(item)
  if (!payload) throw new Error(`sync_queue item ${item.id} (${item.operation}) has no payload`)
  const { error } = await supabase.from(item.table).upsert(payload)
  if (error) throw error
}

let draining = false

// Supabase/PostgREST rejections carry a `code`; a dropped connection or
// offline fetch does not. Only the latter should stop the whole drain.
function isServerRejection(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return typeof code === 'string' && code.length > 0
}

export async function drainQueue(): Promise<void> {
  if (draining) return
  draining = true
  try {
    let lastSeenId = 0
    for (;;) {
      const items = await db.sync_queue.where('id').above(lastSeenId).sortBy('id')
      if (items.length === 0) break

      // Records whose write was rejected this pass. Later writes to the same
      // record are held back to keep their order, but writes to other records
      // keep flowing — one bad row must not freeze the whole queue.
      const blocked = new Set<string>()
      let offline = false

      for (const item of items) {
        lastSeenId = item.id!
        const key = `${item.table}:${item.recordId}`
        if (blocked.has(key)) continue
        try {
          await applyItem(item)
          await db.sync_queue.delete(item.id!)
        } catch (err) {
          await db.sync_queue.update(item.id!, {
            attempts: item.attempts + 1,
            lastError: err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? err),
          })
          if (!isServerRejection(err)) {
            offline = true
            break
          }
          blocked.add(key)
        }
      }
      if (offline) break
    }
  } finally {
    draining = false
  }
}
