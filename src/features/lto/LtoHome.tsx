import { useState } from 'react'
import type { LtoCase } from '../../lib/db/types'
import { LtoCaseSheet } from './LtoCaseSheet'
import { LtoExportSheet } from './LtoExportSheet'
import { formatDateIN, LTO_TARGET, METHOD_LABEL } from './lto'
import { useLtoCases } from './useLtoCases'

function summary(lto: LtoCase): string {
  return [lto.patient_age != null ? `${lto.patient_age}y` : null, lto.parity].filter(Boolean).join(', ')
}

type SheetState = { type: 'case'; lto?: LtoCase } | { type: 'export' } | null

/** LTO register: laparoscopic tubal ligation cases toward empanelment. */
export function LtoHome({ userId }: { userId: string }) {
  const { all, numbered, progress } = useLtoCases()
  const [sheet, setSheet] = useState<SheetState>(null)
  const supervised = progress.total - progress.independent

  return (
    <div className="min-h-svh bg-white pb-24">
      <header className="border-b border-neutral-200 px-4 py-3">
        <h1 className="text-base font-medium text-neutral-900">LTO register</h1>
        <p className="text-sm text-neutral-500">
          {progress.independent} / {LTO_TARGET} independent
          {progress.remaining > 0 ? ` · ${progress.remaining} to go` : ' · target reached'}
          {supervised > 0 ? ` · ${supervised} supervised` : ''}
        </p>
        <div className="mt-2 h-2 rounded-full bg-neutral-100 overflow-hidden">
          <div
            className={`h-full ${progress.remaining === 0 ? 'bg-green-600' : 'bg-neutral-900'}`}
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </header>

      <ul>
        {numbered.map(({ lto, caseNo }) => (
          <li key={lto.id}>
            <button
              type="button"
              onClick={() => setSheet({ type: 'case', lto })}
              className="w-full text-left px-4 py-3 border-b border-neutral-100 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-neutral-900 truncate">
                  {lto.patient_name}
                  {summary(lto) && <span className="text-neutral-500"> — {summary(lto)}</span>}
                </p>
                <p className="text-sm text-neutral-500 truncate">
                  {[formatDateIN(lto.case_date), lto.facility, lto.method ? METHOD_LABEL[lto.method] : null, lto.complication]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <span
                className={`text-xs px-2 py-1 rounded-full shrink-0 ${
                  caseNo != null ? 'bg-green-100 text-green-700' : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {caseNo != null ? `#${caseNo}` : 'supervised'}
              </span>
            </button>
          </li>
        ))}
        {numbered.length === 0 && (
          <p className="text-sm text-neutral-500 px-4 py-8 text-center">No LTO cases logged yet.</p>
        )}
      </ul>

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-neutral-200 px-4 py-3 flex gap-3">
        <button
          type="button"
          onClick={() => setSheet({ type: 'export' })}
          className="flex-1 rounded-lg border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700"
        >
          Export for DSO
        </button>
        <button
          type="button"
          onClick={() => setSheet({ type: 'case' })}
          className="flex-1 rounded-lg bg-neutral-900 py-2.5 text-sm font-medium text-white"
        >
          + Log LTO case
        </button>
      </div>

      {sheet?.type === 'case' && <LtoCaseSheet userId={userId} lto={sheet.lto} onClose={() => setSheet(null)} />}
      {sheet?.type === 'export' && <LtoExportSheet cases={all} onClose={() => setSheet(null)} />}
    </div>
  )
}
