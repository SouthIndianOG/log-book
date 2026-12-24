import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { updateRecord } from '../../lib/sync/outbox'
import { todayISO } from '../../lib/date'
import { REFERRAL_OUTCOMES, isFinalReferralOutcome, isReferralArchived } from '../../lib/db/referral'
import type { Case, ReferralOutcome } from '../../lib/db/types'

/** Record (or change) what happened to a referred patient at the higher centre. */
export function ReferralOutcomeSheet({ referredCase, onClose }: { referredCase: Case; onClose: () => void }) {
  const [outcome, setOutcome] = useState<ReferralOutcome | null>(referredCase.referral_outcome ?? null)
  const [outcomeDate, setOutcomeDate] = useState(referredCase.referral_outcome_date ?? todayISO())
  const [notes, setNotes] = useState(referredCase.referral_outcome_notes ?? '')
  const [saving, setSaving] = useState(false)

  const archived = isReferralArchived(referredCase)

  async function save(archive: boolean) {
    setSaving(true)
    await updateRecord('cases', referredCase.id, {
      referral_outcome: outcome,
      referral_outcome_date: outcome ? outcomeDate : null,
      referral_outcome_notes: notes.trim() || null,
      ...(archive ? { referral_archived_date: todayISO() } : {}),
    })
    setSaving(false)
    onClose()
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    void save(false)
  }

  async function handleRestore() {
    await updateRecord('cases', referredCase.id, { referral_archived_date: null })
    onClose()
  }

  // Undo for a referral made by mistake: back to the active list.
  async function handleReturnToActive() {
    if (!window.confirm('Move this case back to Active Cases and clear the referral?')) return
    await updateRecord('cases', referredCase.id, {
      status: 'active',
      referred_date: null,
      referred_to: null,
      referral_reason: null,
      referral_outcome: null,
      referral_outcome_date: null,
      referral_outcome_notes: null,
      ...(referredCase.referral_archived_date ? { referral_archived_date: null } : {}),
    })
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900">{referredCase.patient_name}</h2>
      <p className="text-sm text-neutral-500 mb-4">
        Referred to {referredCase.referred_to || 'higher centre'}
        {referredCase.referred_date ? ` on ${referredCase.referred_date}` : ''}
        {referredCase.referral_reason ? ` · ${referredCase.referral_reason}` : ''}
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <span className="block text-sm text-neutral-600 mb-1">Outcome at the higher centre</span>
          <div className="flex flex-wrap gap-1.5">
            {REFERRAL_OUTCOMES.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => setOutcome(outcome === o.value ? null : o.value)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                  outcome === o.value
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-white text-neutral-700 border-neutral-300'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="referral-outcome-date" className="block text-sm text-neutral-600 mb-1">
            Outcome date
          </label>
          <input
            id="referral-outcome-date"
            name="outcomeDate"
            type="date"
            value={outcomeDate}
            onChange={(e) => setOutcomeDate(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-base"
          />
        </div>

        <div>
          <label htmlFor="referral-outcome-notes" className="block text-sm text-neutral-600 mb-1">
            Notes (optional)
          </label>
          <textarea
            id="referral-outcome-notes"
            name="outcomeNotes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-base"
            placeholder="e.g. Baby in NICU 5 days, discharged well"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save outcome'}
        </button>
        {archived ? (
          <button
            type="button"
            onClick={() => void handleRestore()}
            className="w-full rounded-lg border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700"
          >
            Restore to Referred list
          </button>
        ) : (
          <button
            type="button"
            disabled={saving || !isFinalReferralOutcome(outcome)}
            onClick={() => void save(true)}
            className="w-full rounded-lg border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700 disabled:opacity-40"
          >
            Save and move to archive
          </button>
        )}
        {!archived && (
          <button type="button" onClick={() => void handleReturnToActive()} className="w-full text-sm text-neutral-500 underline">
            Referred by mistake - move back to Active
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
