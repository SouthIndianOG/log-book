import { describe, expect, it } from 'vitest'
import { isFinalReferralOutcome, isReferralArchived, isReferralPending } from './referral'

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

describe('referral archive', () => {
  it('only final outcomes can be archived', () => {
    expect(isFinalReferralOutcome(null)).toBe(false)
    expect(isFinalReferralOutcome('still_admitted')).toBe(false)
    expect(isFinalReferralOutcome('recovered_discharged')).toBe(true)
  })

  it('is archived once an archive date is set', () => {
    expect(isReferralArchived({ referral_archived_date: null })).toBe(false)
    expect(isReferralArchived({})).toBe(false)
    expect(isReferralArchived({ referral_archived_date: '2026-12-24' })).toBe(true)
  })
})
