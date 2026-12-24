import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { todayISO } from '../../lib/date'
import { facilityKey, NO_FACILITY } from '../payments/statement'
import { opdTallies } from './tallies'
import { useOpdActionItems } from './useOpdActionItems'
import { OpdEntryForm } from './OpdEntryForm'
import { OpdActionItemsSheet } from './OpdActionItemsSheet'
import type { OpdEntry, OpdProcedureType } from '../../lib/db/types'

const TYPES: { type: OpdProcedureType; label: string; icon: string }[] = [
  { type: 'usg', label: 'USG', icon: '👶' },
  { type: 'mtp', label: 'MTP', icon: '💊' },
  { type: 'contraception', label: 'Contraception', icon: '🛡️' },
  { type: 'gdm', label: 'GDM', icon: '🩸' },
  { type: 'ectopic_hcg', label: 'Ectopic hCG', icon: '📉' },
  { type: 'other', label: 'Other', icon: '🩺' },
]

const TYPE_LABELS: Record<OpdProcedureType, string> = {
  usg: 'USG',
  mtp: 'MTP',
  contraception: 'Contraception',
  gdm: 'GDM',
  ectopic_hcg: 'Ectopic hCG',
  other: 'Other',
}

const PAGE_SIZE = 30

const LAST_USED_KEY = 'opd_last_used_type'

export function OpdHome({ userId }: { userId: string }) {
  const [lastUsed, setLastUsed] = useState<OpdProcedureType | null>(
    () => (localStorage.getItem(LAST_USED_KEY) as OpdProcedureType | null) ?? null,
  )
  const [activeType, setActiveType] = useState<OpdProcedureType | null>(null)
  const [prefill, setPrefill] = useState<{ patientName: string; procedureType: OpdProcedureType } | null>(null)
  const [showActionItems, setShowActionItems] = useState(false)
  const [editing, setEditing] = useState<OpdEntry | null>(null)
  const [facilityFilter, setFacilityFilter] = useState('')
  const [search, setSearch] = useState('')
  const [shown, setShown] = useState(PAGE_SIZE)

  const entries = useLiveQuery(() => db.opd_entries.where('user_id').equals(userId).toArray(), [userId])
  const today = todayISO()
  const tallies = useMemo(() => opdTallies(entries ?? [], today, facilityFilter), [entries, today, facilityFilter])
  const facilityOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const e of entries ?? []) map.set(facilityKey(e.facility), e.facility?.trim() || NO_FACILITY)
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]))
  }, [entries])
  const listed = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (entries ?? [])
      .filter((e) => (!facilityFilter || facilityKey(e.facility) === facilityFilter))
      .filter((e) => !q || e.patient_name.toLowerCase().includes(q) || (e.patient_ref ?? '').toLowerCase().includes(q))
      .sort((a, b) => (a.entry_date === b.entry_date ? (a.created_at < b.created_at ? 1 : -1) : a.entry_date < b.entry_date ? 1 : -1))
  }, [entries, facilityFilter, search])

  const actionItemsSummary = useOpdActionItems(userId)

  function handleSaved() {
    if (activeType) {
      localStorage.setItem(LAST_USED_KEY, activeType)
      setLastUsed(activeType)
    }
    setActiveType(null)
    setPrefill(null)
  }

  return (
    <div className="min-h-svh bg-white p-4">
      <h1 className="text-base font-medium text-neutral-900 mb-3">OPD Quick Log</h1>

      {actionItemsSummary && actionItemsSummary.totalCount > 0 && (
        <button
          type="button"
          onClick={() => setShowActionItems(true)}
          className="w-full mb-4 rounded-xl bg-amber-50 border border-amber-300 p-3 text-sm text-amber-900 text-left shadow-sm hover:bg-amber-100 transition-colors"
        >
          <div className="flex items-center justify-between font-semibold">
            <span className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600"></span>
              </span>
              OPD Action Items Due
            </span>
            <span className="bg-amber-200 text-amber-900 text-xs px-2 py-0.5 rounded-full font-bold">
              {actionItemsSummary.totalCount}
            </span>
          </div>
          <div className="flex gap-2 text-xs text-amber-800 mt-1.5">
            {actionItemsSummary.gdmCount > 0 && <span>GDM: {actionItemsSummary.gdmCount}</span>}
            {actionItemsSummary.ectopicCount > 0 && <span>Ectopic: {actionItemsSummary.ectopicCount}</span>}
            {actionItemsSummary.usgCount > 0 && <span>USG: {actionItemsSummary.usgCount}</span>}
            {actionItemsSummary.hpeCount > 0 && <span>HPE: {actionItemsSummary.hpeCount}</span>}
          </div>
        </button>
      )}

      <div className="grid grid-cols-2 gap-3">
        {TYPES.map(({ type, label, icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => setActiveType(type)}
            className={`rounded-2xl border p-5 flex flex-col items-center justify-center gap-2 transition-all ${
              lastUsed === type
                ? 'bg-neutral-900 text-white border-neutral-900 shadow-md ring-2 ring-neutral-900/20'
                : 'border-neutral-200 bg-neutral-50/50 text-neutral-800 hover:border-neutral-400'
            }`}
          >
            <span className="text-2xl">{icon}</span>
            <span className="text-sm font-semibold">{label}</span>
          </button>
        ))}
      </div>

      {/* Counts */}
      <section className="mt-6">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-neutral-900">Counts</h2>
          <select
            id="opd-facility-filter"
            name="facilityFilter"
            aria-label="Filter by facility"
            value={facilityFilter}
            onChange={(e) => {
              setFacilityFilter(e.target.value)
              setShown(PAGE_SIZE)
            }}
            className="rounded-lg border border-neutral-300 px-2 py-1 text-xs bg-white"
          >
            <option value="">All facilities</option>
            {facilityOptions.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="border border-neutral-200 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-neutral-100 text-neutral-700 font-semibold">
                <th className="px-3 py-1.5 text-left">Type</th>
                <th className="px-3 py-1.5 text-right">Today</th>
                <th className="px-3 py-1.5 text-right">This month</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {TYPES.map(({ type, label }) => (
                <tr key={type}>
                  <td className="px-3 py-1.5 text-neutral-800">{label}</td>
                  <td className="px-3 py-1.5 text-right">{tallies.today[type]}</td>
                  <td className="px-3 py-1.5 text-right">{tallies.month[type]}</td>
                </tr>
              ))}
              <tr className="bg-neutral-50 font-semibold text-neutral-900">
                <td className="px-3 py-1.5">Total</td>
                <td className="px-3 py-1.5 text-right">{tallies.todayTotal}</td>
                <td className="px-3 py-1.5 text-right">{tallies.monthTotal}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Past entries */}
      <section className="mt-6 pb-8">
        <h2 className="text-sm font-semibold text-neutral-900 mb-2">Past entries</h2>
        <input
          name="opdSearch"
          aria-label="Search OPD entries by patient"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setShown(PAGE_SIZE)
          }}
          placeholder="Search patient name or OPD no."
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm mb-2"
        />
        <ul className="border border-neutral-200 rounded-lg divide-y divide-neutral-100">
          {listed.slice(0, shown).map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => setEditing(e)}
                className="w-full text-left px-3 py-2 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm text-neutral-900 truncate">{e.patient_name}</p>
                  <p className="text-xs text-neutral-500 truncate">
                    {e.entry_date} · {TYPE_LABELS[e.procedure_type]}
                    {e.facility ? ` · ${e.facility}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0 text-[11px]">
                  {e.hpe_status === 'pending' && <p className="text-amber-700">HPE pending</p>}
                  {e.fee != null && (
                    <p className={e.fee_status === 'paid' ? 'text-green-700' : 'text-amber-700'}>
                      ₹{e.fee_status === 'paid' ? (e.fee_paid_amount ?? e.fee) : e.fee} {e.fee_status === 'paid' ? 'paid' : 'due'}
                    </p>
                  )}
                </div>
              </button>
            </li>
          ))}
          {entries && listed.length === 0 && (
            <li className="px-3 py-6 text-sm text-neutral-500 text-center">No OPD entries found.</li>
          )}
        </ul>
        {listed.length > shown && (
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE_SIZE)}
            className="mt-2 w-full text-xs text-neutral-600 underline"
          >
            Show more ({listed.length - shown} left)
          </button>
        )}
      </section>

      {editing && (
        <OpdEntryForm
          userId={userId}
          entry={editing}
          procedureType={editing.procedure_type}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}

      {activeType && (
        <OpdEntryForm
          userId={userId}
          procedureType={activeType}
          initialPatientName={prefill?.patientName}
          onClose={() => {
            setActiveType(null)
            setPrefill(null)
          }}
          onSaved={handleSaved}
        />
      )}

      {showActionItems && actionItemsSummary && (
        <OpdActionItemsSheet
          summary={actionItemsSummary}
          onClose={() => setShowActionItems(false)}
          onSelectOpdPatient={(patientName, procedureType) => {
            setPrefill({ patientName, procedureType: procedureType as OpdProcedureType })
            setActiveType(procedureType as OpdProcedureType)
            setShowActionItems(false)
          }}
        />
      )}
    </div>
  )
}
