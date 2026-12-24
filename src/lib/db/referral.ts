import type { Case, ReferralOutcome } from './types'

export const REFERRAL_OUTCOMES: { value: ReferralOutcome; label: string }[] = [
  { value: 'delivered', label: 'Delivered' },
  { value: 'surgery_done', label: 'Surgery done' },
  { value: 'recovered_discharged', label: 'Recovered & discharged' },
  { value: 'died', label: 'Died' },
  { value: 'lost_to_follow_up', label: 'Lost to follow-up' },
  { value: 'still_admitted', label: 'Still admitted' },
]

export function referralOutcomeLabel(outcome: ReferralOutcome | null | undefined): string {
  return REFERRAL_OUTCOMES.find((o) => o.value === outcome)?.label ?? ''
}

/** A closed referral the user moved out of the Referred list. */
export function isReferralArchived(c: Pick<Case, 'referral_archived_date'>): boolean {
  return Boolean(c.referral_archived_date)
}

/** Only referrals with a final outcome can be archived. */
export function isFinalReferralOutcome(outcome: ReferralOutcome | null | undefined): boolean {
  return Boolean(outcome) && outcome !== 'still_admitted'
}

/** A referral is pending until a final outcome is recorded ("still admitted" is not final). */
export function isReferralPending(c: Pick<Case, 'status' | 'referral_outcome'>): boolean {
  return c.status === 'referred' && (!c.referral_outcome || c.referral_outcome === 'still_admitted')
}
