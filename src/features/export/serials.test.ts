import { describe, expect, it } from 'vitest'
import { assignSerials, describeProcedureCount, listProcedureVariants, summarizeProcedures } from './serials'

describe('assignSerials', () => {
  it('numbers rows oldest-first and counts per procedure case-insensitively', () => {
    const out = assignSerials([
      { date: '2026-03-05', procedure: 'LSCS' },
      { date: '2026-03-01', procedure: 'lscs' },
      { date: '2026-03-03', procedure: 'NVD' },
      { date: '2026-03-07', procedure: '' },
    ])
    const byDate = Object.fromEntries(out.map((r) => [r.date, r]))
    expect(byDate['2026-03-01']).toMatchObject({ rowNo: 1, procedureNo: 1 })
    expect(byDate['2026-03-03']).toMatchObject({ rowNo: 2, procedureNo: 1 })
    expect(byDate['2026-03-05']).toMatchObject({ rowNo: 3, procedureNo: 2 })
    expect(byDate['2026-03-07']).toMatchObject({ rowNo: 4, procedureNo: null })
  })

  it('keeps input order for same-date rows', () => {
    const out = assignSerials([
      { date: '2026-03-01', procedure: 'A' },
      { date: '2026-03-01', procedure: 'B' },
    ])
    expect(out.map((r) => r.procedure)).toEqual(['A', 'B'])
    expect(out.map((r) => r.rowNo)).toEqual([1, 2])
  })
})

describe('summarizeProcedures', () => {
  it('groups case-insensitively with role split, most frequent first', () => {
    const out = summarizeProcedures([
      { procedure: 'LSCS', role: 'performed' },
      { procedure: 'lscs', role: 'assisted' },
      { procedure: 'NVD', role: 'performed' },
      { procedure: '', role: 'performed' },
    ])
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({ label: 'LSCS', total: 2, performed: 1, assisted: 1, observed: 0 })
    expect(out[1]).toMatchObject({ label: 'NVD', total: 1 })
  })
})

describe('urgency / family planning split', () => {
  it('counts urgency and family planning per procedure and describes them', () => {
    const [lscs] = summarizeProcedures([
      { procedure: 'LSCS', role: 'performed', urgency: 'emergency', familyPlanning: 'ppiucd' },
      { procedure: 'LSCS', role: 'performed', urgency: 'elective', familyPlanning: 'sterilisation' },
      { procedure: 'lscs', role: 'assisted', urgency: 'emergency', familyPlanning: 'none' },
    ])
    expect(lscs).toMatchObject({ total: 3, emergency: 2, elective: 1, ppiucd: 1, sterilisation: 1 })
    expect(describeProcedureCount(lscs)).toBe('2 performed, 1 assisted · 2 emergency, 1 elective · 1 PPIUCD, 1 sterilisation')
  })
})

describe('listProcedureVariants', () => {
  it('groups spellings case-insensitively with the ids of the cases using them', () => {
    const out = listProcedureVariants([
      { id: 'a', procedure: 'LSCS' },
      { id: 'b', procedure: 'Lscs' },
      { id: 'c', procedure: 'Lscs With Ppiucd' },
      { id: 'd', procedure: null },
    ])
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({ key: 'lscs', count: 2, ids: ['a', 'b'] })
    expect(out[1].label).toBe('Lscs With Ppiucd')
  })
})
