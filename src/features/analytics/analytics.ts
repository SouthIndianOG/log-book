import { daysBetween } from '../../lib/date'
import type { Case, CaseEntry, HospitalVisit, OpdEntry } from '../../lib/db/types'
import { NO_FACILITY, facilityKey, receivedAmount } from '../payments/statement'
import { isReferralPending, referralOutcomeLabel } from '../../lib/db/referral'

export interface AnalyticsInput {
  cases: Case[]
  entries: CaseEntry[]
  opd: OpdEntry[]
  visits: HospitalVisit[]
}

export interface AnalyticsFilters {
  from: string
  to: string
  /** Case-insensitive facility key; empty = all facilities. */
  facility: string
}

export interface CountItem {
  label: string
  count: number
}

export interface FacilityStats {
  key: string
  facility: string
  cases: number
  opd: number
  billed: number
  paid: number
  outstanding: number
}

export interface Analytics {
  totals: { cases: number; opd: number; discharged: number; referred: number }
  procedureMix: CountItem[]
  roleMix: CountItem[]
  monthly: { month: string; cases: number; opd: number }[]
  facilities: FacilityStats[]
  ageBands: CountItem[]
  urgency: CountItem[]
  familyPlanning: CountItem[]
  comorbidities: CountItem[]
  obstetric: { parity: CountItem[]; previousDelivery: CountItem[] }
  referrals: {
    total: number
    pending: number
    byCentre: CountItem[]
    byReason: CountItem[]
    byOutcome: CountItem[]
  }
  outcomes: {
    complicationsByProcedure: { label: string; cases: number; withComplication: number }[]
    casesWithComplication: number
    avgLengthOfStay: number | null
    hpeSent: number
    hpePending: number
  }
}

const AGE_BANDS: { label: string; min: number; max: number }[] = [
  { label: '< 20', min: 0, max: 19 },
  { label: '20–24', min: 20, max: 24 },
  { label: '25–29', min: 25, max: 29 },
  { label: '30–34', min: 30, max: 34 },
  { label: '35–39', min: 35, max: 39 },
  { label: '40+', min: 40, max: 200 },
]

function inRange(date: string, f: AnalyticsFilters): boolean {
  if (f.from && date < f.from) return false
  if (f.to && date > f.to) return false
  return true
}

function matchesFacility(facility: string | null | undefined, f: AnalyticsFilters): boolean {
  return !f.facility || facilityKey(facility) === f.facility
}

/** Counts labels case-insensitively, keeping the first-seen spelling. Most frequent first. */
export function countLabels(labels: string[], limit?: number): CountItem[] {
  const map = new Map<string, CountItem>()
  for (const raw of labels) {
    const label = raw.trim()
    if (!label) continue
    const key = label.toLowerCase()
    const item = map.get(key)
    if (item) item.count += 1
    else map.set(key, { label, count: 1 })
  }
  const sorted = Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  return limit ? sorted.slice(0, limit) : sorted
}

export function computeAnalytics(input: AnalyticsInput, filters: AnalyticsFilters): Analytics {
  const cases = input.cases.filter((c) => inRange(c.admit_date, filters) && matchesFacility(c.facility, filters))
  const opd = input.opd.filter((o) => inRange(o.entry_date, filters) && matchesFacility(o.facility, filters))
  const visits = input.visits.filter((v) => inRange(v.visit_date, filters) && matchesFacility(v.hospital, filters))
  const caseIds = new Set(cases.map((c) => c.id))

  // Procedure & role mix
  const procedureMix = countLabels(cases.map((c) => c.procedure ?? ''), 12)
  const roleMix = (['performed', 'assisted', 'observed'] as const).map((role) => ({
    label: role,
    count: cases.filter((c) => (c.role ?? 'performed') === role).length,
  }))

  // Monthly trend (ascending)
  const months = new Map<string, { month: string; cases: number; opd: number }>()
  const bump = (date: string, field: 'cases' | 'opd') => {
    const month = date.slice(0, 7)
    const row = months.get(month) ?? { month, cases: 0, opd: 0 }
    row[field] += 1
    months.set(month, row)
  }
  for (const c of cases) bump(c.admit_date, 'cases')
  for (const o of opd) bump(o.entry_date, 'opd')
  const monthly = Array.from(months.values()).sort((a, b) => (a.month < b.month ? -1 : 1))

  // By facility: volume + income. Case fees and OPD visit fees merge per facility.
  const facilityMap = new Map<string, FacilityStats>()
  const facilityRow = (name: string | null | undefined): FacilityStats => {
    const key = facilityKey(name)
    let row = facilityMap.get(key)
    if (!row) {
      row = { key, facility: name?.trim() || NO_FACILITY, cases: 0, opd: 0, billed: 0, paid: 0, outstanding: 0 }
      facilityMap.set(key, row)
    }
    return row
  }
  // `amount` is what was agreed; `received` is what was actually paid (income).
  const addMoney = (row: FacilityStats, amount: number, paid: boolean, received: number) => {
    row.billed += amount
    if (paid) row.paid += received
    else row.outstanding += amount
  }
  for (const c of cases) {
    const row = facilityRow(c.facility)
    row.cases += 1
    if (c.fee != null) addMoney(row, c.fee, c.fee_status === 'paid', receivedAmount(c.fee, c.fee_status ?? 'unpaid', c.fee_paid_amount))
  }
  for (const o of opd) {
    const row = facilityRow(o.facility)
    row.opd += 1
    if (o.fee != null) addMoney(row, o.fee, o.fee_status === 'paid', receivedAmount(o.fee, o.fee_status ?? 'unpaid', o.fee_paid_amount))
  }
  for (const v of visits) {
    addMoney(facilityRow(v.hospital), v.amount, v.payment_status === 'paid', receivedAmount(v.amount, v.payment_status, v.paid_amount))
  }
  const facilities = Array.from(facilityMap.values()).sort(
    (a, b) => b.cases + b.opd - (a.cases + a.opd) || b.billed - a.billed,
  )

  // Patient profile
  const ageBands: CountItem[] = AGE_BANDS.map((band) => ({
    label: band.label,
    count: cases.filter((c) => c.patient_age != null && c.patient_age >= band.min && c.patient_age <= band.max).length,
  }))
  const unknownAge = cases.filter((c) => c.patient_age == null).length
  if (unknownAge > 0) ageBands.push({ label: 'Not recorded', count: unknownAge })

  const urgency: CountItem[] = [
    { label: 'Emergency', count: cases.filter((c) => c.urgency === 'emergency').length },
    { label: 'Elective', count: cases.filter((c) => c.urgency === 'elective').length },
  ]
  const familyPlanning: CountItem[] = [
    { label: 'No family planning', count: cases.filter((c) => c.family_planning === 'none').length },
    { label: 'PPIUCD', count: cases.filter((c) => c.family_planning === 'ppiucd').length },
    { label: 'Sterilisation', count: cases.filter((c) => c.family_planning === 'sterilisation').length },
    { label: 'Other', count: cases.filter((c) => c.family_planning === 'other').length },
  ]

  const comorbidities = countLabels(cases.flatMap((c) => c.comorbidities ?? []), 10)

  const parity: CountItem[] = [
    { label: 'Primigravida (G1)', count: cases.filter((c) => c.oi_gravida === 1).length },
    { label: 'Multigravida (G2+)', count: cases.filter((c) => c.oi_gravida != null && c.oi_gravida >= 2).length },
  ]
  const previousDelivery: CountItem[] = [
    { label: 'Previous CS', count: cases.filter((c) => c.oi_prev_delivery === 'prev_cs').length },
    { label: 'Previous VD', count: cases.filter((c) => c.oi_prev_delivery === 'prev_vd').length },
    { label: 'No previous delivery', count: cases.filter((c) => c.oi_prev_delivery === 'none').length },
  ]

  // Referrals to higher centres
  const referredCases = cases.filter((c) => c.status === 'referred')
  const referrals = {
    total: referredCases.length,
    pending: referredCases.filter(isReferralPending).length,
    byCentre: countLabels(referredCases.map((c) => c.referred_to ?? ''), 8),
    byReason: countLabels(referredCases.map((c) => c.referral_reason ?? ''), 8),
    byOutcome: countLabels(
      referredCases.map((c) => (c.referral_outcome ? referralOutcomeLabel(c.referral_outcome) : 'Outcome pending')),
    ),
  }

  // Outcomes
  const complicatedCaseIds = new Set(
    input.entries.filter((e) => caseIds.has(e.case_id) && e.complication_type?.trim()).map((e) => e.case_id),
  )
  const byProcedure = new Map<string, { label: string; cases: number; withComplication: number }>()
  for (const c of cases) {
    const label = c.procedure?.trim()
    if (!label) continue
    const key = label.toLowerCase()
    const row = byProcedure.get(key) ?? { label, cases: 0, withComplication: 0 }
    row.cases += 1
    if (complicatedCaseIds.has(c.id)) row.withComplication += 1
    byProcedure.set(key, row)
  }
  const complicationsByProcedure = Array.from(byProcedure.values())
    .sort((a, b) => b.cases - a.cases)
    .slice(0, 10)

  const stays = cases
    .filter((c) => c.status === 'discharged' && c.discharge_date)
    .map((c) => daysBetween(c.admit_date, c.discharge_date as string))
    .filter((d) => d >= 0)
  const avgLengthOfStay = stays.length ? stays.reduce((a, b) => a + b, 0) / stays.length : null

  const hpeStatuses = [...cases.map((c) => c.hpe_status), ...opd.map((o) => o.hpe_status)]
  const hpeSent = hpeStatuses.filter((s) => s === 'pending' || s === 'received').length
  const hpePending = hpeStatuses.filter((s) => s === 'pending').length

  return {
    totals: {
      cases: cases.length,
      opd: opd.length,
      discharged: cases.filter((c) => c.status === 'discharged').length,
      referred: referredCases.length,
    },
    procedureMix,
    roleMix,
    monthly,
    facilities,
    ageBands,
    urgency,
    familyPlanning,
    comorbidities,
    obstetric: { parity, previousDelivery },
    referrals,
    outcomes: {
      complicationsByProcedure,
      casesWithComplication: complicatedCaseIds.size,
      avgLengthOfStay,
      hpeSent,
      hpePending,
    },
  }
}
