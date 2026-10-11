import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { updateRecord } from '../../lib/sync/outbox'
import { todayISO } from '../../lib/date'
import type { HospitalVisit } from '../../lib/db/types'
import { BottomSheet } from '../../components/BottomSheet'
import { downloadCsv } from '../export/csv'
import {
  buildLines,
  formatRupees,
  monthlyStatements,
  statementToCsv,
  type FacilityStatement,
  type PaymentLine,
} from './statement'
import { VisitSheet } from './VisitSheet'

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return d.toISOString().slice(0, 7)
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

async function setLinePaid(line: PaymentLine, paid: boolean, paidDate: string) {
  if (line.source === 'visit') {
    await updateRecord('hospital_visits', line.id, {
      payment_status: paid ? 'paid' : 'unpaid',
      paid_date: paid ? paidDate : null,
    })
  } else if (line.source === 'opd_log') {
    await updateRecord('opd_entries', line.id, {
      fee_status: paid ? 'paid' : 'unpaid',
      fee_paid_date: paid ? paidDate : null,
    })
  } else {
    await updateRecord('cases', line.id, {
      fee_status: paid ? 'paid' : 'unpaid',
      fee_paid_date: paid ? paidDate : null,
    })
  }
}

type SheetState =
  | { type: 'add' }
  | { type: 'edit-visit'; visit: HospitalVisit }
  | { type: 'linked-line'; line: PaymentLine }
  | null

export function PaymentsHome({ userId }: { userId: string }) {
  const [month, setMonth] = useState(() => todayISO().slice(0, 7))
  const [expanded, setExpanded] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetState>(null)

  const lines = useLiveQuery(async () => {
    const [visits, cases, opdEntries] = await Promise.all([
      db.hospital_visits.where('user_id').equals(userId).toArray(),
      db.cases.where('user_id').equals(userId).toArray(),
      db.opd_entries.where('user_id').equals(userId).toArray(),
    ])
    return buildLines(visits, cases, opdEntries)
  }, [userId])

  const statements = monthlyStatements(lines ?? [], month)
  const totals = statements.reduce(
    (t, s) => ({ billed: t.billed + s.billed, paid: t.paid + s.paid, outstanding: t.outstanding + s.outstanding }),
    { billed: 0, paid: 0, outstanding: 0 },
  )

  async function markMonthPaid(statement: FacilityStatement) {
    const unpaid = statement.lines.filter((l) => l.status === 'unpaid')
    if (unpaid.length === 0) return
    const ok = window.confirm(
      `Mark ${unpaid.length} line(s) at ${statement.facility} for ${monthLabel(month)} as paid (${formatRupees(statement.outstanding)})?`,
    )
    if (!ok) return
    const today = todayISO()
    for (const line of unpaid) await setLinePaid(line, true, today)
  }

  async function openLine(line: PaymentLine) {
    if (line.source === 'visit') {
      const visit = await db.hospital_visits.get(line.id)
      if (visit) setSheet({ type: 'edit-visit', visit })
    } else {
      setSheet({ type: 'linked-line', line })
    }
  }

  return (
    <div className="min-h-svh bg-white pb-24">
      <header className="border-b border-neutral-200 px-4 py-3">
        <h1 className="text-base font-medium text-neutral-900">Payments</h1>
        <div className="flex items-center justify-between mt-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            className="px-3 py-1 rounded-lg border border-neutral-300 text-sm"
          >
            ‹
          </button>
          <span className="text-sm font-medium text-neutral-900">{monthLabel(month)}</span>
          <button
            type="button"
            aria-label="Next month"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            className="px-3 py-1 rounded-lg border border-neutral-300 text-sm"
          >
            ›
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
          <div className="rounded-lg bg-neutral-50 py-2">
            <p className="text-[11px] text-neutral-500">Billed</p>
            <p className="text-sm font-semibold text-neutral-900">{formatRupees(totals.billed)}</p>
          </div>
          <div className="rounded-lg bg-green-50 py-2">
            <p className="text-[11px] text-green-700">Paid</p>
            <p className="text-sm font-semibold text-green-800">{formatRupees(totals.paid)}</p>
          </div>
          <div className="rounded-lg bg-amber-50 py-2">
            <p className="text-[11px] text-amber-700">Outstanding</p>
            <p className="text-sm font-semibold text-amber-800">{formatRupees(totals.outstanding)}</p>
          </div>
        </div>
      </header>

      <ul>
        {statements.map((s) => {
          const open = expanded === s.key
          return (
            <li key={s.key} className="border-b border-neutral-100">
              <button
                type="button"
                onClick={() => setExpanded(open ? null : s.key)}
                className="w-full text-left px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-neutral-900 font-medium truncate">{s.facility}</p>
                  <p className="text-xs text-neutral-500">
                    {s.opdCount} OPD · {s.procedureCount} procedure{s.procedureCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-neutral-900">{formatRupees(s.billed)}</p>
                  <p className={`text-xs ${s.outstanding > 0 ? 'text-amber-700' : 'text-green-700'}`}>
                    {s.outstanding > 0 ? `${formatRupees(s.outstanding)} due` : 'all paid'}
                  </p>
                </div>
              </button>

              {open && (
                <div className="px-4 pb-3 space-y-2">
                  <ul className="divide-y divide-neutral-100 border border-neutral-200 rounded-lg">
                    {s.lines.map((l) => (
                      <li key={`${l.source}-${l.id}`}>
                        <button
                          type="button"
                          onClick={() => void openLine(l)}
                          className="w-full text-left px-3 py-2 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm text-neutral-900 truncate">
                              {l.patient}{' '}
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                  l.source !== 'case' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                                }`}
                              >
                                {l.source === 'case' ? 'Procedure' : 'OPD'}
                              </span>
                            </p>
                            <p className="text-xs text-neutral-500 truncate">
                              {l.date} · {l.service}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-sm text-neutral-900">{formatRupees(l.amount)}</p>
                            <p className={`text-[11px] ${l.status === 'paid' ? 'text-green-700' : 'text-amber-700'}`}>
                              {l.status}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={s.outstanding === 0}
                      onClick={() => void markMonthPaid(s)}
                      className="flex-1 rounded-lg bg-neutral-900 text-white py-2 text-sm font-medium disabled:opacity-40"
                    >
                      Mark month paid
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `${s.facility.replace(/\s+/g, '-').toLowerCase()}-${month}.csv`,
                          statementToCsv(s),
                        )
                      }
                      className="flex-1 rounded-lg border border-neutral-300 py-2 text-sm font-medium text-neutral-700"
                    >
                      Download CSV
                    </button>
                  </div>
                </div>
              )}
            </li>
          )
        })}
        {lines && statements.length === 0 && (
          <p className="text-sm text-neutral-500 px-4 py-8 text-center">
            Nothing billed in {monthLabel(month)}.
          </p>
        )}
      </ul>

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-neutral-200 px-4 py-3">
        <button
          type="button"
          onClick={() => setSheet({ type: 'add' })}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 text-sm font-medium"
        >
          + Add OPD visit
        </button>
      </div>

      {sheet?.type === 'add' && <VisitSheet userId={userId} onClose={() => setSheet(null)} />}
      {sheet?.type === 'edit-visit' && (
        <VisitSheet userId={userId} visit={sheet.visit} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'linked-line' && (
        <BottomSheet onClose={() => setSheet(null)}>
          <h2 className="text-base font-medium text-neutral-900">{sheet.line.patient}</h2>
          <p className="text-sm text-neutral-500 mb-4">
            {sheet.line.service} · {sheet.line.date} · {formatRupees(sheet.line.amount)}
          </p>
          <p className="text-xs text-neutral-500 mb-3">
            {sheet.line.source === 'case'
              ? 'This fee comes from a ward case. Edit the amount from the case on the Ward tab.'
              : 'This fee comes from an OPD log entry. Edit the amount from that entry on the OPD tab.'}
          </p>
          <button
            type="button"
            onClick={async () => {
              await setLinePaid(sheet.line, sheet.line.status !== 'paid', todayISO())
              setSheet(null)
            }}
            className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium"
          >
            {sheet.line.status === 'paid' ? 'Mark unpaid' : 'Mark paid'}
          </button>
        </BottomSheet>
      )}
    </div>
  )
}
