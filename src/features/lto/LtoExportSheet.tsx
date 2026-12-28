import { useState } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { downloadCsv } from '../export/csv'
import { todayISO } from '../../lib/date'
import type { LtoCase } from '../../lib/db/types'
import { LTO_EXPORT_COLUMNS, ltoToCsv, ltoToTsv, numberCases } from './lto'

/** The DSO logbook view: a table to read off, copy to paste, or a CSV file. */
export function LtoExportSheet({ cases, onClose }: { cases: LtoCase[]; onClose: () => void }) {
  const [independentOnly, setIndependentOnly] = useState(true)
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const rows = numberCases(cases).filter(({ lto }) => !independentOnly || lto.independent)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(ltoToTsv(cases, { independentOnly }))
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-1">LTO logbook for the DSO</h2>
      <p className="text-sm text-neutral-500 mb-3">
        {rows.length} case{rows.length === 1 ? '' : 's'}. Copy pastes as a table into Excel, Google Sheets or Word.
      </p>

      <label className="flex items-center gap-2 text-sm text-neutral-700 mb-3">
        <input type="checkbox" checked={independentOnly} onChange={(e) => setIndependentOnly(e.target.checked)} />
        Independent cases only
      </label>

      <div className="flex gap-2 mb-3">
        <button
          type="button"
          onClick={handleCopy}
          disabled={rows.length === 0}
          className="flex-1 rounded-lg bg-neutral-900 text-white py-2.5 text-sm font-medium disabled:opacity-50"
        >
          {copied === 'yes' ? 'Copied ✓' : 'Copy table'}
        </button>
        <button
          type="button"
          onClick={() => downloadCsv(`lto-logbook-${todayISO()}.csv`, ltoToCsv(cases, { independentOnly }))}
          disabled={rows.length === 0}
          className="flex-1 rounded-lg border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700 disabled:opacity-50"
        >
          Download CSV
        </button>
      </div>
      {copied === 'failed' && (
        <p className="text-sm text-red-600 mb-3">Couldn't copy here. Use Download CSV instead.</p>
      )}

      <div className="overflow-x-auto border border-neutral-200 rounded-lg">
        <table className="text-xs whitespace-nowrap">
          <thead className="bg-neutral-50">
            <tr>
              {LTO_EXPORT_COLUMNS.map((col) => (
                <th key={col.header} className="text-left font-medium text-neutral-600 px-2 py-1.5">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ lto, caseNo }) => (
              <tr key={lto.id} className="border-t border-neutral-100">
                {LTO_EXPORT_COLUMNS.map((col) => (
                  <td key={col.header} className="px-2 py-1.5 text-neutral-800">
                    {col.value(lto, caseNo)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </BottomSheet>
  )
}
