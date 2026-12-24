import { normaliseFacility } from '../../lib/db/autocomplete'
import type { Case, HospitalVisit, OpdEntry, PaymentStatus } from '../../lib/db/types'

export const NO_FACILITY = 'No facility'

const OPD_TYPE_LABELS: Record<string, string> = {
  usg: 'USG',
  mtp: 'MTP',
  contraception: 'Contraception',
  gdm: 'GDM',
  ectopic_hcg: 'Ectopic hCG',
  other: 'OPD consult',
}

/**
 * What was actually received: nothing while unpaid, otherwise the recorded
 * paid amount, falling back to the agreed amount (records from before paid
 * amounts were tracked, or paid in full).
 */
export function receivedAmount(agreed: number, status: PaymentStatus, paidAmount: number | null | undefined): number {
  if (status !== 'paid') return 0
  return paidAmount ?? agreed
}

/**
 * One billable line on a facility statement: a payments-tab OPD visit
 * ('visit'), an OPD log entry with a fee ('opd_log'), or a case fee ('case').
 */
export interface PaymentLine {
  source: 'visit' | 'opd_log' | 'case'
  id: string
  date: string
  facility: string
  patient: string
  service: string
  /** Amount agreed. */
  amount: number
  status: PaymentStatus
  /** Amount actually received (0 while unpaid). This is what counts as income. */
  paidAmount: number
  paidDate: string | null
}

export interface FacilityStatement {
  key: string
  facility: string
  lines: PaymentLine[]
  opdCount: number
  procedureCount: number
  /** Total agreed. */
  billed: number
  /** Total actually received. */
  paid: number
  /** Agreed amount of lines not yet paid. */
  outstanding: number
  /** Agreed minus received, on paid lines (discounts given). */
  discount: number
}

export function facilityKey(facility: string | null | undefined): string {
  return (facility ?? '').trim().toLowerCase() || NO_FACILITY.toLowerCase()
}

export function visitToLine(v: HospitalVisit): PaymentLine {
  return {
    source: 'visit',
    id: v.id,
    date: v.visit_date,
    facility: normaliseFacility(v.hospital) || NO_FACILITY,
    patient: v.patient_name,
    service: v.service || 'OPD visit',
    amount: v.amount,
    status: v.payment_status,
    paidAmount: receivedAmount(v.amount, v.payment_status, v.paid_amount),
    paidDate: v.paid_date ?? null,
  }
}

/** Cases only produce a line when a fee was entered. Dated by admit date. */
export function caseToLine(c: Case): PaymentLine | null {
  if (c.fee == null) return null
  return {
    source: 'case',
    id: c.id,
    date: c.admit_date,
    facility: c.facility ? normaliseFacility(c.facility) : NO_FACILITY,
    patient: c.patient_name,
    service: c.procedure || c.diagnosis || 'Procedure',
    amount: c.fee,
    status: c.fee_status ?? 'unpaid',
    paidAmount: receivedAmount(c.fee, c.fee_status ?? 'unpaid', c.fee_paid_amount),
    paidDate: c.fee_paid_date ?? null,
  }
}

/** OPD log entries only produce a line when a fee was entered. */
export function opdEntryToLine(o: OpdEntry): PaymentLine | null {
  if (o.fee == null) return null
  return {
    source: 'opd_log',
    id: o.id,
    date: o.entry_date,
    facility: o.facility ? normaliseFacility(o.facility) : NO_FACILITY,
    patient: o.patient_name,
    service: o.procedure_type === 'other' ? o.other_description || 'OPD consult' : (OPD_TYPE_LABELS[o.procedure_type] ?? o.procedure_type),
    amount: o.fee,
    status: o.fee_status ?? 'unpaid',
    paidAmount: receivedAmount(o.fee, o.fee_status ?? 'unpaid', o.fee_paid_amount),
    paidDate: o.fee_paid_date ?? null,
  }
}

export function buildLines(visits: HospitalVisit[], cases: Case[], opdEntries: OpdEntry[] = []): PaymentLine[] {
  const lines = visits.map(visitToLine)
  for (const o of opdEntries) {
    const line = opdEntryToLine(o)
    if (line) lines.push(line)
  }
  for (const c of cases) {
    const line = caseToLine(c)
    if (line) lines.push(line)
  }
  return lines
}

/**
 * Groups one month's lines (month = "YYYY-MM") by facility, merging OPD visits
 * and case fees into a single statement per facility. Facility names are
 * compared case-insensitively so "sai hospital" and "Sai Hospital" merge.
 */
export function monthlyStatements(lines: PaymentLine[], month: string): FacilityStatement[] {
  const groups = new Map<string, FacilityStatement>()
  for (const line of lines) {
    if (!line.date.startsWith(month)) continue
    const key = facilityKey(line.facility)
    let g = groups.get(key)
    if (!g) {
      g = { key, facility: line.facility, lines: [], opdCount: 0, procedureCount: 0, billed: 0, paid: 0, outstanding: 0, discount: 0 }
      groups.set(key, g)
    }
    g.lines.push(line)
    if (line.source === 'case') g.procedureCount += 1
    else g.opdCount += 1
    g.billed += line.amount
    if (line.status === 'paid') {
      g.paid += line.paidAmount
      g.discount += line.amount - line.paidAmount
    } else {
      g.outstanding += line.amount
    }
  }
  const out = Array.from(groups.values())
  for (const g of out) g.lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  // Facilities with money outstanding first, then by amount
  return out.sort((a, b) => b.outstanding - a.outstanding || b.billed - a.billed || a.facility.localeCompare(b.facility))
}

export function formatRupees(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** CSV of one facility's month, to check against the hospital's own statement. */
export function statementToCsv(statement: FacilityStatement): string {
  const header = ['Date', 'Type', 'Patient', 'Service', 'Agreed', 'Paid', 'Status', 'Paid Date']
  const lines = [header.join(',')]
  for (const l of statement.lines) {
    lines.push(
      [
        l.date,
        l.source === 'case' ? 'Procedure' : 'OPD',
        l.patient,
        l.service,
        String(l.amount),
        l.status === 'paid' ? String(l.paidAmount) : '',
        l.status,
        l.paidDate ?? '',
      ]
        .map(csvEscape)
        .join(','),
    )
  }
  lines.push(['', '', '', 'Total agreed', String(statement.billed), '', '', ''].join(','))
  lines.push(['', '', '', 'Paid', '', String(statement.paid), '', ''].join(','))
  if (statement.discount !== 0) lines.push(['', '', '', 'Discount', String(statement.discount), '', '', ''].join(','))
  lines.push(['', '', '', 'Outstanding', String(statement.outstanding), '', '', ''].join(','))
  return lines.join('\n')
}
