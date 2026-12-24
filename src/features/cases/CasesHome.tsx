import { useState } from 'react'
import { useActiveCases } from './useActiveCases'
import { QuickLogSheet } from './QuickLogSheet'
import { DischargeSheet } from './DischargeSheet'
import { NewCaseSheet } from './NewCaseSheet'
import { EditCaseSheet } from './EditCaseSheet'
import { ReferSheet } from './ReferSheet'
import { ReferralOutcomeSheet } from './ReferralOutcomeSheet'
import { useReferredCases } from './useReferredCases'
import { RecallSheet } from './RecallSheet'
import { daysBetween, formatRelativeTime, todayISO } from '../../lib/date'
import { formatObstetricIndex } from '../../lib/db/obstetricIndex'
import { isReferralPending, referralOutcomeLabel } from '../../lib/db/referral'
import type { Case } from '../../lib/db/types'

type SheetState =
  | { type: 'quicklog'; case: Case; entryDate?: string }
  | { type: 'discharge'; case: Case }
  | { type: 'edit'; case: Case }
  | { type: 'refer'; case: Case }
  | { type: 'referral-outcome'; case: Case }
  | { type: 'new' }
  | { type: 'recall' }
  | null

export function CasesHome({ userId }: { userId: string }) {
  const rows = useActiveCases()
  const [sheet, setSheet] = useState<SheetState>(null)
  const [unloggedOnly, setUnloggedOnly] = useState(false)
  const [view, setView] = useState<'active' | 'referred'>('active')
  const [showArchive, setShowArchive] = useState(false)
  const referred = useReferredCases()
  const referredList = showArchive ? referred.archived : referred.cases

  const visibleRows = (rows ?? []).filter((r) => !unloggedOnly || !r.hasEntryToday)
  const loggedCount = (rows ?? []).filter((r) => r.hasEntryToday).length
  const totalCount = rows?.length ?? 0

  return (
    <div className="min-h-svh bg-white pb-24">
      <header className="border-b border-neutral-200 px-4 py-3 flex items-center justify-between">
        <div>
          <h1 className="text-base font-medium text-neutral-900">Active Cases</h1>
          <p className="text-sm text-neutral-500">
            {loggedCount}/{totalCount} logged today
          </p>
        </div>
        {view === 'active' && (
        <button
          type="button"
          onClick={() => setUnloggedOnly((v) => !v)}
          className={`text-sm px-3 py-1.5 rounded-full border ${
            unloggedOnly
              ? 'bg-neutral-900 text-white border-neutral-900'
              : 'border-neutral-300 text-neutral-600'
          }`}
        >
          Unlogged only
        </button>
        )}
      </header>

      <div className="flex border-b border-neutral-200">
        {(
          [
            ['active', `Active (${totalCount})`],
            ['referred', `Referred (${referred.cases.length})${referred.pendingCount > 0 ? ` · ${referred.pendingCount} pending` : ''}`],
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

      {view === 'referred' && (
        <ul>
          {(referred.archived.length > 0 || showArchive) && (
            <li className="px-4 py-2 border-b border-neutral-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowArchive((v) => !v)}
                className={`text-xs px-3 py-1 rounded-full border ${
                  showArchive ? 'bg-neutral-900 text-white border-neutral-900' : 'border-neutral-300 text-neutral-600'
                }`}
              >
                Archive ({referred.archived.length})
              </button>
            </li>
          )}
          {referredList.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => setSheet({ type: 'referral-outcome', case: c })}
                className="w-full text-left px-4 py-3 border-b border-neutral-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-neutral-900 truncate">
                    {c.patient_name}
                    <span className="text-neutral-500"> — {c.diagnosis || c.procedure || ''}</span>
                  </p>
                  <p className="text-sm text-neutral-500 truncate">
                    {c.referred_to || 'higher centre'} · {daysBetween(c.referred_date ?? c.admit_date, todayISO())}d ago
                    {c.referral_reason ? ` · ${c.referral_reason}` : ''}
                  </p>
                </div>
                <span
                  className={`text-xs px-2 py-1 rounded-full shrink-0 ${
                    isReferralPending(c) ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-700'
                  }`}
                >
                  {isReferralPending(c)
                    ? c.referral_outcome
                      ? referralOutcomeLabel(c.referral_outcome)
                      : 'outcome pending'
                    : referralOutcomeLabel(c.referral_outcome)}
                </span>
              </button>
            </li>
          ))}
          {referredList.length === 0 && (
            <p className="text-sm text-neutral-500 px-4 py-8 text-center">
              {showArchive ? 'No archived referrals.' : 'No referred cases.'}
            </p>
          )}
        </ul>
      )}

      {view === 'active' && (
      <ul>
        {visibleRows.map((row) => (
          <li key={row.case.id}>
            <button
              type="button"
              onClick={() => setSheet({ type: 'quicklog', case: row.case })}
              className="w-full text-left px-4 py-3 border-b border-neutral-100 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-neutral-900 truncate">
                  {row.case.patient_name}
                  <span className="text-neutral-500">
                    {' — '}
                    {row.case.diagnosis || row.case.procedure || ''}, POD{row.postOpDay}
                  </span>
                </p>
                {(row.case.facility || row.case.oi_prev_delivery || row.case.comorbidities?.length) && (
                  <p className="text-xs text-neutral-500 truncate">
                    {[
                      row.case.facility,
                      formatObstetricIndex(row.case),
                      row.case.comorbidities?.join(', '),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <p className="text-sm text-neutral-500">
                  last logged {formatRelativeTime(row.lastLoggedAt ?? undefined)}
                </p>
              </div>
              <span
                className={`text-xs px-2 py-1 rounded-full shrink-0 ${
                  row.flagged
                    ? 'bg-red-100 text-red-700'
                    : row.hasEntryToday
                      ? 'bg-green-100 text-green-700'
                      : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {row.flagged ? 'flagged' : row.hasEntryToday ? 'logged ✓' : 'not logged'}
              </span>
            </button>
          </li>
        ))}
        {rows && visibleRows.length === 0 && (
          <p className="text-sm text-neutral-500 px-4 py-8 text-center">
            {unloggedOnly ? 'All caught up.' : 'No active cases yet.'}
          </p>
        )}
      </ul>
      )}

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-neutral-200 px-4 py-3 flex gap-3">
        <button
          type="button"
          onClick={() => setSheet({ type: 'recall' })}
          className="flex-1 rounded-lg border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700"
        >
          Log earlier visit
        </button>
        <button
          type="button"
          onClick={() => setSheet({ type: 'new' })}
          className="flex-1 rounded-lg bg-neutral-900 text-white py-2.5 text-sm font-medium"
        >
          + New case
        </button>
      </div>

      {sheet?.type === 'quicklog' && (
        <QuickLogSheet
          activeCase={sheet.case}
          userId={userId}
          entryDate={sheet.entryDate}
          onClose={() => setSheet(null)}
          onDischarge={() => setSheet({ type: 'discharge', case: sheet.case })}
          onRefer={() => setSheet({ type: 'refer', case: sheet.case })}
          onEdit={() => setSheet({ type: 'edit', case: sheet.case })}
        />
      )}
      {sheet?.type === 'discharge' && (
        <DischargeSheet activeCase={sheet.case} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'refer' && <ReferSheet activeCase={sheet.case} onClose={() => setSheet(null)} />}
      {sheet?.type === 'referral-outcome' && (
        <ReferralOutcomeSheet referredCase={sheet.case} onClose={() => setSheet(null)} />
      )}
      {sheet?.type === 'edit' && <EditCaseSheet activeCase={sheet.case} onClose={() => setSheet(null)} />}
      {sheet?.type === 'new' && <NewCaseSheet userId={userId} onClose={() => setSheet(null)} />}
      {sheet?.type === 'recall' && (
        <RecallSheet
          onClose={() => setSheet(null)}
          onPick={(patientCase, entryDate) => setSheet({ type: 'quicklog', case: patientCase, entryDate })}
        />
      )}
    </div>
  )
}
