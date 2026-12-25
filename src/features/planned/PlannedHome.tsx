import { useState } from 'react'
import type { PlannedSurgery } from '../../lib/db/types'
import { todayISO } from '../../lib/date'
import { BookDaySheet } from './BookDaySheet'
import { PlannedPatientSheet } from './PlannedPatientSheet'
import { SurgeryCalendar } from './SurgeryCalendar'
import { formatDateIN, isCallDue, isWorkupComplete, STATUS_LABEL } from './plan'
import { usePlannedSurgeries } from './usePlannedSurgeries'

type View = 'waiting' | 'booked' | 'calendar' | 'closed'

type SheetState =
  | { type: 'patient'; patient?: PlannedSurgery }
  | { type: 'book'; date?: string }
  | null

function PatientRow({ p, onOpen }: { p: PlannedSurgery; onOpen: () => void }) {
  const today = todayISO()
  const callDue = isCallDue(p, today)
  const ready = isWorkupComplete(p)
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="w-full text-left px-4 py-3 border-b border-neutral-100 flex items-center justify-between gap-3"
      >
        <div className="min-w-0">
          <p className="text-neutral-900 truncate">
            {p.patient_name}
            <span className="text-neutral-500"> — {p.procedure || p.diagnosis || ''}</span>
          </p>
          <p className="text-sm text-neutral-500 truncate">
            {[
              p.status === 'booked' && p.surgery_date ? formatDateIN(p.surgery_date) : null,
              p.facility,
              p.cost != null ? `₹${p.cost.toLocaleString('en-IN')}` : null,
              p.next_call_date && !callDue && (p.status === 'waiting' || p.status === 'booked')
                ? `call ${formatDateIN(p.next_call_date)}`
                : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <span
          className={`text-xs px-2 py-1 rounded-full shrink-0 ${
            callDue
              ? 'bg-amber-100 text-amber-800'
              : p.status === 'done' || p.status === 'cancelled'
                ? 'bg-neutral-100 text-neutral-600'
                : ready
                  ? 'bg-green-100 text-green-700'
                  : 'bg-neutral-100 text-neutral-600'
          }`}
        >
          {callDue
            ? 'call due'
            : p.status === 'done' || p.status === 'cancelled'
              ? STATUS_LABEL[p.status]
              : ready
                ? 'ready'
                : 'workup pending'}
        </span>
      </button>
    </li>
  )
}

/** Mode 3: elective surgery waitlist, surgery days and follow-up calls. */
export function PlannedHome({ userId }: { userId: string }) {
  const { waiting, booked, closed, all, callsDue } = usePlannedSurgeries()
  const [view, setView] = useState<View>('waiting')
  const [sheet, setSheet] = useState<SheetState>(null)
  const list = view === 'waiting' ? waiting : view === 'booked' ? booked : closed

  return (
    <div className="min-h-svh bg-white pb-24">
      <header className="border-b border-neutral-200 px-4 py-3">
        <h1 className="text-base font-medium text-neutral-900">Planned surgeries</h1>
        <p className="text-sm text-neutral-500">
          {waiting.length} waiting · {booked.length} booked
          {callsDue > 0 ? ` · ${callsDue} call${callsDue === 1 ? '' : 's'} due` : ''}
        </p>
      </header>

      <div className="flex border-b border-neutral-200">
        {(
          [
            ['waiting', `Waiting (${waiting.length})`],
            ['booked', `Booked (${booked.length})`],
            ['calendar', 'Calendar'],
            ['closed', 'Done'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={`flex-1 py-2 text-xs font-medium border-b-2 ${
              view === id ? 'text-neutral-900 border-neutral-900' : 'text-neutral-400 border-transparent'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'calendar' ? (
        <SurgeryCalendar
          patients={all}
          onOpen={(patient) => setSheet({ type: 'patient', patient })}
          onBook={(date) => setSheet({ type: 'book', date })}
        />
      ) : (
        <ul>
          {list.map((p) => (
            <PatientRow key={p.id} p={p} onOpen={() => setSheet({ type: 'patient', patient: p })} />
          ))}
          {list.length === 0 && (
            <p className="text-sm text-neutral-500 px-4 py-8 text-center">
              {view === 'waiting'
                ? 'Nobody is waiting for surgery.'
                : view === 'booked'
                  ? 'No surgery days booked.'
                  : 'No operated or cancelled patients yet.'}
            </p>
          )}
        </ul>
      )}

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-neutral-200 px-4 py-3 flex gap-3">
        <button
          type="button"
          onClick={() => setSheet({ type: 'book' })}
          className="flex-1 rounded-lg border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700"
        >
          Book surgery day
        </button>
        <button
          type="button"
          onClick={() => setSheet({ type: 'patient' })}
          className="flex-1 rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white"
        >
          + Add patient
        </button>
      </div>

      {sheet?.type === 'patient' && (
        <PlannedPatientSheet userId={userId} patient={sheet.patient} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'book' && (
        <BookDaySheet waiting={waiting} initialDate={sheet.date} onClose={() => setSheet(null)} />
      )}
    </div>
  )
}
