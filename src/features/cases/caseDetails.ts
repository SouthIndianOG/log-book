import { todayISO } from '../../lib/date'
import { normaliseFacility } from '../../lib/db/autocomplete'
import type { Case, PaymentStatus, PrevDelivery } from '../../lib/db/types'

const LAST_FACILITY_KEY = 'last_facility'

export function getLastFacility(): string {
  try {
    return localStorage.getItem(LAST_FACILITY_KEY) ?? ''
  } catch {
    return ''
  }
}

export function rememberFacility(facility: string) {
  try {
    if (facility) localStorage.setItem(LAST_FACILITY_KEY, facility)
  } catch {
    // storage unavailable (private window etc.) — it's only a convenience
  }
}

/** Form state for the fields shared by the new-case and edit-case sheets. */
export interface CaseDetailsValue {
  facility: string
  comorbidities: string[]
  gravida: string
  parity: string
  living: string
  prevDelivery: PrevDelivery | null
  ga: string
  fee: string
  feeStatus: PaymentStatus
}

export function emptyCaseDetails(): CaseDetailsValue {
  return {
    facility: getLastFacility(),
    comorbidities: [],
    gravida: '',
    parity: '',
    living: '',
    prevDelivery: null,
    ga: '',
    fee: '',
    feeStatus: 'unpaid',
  }
}

export function caseDetailsFromCase(c: Case): CaseDetailsValue {
  return {
    facility: c.facility ?? '',
    comorbidities: c.comorbidities ?? [],
    gravida: c.oi_gravida != null ? String(c.oi_gravida) : '',
    parity: c.oi_parity != null ? String(c.oi_parity) : '',
    living: c.oi_living != null ? String(c.oi_living) : '',
    prevDelivery: c.oi_prev_delivery ?? null,
    ga: c.oi_ga ?? '',
    fee: c.fee != null ? String(c.fee) : '',
    feeStatus: c.fee_status ?? 'unpaid',
  }
}

function toInt(value: string): number | null {
  const n = parseInt(value, 10)
  return Number.isNaN(n) ? null : n
}

/** Converts form state into the case columns it owns. */
export function caseDetailsToFields(
  v: CaseDetailsValue,
  existing?: Pick<Case, 'fee_paid_date'>,
): Partial<Case> {
  const feeNum = v.fee.trim() === '' ? NaN : Number(v.fee)
  const hasFee = !Number.isNaN(feeNum)
  return {
    facility: v.facility.trim() ? normaliseFacility(v.facility) : null,
    comorbidities: v.comorbidities.length > 0 ? v.comorbidities : null,
    oi_gravida: toInt(v.gravida),
    oi_parity: toInt(v.parity),
    oi_living: toInt(v.living),
    oi_prev_delivery: v.prevDelivery,
    oi_ga: v.ga.trim() || null,
    fee: hasFee ? feeNum : null,
    fee_status: hasFee ? v.feeStatus : null,
    fee_paid_date: hasFee && v.feeStatus === 'paid' ? (existing?.fee_paid_date ?? todayISO()) : null,
  }
}
