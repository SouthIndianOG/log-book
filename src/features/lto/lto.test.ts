import { describe, expect, it } from 'vitest'
import type { LtoCase } from '../../lib/db/types'
import { LTO_EXPORT_COLUMNS, LTO_TARGET, ltoProgress, ltoToCsv, ltoToTsv, numberCases } from './lto'

function lto(over: Partial<LtoCase>): LtoCase {
  return {
    id: 'l-1',
    user_id: 'user-1',
    case_date: '2026-12-29',
    patient_name: 'Lakshmi',
    independent: true,
    updated_at: '2026-12-29T00:00:00Z',
    created_at: '2026-12-29T00:00:00Z',
    ...over,
  }
}

describe('progress toward 60', () => {
  it('counts only independent cases', () => {
    const p = ltoProgress([lto({ id: 'a' }), lto({ id: 'b', independent: false }), lto({ id: 'c' })])
    expect(p).toEqual({ independent: 2, total: 3, remaining: LTO_TARGET - 2, percent: 3 })
  })

  it('stops at the target', () => {
    const many = Array.from({ length: 65 }, (_, i) => lto({ id: String(i) }))
    expect(ltoProgress(many)).toMatchObject({ remaining: 0, percent: 100 })
  })
})

describe('case numbers', () => {
  it('numbers independent cases in date order and skips supervised ones', () => {
    const numbered = numberCases([
      lto({ id: 'late', case_date: '2027-01-05' }),
      lto({ id: 'sup', case_date: '2026-12-28', independent: false }),
      lto({ id: 'early', case_date: '2026-12-29' }),
    ])
    expect(numbered.map(({ lto, caseNo }) => [lto.id, caseNo])).toEqual([
      ['sup', null],
      ['early', 1],
      ['late', 2],
    ])
  })

  it('breaks same-day ties by when the case was logged', () => {
    const numbered = numberCases([
      lto({ id: 'second', created_at: '2026-12-29T10:00:00Z' }),
      lto({ id: 'first', created_at: '2026-12-29T09:00:00Z' }),
    ])
    expect(numbered.map(({ lto }) => lto.id)).toEqual(['first', 'second'])
  })
})

describe('DSO export', () => {
  const full = lto({
    patient_name: 'Lakshmi',
    patient_age: 28,
    parity: 'P2L2',
    living_children: 2,
    facility: 'PHC Itagi camp',
    ip_number: '1234',
    method: 'ring',
    anaesthesia: 'Local + sedation',
    follow_up: 'Day 7: healthy',
  })

  it('has one value per column, with nil for no complication', () => {
    const tsv = ltoToTsv([full], { independentOnly: true }).split('\n')
    expect(tsv[0].split('\t')).toEqual(LTO_EXPORT_COLUMNS.map((c) => c.header))
    expect(tsv[1].split('\t')).toEqual([
      '1',
      '29-12-2026',
      'Lakshmi',
      '28',
      'P2L2',
      '2',
      'PHC Itagi camp',
      '1234',
      'Ring',
      'Local + sedation',
      'Nil',
      'Day 7: healthy',
    ])
  })

  it('keeps tabs and line breaks inside a value from breaking the pasted table', () => {
    const tsv = ltoToTsv([lto({ follow_up: 'Day 7\tok\nreview' })], { independentOnly: true })
    expect(tsv.split('\n')).toHaveLength(2)
    expect(tsv.split('\n')[1].split('\t')).toHaveLength(LTO_EXPORT_COLUMNS.length)
  })

  it('leaves out supervised cases unless asked', () => {
    const cases = [full, lto({ id: 's', independent: false })]
    expect(ltoToCsv(cases, { independentOnly: true }).split('\n')).toHaveLength(2)
    expect(ltoToCsv(cases, { independentOnly: false }).split('\n')).toHaveLength(3)
  })

  it('quotes CSV values with commas', () => {
    const csv = ltoToCsv([lto({ facility: 'Camp, Itagi' })], { independentOnly: true })
    expect(csv.split('\n')[1]).toContain('"Camp, Itagi"')
  })
})
