import { db } from '../../lib/db/schema'
import { buildAutocomplete, normaliseFacility, SEED_FACILITIES } from '../../lib/db/autocomplete'
import type { LtoCase, LtoMethod } from '../../lib/db/types'

/** Independent LTO cases needed for empanelment. */
export const LTO_TARGET = 60

export const METHOD_LABEL: Record<LtoMethod, string> = {
  ring: 'Ring',
  clip: 'Clip',
}

export const ANAESTHESIA_OPTIONS = ['Local', 'Local + sedation', 'Spinal', 'General']

export const COMPLICATION_OPTIONS = [
  'Bleeding',
  'Mesosalpinx tear',
  'Bowel injury',
  'Bladder injury',
  'Port-site infection',
  'Converted to open',
  'Failed / abandoned',
]

export function formatDateIN(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

/** Oldest first, so case numbers stay put as new cases are added. */
export function sortByDate(cases: LtoCase[]): LtoCase[] {
  return [...cases].sort(
    (a, b) => (a.case_date < b.case_date ? -1 : a.case_date > b.case_date ? 1 : a.created_at < b.created_at ? -1 : 1),
  )
}

export interface LtoProgress {
  independent: number
  total: number
  remaining: number
  /** 0–100 */
  percent: number
}

export function ltoProgress(cases: LtoCase[]): LtoProgress {
  const independent = cases.filter((c) => c.independent).length
  return {
    independent,
    total: cases.length,
    remaining: Math.max(0, LTO_TARGET - independent),
    percent: Math.min(100, Math.round((independent / LTO_TARGET) * 100)),
  }
}

/**
 * Independent cases get a running number 1, 2, 3… in date order; supervised
 * ones get none. This is the "S.No" in the DSO logbook export.
 */
export function numberCases(cases: LtoCase[]): { lto: LtoCase; caseNo: number | null }[] {
  let n = 0
  return sortByDate(cases).map((lto) => ({ lto, caseNo: lto.independent ? ++n : null }))
}

/**
 * Columns of the DSO logbook export, in order. This is the one place to edit
 * when the DSO's form wants other columns, other headings or another order.
 */
export const LTO_EXPORT_COLUMNS: { header: string; value: (c: LtoCase, caseNo: number | null) => string }[] = [
  { header: 'S.No', value: (_c, n) => (n != null ? String(n) : '') },
  { header: 'Date', value: (c) => formatDateIN(c.case_date) },
  { header: 'Patient name', value: (c) => c.patient_name },
  { header: 'Age', value: (c) => (c.patient_age != null ? String(c.patient_age) : '') },
  { header: 'Parity', value: (c) => c.parity ?? '' },
  { header: 'Living children', value: (c) => (c.living_children != null ? String(c.living_children) : '') },
  { header: 'Hospital / camp', value: (c) => c.facility ?? '' },
  { header: 'IP no.', value: (c) => c.ip_number ?? '' },
  { header: 'Method', value: (c) => (c.method ? METHOD_LABEL[c.method] : '') },
  { header: 'Anaesthesia', value: (c) => c.anaesthesia ?? '' },
  { header: 'Complication', value: (c) => c.complication || 'Nil' },
  { header: 'Follow-up', value: (c) => c.follow_up ?? '' },
]

export interface ExportOptions {
  /** Leave out supervised (not independent) cases. */
  independentOnly: boolean
}

function exportRows(cases: LtoCase[], { independentOnly }: ExportOptions): string[][] {
  return numberCases(cases)
    .filter(({ lto }) => !independentOnly || lto.independent)
    .map(({ lto, caseNo }) => LTO_EXPORT_COLUMNS.map((col) => col.value(lto, caseNo)))
}

const clean = (v: string) => v.replace(/[\t\r\n]+/g, ' ').trim()

/** Tab-separated, for pasting straight into Excel, Google Sheets or a Word table. */
export function ltoToTsv(cases: LtoCase[], options: ExportOptions): string {
  const lines = [LTO_EXPORT_COLUMNS.map((c) => c.header), ...exportRows(cases, options)]
  return lines.map((row) => row.map(clean).join('\t')).join('\n')
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

export function ltoToCsv(cases: LtoCase[], options: ExportOptions): string {
  const lines = [LTO_EXPORT_COLUMNS.map((c) => c.header), ...exportRows(cases, options)]
  return lines.map((row) => row.map(csvEscape).join(',')).join('\n')
}

/** Hospital/camp suggestions: the usual hospitals, then places already used here. */
export async function getAutocompleteLtoPlaces(query = ''): Promise<string[]> {
  const cases = await db.lto_cases.toArray()
  return buildAutocomplete(SEED_FACILITIES, cases.map((c) => c.facility ?? ''), query, normaliseFacility)
}
