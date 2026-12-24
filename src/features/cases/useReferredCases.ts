import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { isReferralArchived, isReferralPending } from '../../lib/db/referral'
import type { Case } from '../../lib/db/types'

export interface ReferredCases {
  /** Pending first (oldest referral first), then the closed ones, newest first. Excludes archived. */
  cases: Case[]
  /** Archived referrals, most recently archived first. */
  archived: Case[]
  pendingCount: number
}

export function useReferredCases(): ReferredCases {
  return (
    useLiveQuery(async () => {
      const all = await db.cases.where('status').equals('referred').toArray()
      const date = (c: Case) => c.referred_date ?? c.admit_date
      const cases = all.filter((c) => !isReferralArchived(c))
      const archived = all
        .filter(isReferralArchived)
        .sort((a, b) => ((a.referral_archived_date ?? '') < (b.referral_archived_date ?? '') ? 1 : -1))
      const pending = cases.filter(isReferralPending).sort((a, b) => (date(a) < date(b) ? -1 : 1))
      const closed = cases.filter((c) => !isReferralPending(c)).sort((a, b) => (date(a) < date(b) ? 1 : -1))
      return { cases: [...pending, ...closed], archived, pendingCount: pending.length }
    }, []) ?? { cases: [], archived: [], pendingCount: 0 }
  )
}
