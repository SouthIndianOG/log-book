import { useState } from 'react'
import { useSyncStatus } from '../lib/sync/useSyncStatus'
import { syncNow } from '../lib/sync'

/**
 * Small, non-blocking sync indicator: green = everything synced, grey =
 * waiting to sync, red = the server rejected something (tap for the error).
 */
export function SyncDot() {
  const { pending, failed, lastError } = useSyncStatus()
  const [open, setOpen] = useState(false)

  const colour = failed > 0 ? 'bg-red-500' : pending > 0 ? 'bg-neutral-400' : 'bg-green-500'
  const label =
    failed > 0
      ? `${failed} not syncing`
      : pending > 0
        ? `${pending} waiting to sync`
        : 'All synced'

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        aria-label={`Sync status: ${label}`}
        onClick={() => setOpen((v) => !v)}
        className="px-3 py-3 flex items-center"
      >
        <span className={`block w-2.5 h-2.5 rounded-full ${colour}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 w-64 rounded-lg border border-neutral-200 bg-white p-3 shadow-lg text-xs text-neutral-700">
          <p className="font-medium text-neutral-900">{label}</p>
          {lastError && <p className="mt-1 break-words text-red-700">{lastError}</p>}
          <button
            type="button"
            onClick={() => {
              void syncNow()
              setOpen(false)
            }}
            className="mt-2 underline text-neutral-600"
          >
            Sync now
          </button>
        </div>
      )}
    </div>
  )
}
