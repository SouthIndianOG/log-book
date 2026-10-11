import { describe, expect, it } from 'vitest'
import { buildAutocomplete, normaliseFacility, SEED_FACILITIES } from './autocomplete'

describe('buildAutocomplete', () => {
  it('includes seeds, dedupes DB values case-insensitively, and floats frequently used values up', () => {
    const out = buildAutocomplete(SEED_FACILITIES, ['sai hospital', 'SAI HOSPITAL', 'Kims'], '', normaliseFacility)
    expect(out.filter((v) => v.toLowerCase() === 'sai hospital')).toHaveLength(1)
    expect(out[0]).toBe('Sai Hospital') // used twice, so ahead of unused seeds
    expect(out).toEqual(expect.arrayContaining([...SEED_FACILITIES, 'Kims']))
  })

  it('keeps curated order for seeds that have never been used', () => {
    expect(buildAutocomplete(SEED_FACILITIES, [], '')).toEqual(SEED_FACILITIES)
  })

  it('ranks prefix matches above substring matches, then by usage count', () => {
    const out = buildAutocomplete([], ['Care Plus', 'Care Plus', 'Care Plus', 'V Care Hospital', 'Carewell'], 'care')
    expect(out).toEqual(['Care Plus', 'Carewell', 'V Care Hospital'])
  })
})

describe('normaliseFacility', () => {
  it('keeps seed spelling regardless of typed case', () => {
    expect(normaliseFacility('gh hadagali')).toBe('GH Hadagali')
    expect(normaliseFacility('  new   clinic ')).toBe('New Clinic')
    expect(normaliseFacility('   ')).toBe('')
  })
})
