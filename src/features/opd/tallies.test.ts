import { describe, expect, it } from 'vitest'
import { opdTallies } from './tallies'
import type { OpdEntry } from '../../lib/db/types'

function entry(over: Partial<OpdEntry>): OpdEntry {
  return {
    id: crypto.randomUUID(),
    user_id: 'u',
    procedure_type: 'usg',
    patient_name: 'P',
    entry_date: '2026-03-10',
    updated_at: '',
    created_at: '',
    ...over,
  }
}

describe('opdTallies', () => {
  const entries = [
    entry({ entry_date: '2026-03-10', facility: 'GH Hadagali' }),
    entry({ entry_date: '2026-03-10', procedure_type: 'mtp', facility: 'Sai Hospital' }),
    entry({ entry_date: '2026-03-02', facility: 'GH Hadagali' }),
    entry({ entry_date: '2026-02-28', facility: 'GH Hadagali' }),
  ]

  it('counts today and this month by type', () => {
    const t = opdTallies(entries, '2026-03-10')
    expect(t.today).toMatchObject({ usg: 1, mtp: 1 })
    expect(t.month).toMatchObject({ usg: 2, mtp: 1 })
    expect(t.todayTotal).toBe(2)
    expect(t.monthTotal).toBe(3)
  })

  it('filters by facility case-insensitively', () => {
    const t = opdTallies(entries, '2026-03-10', 'gh hadagali')
    expect(t.monthTotal).toBe(2)
    expect(t.today.mtp).toBe(0)
  })
})
