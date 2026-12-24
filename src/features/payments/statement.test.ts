import { describe, expect, it } from 'vitest'
import { buildLines, monthlyStatements, receivedAmount, statementToCsv } from './statement'
import type { Case, HospitalVisit, OpdEntry } from '../../lib/db/types'

const base = { user_id: 'u', updated_at: '', created_at: '' }

function visit(over: Partial<HospitalVisit>): HospitalVisit {
  return {
    ...base,
    id: crypto.randomUUID(),
    hospital: 'Sai Hospital',
    visit_date: '2026-03-10',
    patient_name: 'A',
    amount: 100,
    payment_status: 'unpaid',
    ...over,
  }
}

function theCase(over: Partial<Case>): Case {
  return {
    ...base,
    id: crypto.randomUUID(),
    patient_name: 'B',
    role: 'performed',
    admit_date: '2026-03-12',
    status: 'active',
    ...over,
  }
}

describe('monthlyStatements', () => {
  it('merges OPD visits and case fees per facility, case-insensitively', () => {
    const lines = buildLines(
      [visit({ amount: 200 }), visit({ hospital: 'sai hospital', amount: 300, payment_status: 'paid' })],
      [
        theCase({ facility: 'Sai Hospital', fee: 5000, fee_status: 'unpaid', procedure: 'LSCS' }),
        theCase({ facility: 'Sai Hospital' }), // no fee -> not billed
      ],
    )
    const [sai, ...rest] = monthlyStatements(lines, '2026-03')
    expect(rest).toHaveLength(0)
    expect(sai).toMatchObject({ opdCount: 2, procedureCount: 1, billed: 5500, paid: 300, outstanding: 5200 })
  })

  it('only includes the requested month and groups missing facilities together', () => {
    const lines = buildLines(
      [visit({ visit_date: '2026-02-28' })],
      [theCase({ fee: 1000 }), theCase({ fee: 500, facility: null })],
    )
    const statements = monthlyStatements(lines, '2026-03')
    expect(statements).toHaveLength(1)
    expect(statements[0]).toMatchObject({ facility: 'No facility', billed: 1500 })
  })

  it('adds OPD log entries that have a fee, alongside visits and cases', () => {
    const opd: OpdEntry = {
      ...base,
      id: 'o1',
      procedure_type: 'usg',
      patient_name: 'C',
      entry_date: '2026-03-15',
      facility: 'Sai Hospital',
      fee: 400,
      fee_status: 'paid',
    }
    const noFee: OpdEntry = { ...opd, id: 'o2', fee: null }
    const lines = buildLines([visit({ amount: 100 })], [], [opd, noFee])
    const [sai] = monthlyStatements(lines, '2026-03')
    expect(sai).toMatchObject({ opdCount: 2, procedureCount: 0, billed: 500, paid: 400, outstanding: 100 })
    expect(sai.lines.find((l) => l.source === 'opd_log')?.service).toBe('USG')
  })

  it('counts what was actually paid as income and reports the discount', () => {
    const lines = buildLines(
      [visit({ amount: 500, payment_status: 'paid', paid_amount: 400 })],
      [
        theCase({ facility: 'Sai Hospital', fee: 10000, fee_status: 'paid', fee_paid_amount: 8000 }),
        theCase({ facility: 'Sai Hospital', fee: 3000, fee_status: 'paid' }), // older record: paid in full
        theCase({ facility: 'Sai Hospital', fee: 2000, fee_status: 'unpaid', fee_paid_amount: 1500 }), // stale, ignored
      ],
    )
    const [sai] = monthlyStatements(lines, '2026-03')
    expect(sai).toMatchObject({ billed: 15500, paid: 11400, discount: 2100, outstanding: 2000 })
    const csv = statementToCsv(sai)
    expect(csv.split('\n')[0]).toBe('Date,Type,Patient,Service,Agreed,Paid,Status,Paid Date')
    expect(csv).toContain('Discount,2100')
  })
})

describe('receivedAmount', () => {
  it('is zero while unpaid and falls back to the agreed amount', () => {
    expect(receivedAmount(1000, 'unpaid', 800)).toBe(0)
    expect(receivedAmount(1000, 'paid', null)).toBe(1000)
    expect(receivedAmount(1000, 'paid', undefined)).toBe(1000)
    expect(receivedAmount(1000, 'paid', 800)).toBe(800)
  })
})
