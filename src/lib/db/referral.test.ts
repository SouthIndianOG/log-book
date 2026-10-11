import { describe, expect, it } from 'vitest'
import { isReferralPending } from './referral'

describe('isReferralPending', () => {
  it('is pending until a final outcome is recorded', () => {
    expect(isReferralPending({ status: 'referred', referral_outcome: null })).toBe(true)
    expect(isReferralPending({ status: 'referred', referral_outcome: 'still_admitted' })).toBe(true)
    expect(isReferralPending({ status: 'referred', referral_outcome: 'delivered' })).toBe(false)
  })

  it('never applies to cases that are not referred', () => {
    expect(isReferralPending({ status: 'active', referral_outcome: null })).toBe(false)
    expect(isReferralPending({ status: 'discharged', referral_outcome: null })).toBe(false)
  })
})
