import { describe, expect, it } from 'vitest'
import { computeAnalytics, countLabels } from './analytics'
import type { Case, CaseEntry, HospitalVisit } from '../../lib/db/types'

const base = { user_id: 'u', updated_at: '', created_at: '' }
const noFilter = { from: '', to: '', facility: '' }

function c(over: Partial<Case>): Case {
  return { ...base, id: crypto.randomUUID(), patient_name: 'P', role: 'performed', admit_date: '2026-03-01', status: 'active', ...over }
}

describe('countLabels', () => {
  it('is case-insensitive and sorted by count', () => {
    expect(countLabels(['LSCS', 'lscs', 'NVD', ' '])).toEqual([
      { label: 'LSCS', count: 2 },
      { label: 'NVD', count: 1 },
    ])
  })
})

describe('computeAnalytics', () => {
  it('merges facility volume with case fees and visit fees', () => {
    const visit: HospitalVisit = {
      ...base, id: 'v', hospital: 'sai hospital', visit_date: '2026-03-02', patient_name: 'X', amount: 300, payment_status: 'paid',
    }
    const a = computeAnalytics(
      {
        cases: [c({ facility: 'Sai Hospital', fee: 5000, fee_status: 'unpaid' }), c({ facility: 'GH Hadagali' })],
        entries: [],
        opd: [],
        visits: [visit],
      },
      noFilter,
    )
    const sai = a.facilities.find((f) => f.key === 'sai hospital')
    expect(sai).toMatchObject({ cases: 1, billed: 5300, paid: 300, outstanding: 5000 })
  })

  it('applies date and facility filters', () => {
    const a = computeAnalytics(
      {
        cases: [
          c({ facility: 'Sai Hospital', admit_date: '2026-03-01' }),
          c({ facility: 'Sai Hospital', admit_date: '2026-01-01' }),
          c({ facility: 'GH Hadagali', admit_date: '2026-03-01' }),
        ],
        entries: [],
        opd: [],
        visits: [],
      },
      { from: '2026-02-01', to: '', facility: 'sai hospital' },
    )
    expect(a.totals.cases).toBe(1)
  })

  it('computes profile and outcome stats', () => {
    const withComplication = c({ procedure: 'LSCS', patient_age: 22, oi_gravida: 1, oi_prev_delivery: 'none', comorbidities: ['GDM'] })
    const entry = { ...base, id: 'e', case_id: withComplication.id, entry_date: '', is_stable_quicklog: false, logged_at: '', is_backfill: false, complication_type: 'Fever' } as CaseEntry
    const a = computeAnalytics(
      {
        cases: [
          withComplication,
          c({ procedure: 'lscs', patient_age: 31, oi_gravida: 3, oi_prev_delivery: 'prev_cs', status: 'discharged', admit_date: '2026-03-01', discharge_date: '2026-03-05' }),
        ],
        entries: [entry],
        opd: [],
        visits: [],
      },
      noFilter,
    )
    expect(a.procedureMix[0]).toEqual({ label: 'LSCS', count: 2 })
    expect(a.ageBands.find((b) => b.label === '20–24')?.count).toBe(1)
    expect(a.obstetric.parity.map((p) => p.count)).toEqual([1, 1])
    expect(a.obstetric.previousDelivery[0].count).toBe(1)
    expect(a.outcomes.complicationsByProcedure[0]).toMatchObject({ cases: 2, withComplication: 1 })
    expect(a.outcomes.avgLengthOfStay).toBe(4)
    expect(a.comorbidities).toEqual([{ label: 'GDM', count: 1 }])
  })

  it('summarises referrals, urgency and family planning', () => {
    const a = computeAnalytics(
      {
        cases: [
          c({ status: 'referred', referred_to: 'District Hospital', referral_reason: 'Needs NICU care', referral_outcome: 'delivered' }),
          c({ status: 'referred', referred_to: 'district hospital', referral_reason: 'Needs NICU care' }),
          c({ urgency: 'emergency', family_planning: 'ppiucd' }),
          c({ urgency: 'elective', family_planning: 'none' }),
        ],
        entries: [],
        opd: [],
        visits: [],
      },
      noFilter,
    )
    expect(a.totals.referred).toBe(2)
    expect(a.referrals).toMatchObject({ total: 2, pending: 1 })
    expect(a.referrals.byCentre).toEqual([{ label: 'District Hospital', count: 2 }])
    expect(a.referrals.byOutcome.map((o) => o.label).sort()).toEqual(['Delivered', 'Outcome pending'])
    expect(a.urgency.map((u) => u.count)).toEqual([1, 1])
    expect(a.familyPlanning.find((f) => f.label === 'PPIUCD')?.count).toBe(1)
  })
})
