import { useState } from 'react'
import { todayISO } from '../../lib/date'
import type { PlannedSurgery } from '../../lib/db/types'
import { formatDateIN, groupBySurgeryDate, monthGrid, pendingWorkup, sumCost } from './plan'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Month view of surgery days; tap a day to see where and who, with workup and cost. */
export function SurgeryCalendar({
  patients,
  onOpen,
  onBook,
}: {
  patients: PlannedSurgery[]
  onOpen: (p: PlannedSurgery) => void
  onBook: (date: string) => void
}) {
  const today = todayISO()
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const [month, setMonth] = useState(Number(today.slice(5, 7)))
  const [selected, setSelected] = useState<string | null>(null)
  const byDate = groupBySurgeryDate(patients)
  const dayList = selected ? (byDate.get(selected) ?? []) : []

  function shift(by: number) {
    const m = month - 1 + by
    setYear(year + Math.floor(m / 12))
    setMonth(((m % 12) + 12) % 12 + 1)
    setSelected(null)
  }

  const monthName = new Date(Date.UTC(year, month - 1, 1)).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

  // Hospitals on the selected day, in order, each with its patients
  const byHospital = new Map<string, PlannedSurgery[]>()
  for (const p of dayList) {
    const key = p.facility || 'Hospital not set'
    byHospital.set(key, [...(byHospital.get(key) ?? []), p])
  }

  return (
    <div>
      <div className="flex items-center justify-between px-4 py-2">
        <button type="button" onClick={() => shift(-1)} className="px-3 py-1 text-neutral-600" aria-label="Previous month">
          ‹
        </button>
        <span className="text-sm font-medium text-neutral-900">{monthName}</span>
        <button type="button" onClick={() => shift(1)} className="px-3 py-1 text-neutral-600" aria-label="Next month">
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 px-2 text-center text-[11px] text-neutral-400">
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="px-2 pb-2">
        {monthGrid(year, month).map((week, i) => (
          <div key={i} className="grid grid-cols-7 gap-1 mt-1">
            {week.map((date, j) => {
              if (!date) return <span key={j} />
              const count = byDate.get(date)?.length ?? 0
              return (
                <button
                  key={date}
                  type="button"
                  onClick={() => setSelected(date)}
                  className={`h-11 rounded-lg text-sm flex flex-col items-center justify-center border ${
                    selected === date
                      ? 'border-neutral-900'
                      : date === today
                        ? 'border-neutral-300'
                        : 'border-transparent'
                  } ${count ? 'bg-blue-50 text-blue-900 font-medium' : 'text-neutral-700'}`}
                >
                  {Number(date.slice(8))}
                  {count > 0 && <span className="text-[10px] leading-none">{count} pt</span>}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {selected && (
        <div className="border-t border-neutral-200 px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-neutral-900">
              {formatDateIN(selected)}
              {dayList.length > 0 && (
                <span className="text-neutral-500 font-normal">
                  {' '}
                  · {dayList.length} patient{dayList.length === 1 ? '' : 's'} · ₹{sumCost(dayList).toLocaleString('en-IN')}
                </span>
              )}
            </p>
            {selected >= today && (
              <button
                type="button"
                onClick={() => onBook(selected)}
                className="text-xs px-3 py-1 rounded-full border border-neutral-300 text-neutral-600"
              >
                Book patients
              </button>
            )}
          </div>
          {dayList.length === 0 && <p className="text-sm text-neutral-500">No surgery booked on this day.</p>}
          {Array.from(byHospital.entries()).map(([hospital, list]) => (
            <div key={hospital} className="mb-3">
              <p className="text-xs font-bold uppercase text-neutral-400 mb-1">{hospital}</p>
              <ul className="divide-y divide-neutral-100">
                {list.map((p) => {
                  const pending = pendingWorkup(p)
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => onOpen(p)} className="w-full text-left py-2">
                        <p className="text-neutral-900 truncate">
                          {p.patient_name}
                          {p.patient_age != null ? `, ${p.patient_age}` : ''}
                          <span className="text-neutral-500"> — {p.procedure || p.diagnosis || ''}</span>
                        </p>
                        <p className="text-xs text-neutral-500 truncate">
                          {[
                            p.diagnosis && p.procedure ? p.diagnosis : null,
                            p.cost != null ? `₹${p.cost.toLocaleString('en-IN')}` : null,
                            p.patient_phone,
                            p.status === 'done' ? 'operated ✓' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className={`text-xs ${pending.length ? 'text-amber-700' : 'text-green-700'}`}>
                          {pending.length ? `Workup pending: ${pending.join(', ')}` : 'Workup complete'}
                        </p>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
