import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { db } from '../../lib/db/schema'
import { updateRecord } from '../../lib/sync/outbox'
import { canonicalProcedure, getAutocompleteProcedures } from '../../lib/db/autocomplete'
import { listProcedureVariants } from './serials'

/**
 * Clean-up tool: tick the procedure spellings that mean the same thing, pick
 * one name, and every matching case is rewritten to it.
 */
export function MergeProceduresSheet({ userId, onClose }: { userId: string; onClose: () => void }) {
  const cases = useLiveQuery(() => db.cases.where('user_id').equals(userId).toArray(), [userId])
  const variants = useMemo(() => listProcedureVariants(cases ?? []), [cases])
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [target, setTarget] = useState('')
  const [saving, setSaving] = useState(false)

  const q = query.trim().toLowerCase()
  const shown = q ? variants.filter((v) => v.key.includes(q)) : variants
  const chosen = variants.filter((v) => selected.has(v.key))
  const caseCount = chosen.reduce((n, v) => n + v.count, 0)

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function handleMerge() {
    const name = canonicalProcedure(target)
    if (!name || chosen.length === 0) return
    if (!window.confirm(`Rename ${caseCount} case(s) to "${name}"?`)) return
    setSaving(true)
    for (const v of chosen) {
      for (const id of v.ids) await updateRecord('cases', id, { procedure: name })
    }
    setSaving(false)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900">Clean up procedure names</h2>
      <p className="text-xs text-neutral-500 mb-3">
        Tick the spellings that mean the same procedure, choose the one name to keep, then merge.
      </p>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        name="procedureSearch"
        aria-label="Search procedure names"
        placeholder="Search, e.g. lscs"
        className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm mb-2"
      />
      <div className="flex justify-between text-xs mb-1">
        <button
          type="button"
          onClick={() => setSelected((prev) => new Set([...prev, ...shown.map((v) => v.key)]))}
          className="text-neutral-600 underline"
        >
          Select all shown
        </button>
        <button type="button" onClick={() => setSelected(new Set())} className="text-neutral-600 underline">
          Clear selection
        </button>
      </div>

      <ul className="max-h-56 overflow-y-auto border border-neutral-200 rounded-lg divide-y divide-neutral-100 mb-3">
        {shown.map((v) => (
          <li key={v.key}>
            <label className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                name={`variant-${v.key}`}
                checked={selected.has(v.key)}
                onChange={() => toggle(v.key)}
              />
              <span className="flex-1 truncate text-neutral-900">{v.label}</span>
              <span className="text-xs text-neutral-500">{v.count}</span>
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="px-3 py-4 text-sm text-neutral-500 text-center">No procedures found.</li>}
      </ul>

      <Autocomplete
        id="merge-target"
        label="Rename them all to"
        placeholder="e.g. LSCS"
        loadSuggestions={getAutocompleteProcedures}
        value={target}
        onChange={setTarget}
      />

      <button
        type="button"
        onClick={() => void handleMerge()}
        disabled={saving || chosen.length === 0 || !target.trim()}
        className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50 mt-4"
      >
        {saving ? 'Merging…' : chosen.length > 0 ? `Merge ${caseCount} case(s)` : 'Merge'}
      </button>
    </BottomSheet>
  )
}
