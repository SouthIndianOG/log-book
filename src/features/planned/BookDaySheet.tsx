import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { updateRecord } from '../../lib/sync/outbox'
import { getAutocompleteFacilities, normaliseFacility } from '../../lib/db/autocomplete'
import type { PlannedSurgery } from '../../lib/db/types'
import { DEFAULT_FACILITY, rememberFacility } from '../cases/caseDetails'
import { pendingWorkup } from './plan'

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'

/** Make a surgery day (any date + hospital) and book waiting patients onto it. */
export function BookDaySheet({
  waiting,
  initialDate = '',
  onClose,
}: {
  waiting: PlannedSurgery[]
  initialDate?: string
  onClose: () => void
}) {
  const [date, setDate] = useState(initialDate)
  const [facility, setFacility] = useState(DEFAULT_FACILITY)
  const [picked, setPicked] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  function toggle(id: string) {
    setPicked((list) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]))
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const hospital = normaliseFacility(facility)
    rememberFacility(hospital)
    for (const id of picked) {
      await updateRecord('planned_surgeries', id, { status: 'booked', surgery_date: date, facility: hospital || null })
    }
    setSaving(false)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-4">Book a surgery day</h2>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="book-date" className="block text-sm text-neutral-600 mb-1">
              Surgery date
            </label>
            <input
              id="book-date"
              name="date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <Autocomplete
            id="book-facility"
            label="Hospital"
            placeholder="e.g. GH Hadagali"
            loadSuggestions={getAutocompleteFacilities}
            value={facility}
            onChange={setFacility}
          />
        </div>

        <div>
          <span className="block text-sm text-neutral-600 mb-1">Patients waiting ({waiting.length})</span>
          <ul className="border border-neutral-200 rounded-lg divide-y divide-neutral-100">
            {waiting.map((p) => {
              const pending = pendingWorkup(p)
              return (
                <li key={p.id}>
                  <label className="flex items-start gap-3 px-3 py-2">
                    <input
                      type="checkbox"
                      checked={picked.includes(p.id)}
                      onChange={() => toggle(p.id)}
                      className="mt-1 h-4 w-4"
                    />
                    <span className="min-w-0">
                      <span className="block text-neutral-900 truncate">
                        {p.patient_name}
                        <span className="text-neutral-500"> — {p.procedure || p.diagnosis || ''}</span>
                      </span>
                      <span className={`block text-xs ${pending.length ? 'text-amber-700' : 'text-green-700'}`}>
                        {pending.length ? `Workup pending: ${pending.join(', ')}` : 'Workup complete'}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
            {waiting.length === 0 && <li className="px-3 py-4 text-sm text-neutral-500 text-center">Nobody is waiting.</li>}
          </ul>
        </div>

        <button
          type="submit"
          disabled={saving || !date || picked.length === 0}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50"
        >
          {saving ? 'Booking…' : `Book ${picked.length || ''} patient${picked.length === 1 ? '' : 's'}`}
        </button>
      </form>
    </BottomSheet>
  )
}
