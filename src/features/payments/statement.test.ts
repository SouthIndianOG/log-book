import { describe, expect, it } from 'vitest'
import { buildLines, monthlyStatements } from './statement'
import type { Case, HospitalVisit } from '../../lib/db/types'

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
})
