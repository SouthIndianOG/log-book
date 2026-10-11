import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { updateRecord } from '../../lib/sync/outbox'
import { todayISO } from '../../lib/date'
import {
  getAutocompleteReferralCentres,
  getAutocompleteReferralReasons,
  normaliseFacility,
  toTitleCase,
} from '../../lib/db/autocomplete'
import type { Case } from '../../lib/db/types'

/** Refer a case to a higher centre instead of discharging it. */
export function ReferSheet({ activeCase, onClose }: { activeCase: Case; onClose: () => void }) {
  const [referredDate, setReferredDate] = useState(todayISO())
  const [centre, setCentre] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    await updateRecord('cases', activeCase.id, {
      status: 'referred',
      referred_date: referredDate,
      referred_to: normaliseFacility(centre),
      referral_reason: reason.trim() ? toTitleCase(reason) : null,
      referral_outcome: null,
      referral_outcome_date: null,
      referral_outcome_notes: null,
    })
    setSaving(false)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-1">Refer {activeCase.patient_name}</h2>
      <p className="text-xs text-neutral-500 mb-3">
        The case leaves Active Cases and moves to the Referred list until you record the outcome.
      </p>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="refer-date" className="block text-sm text-neutral-600 mb-1">
            Date referred
          </label>
          <input
            id="refer-date"
            name="referredDate"
            type="date"
            required
            value={referredDate}
            onChange={(e) => setReferredDate(e.target.value)}
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-base"
          />
        </div>

        <Autocomplete
          id="refer-centre"
          label="Referred to (hospital)"
          placeholder="e.g. District Hospital Ballari"
          loadSuggestions={getAutocompleteReferralCentres}
          value={centre}
          onChange={setCentre}
        />

        <Autocomplete
          id="refer-reason"
          label="Reason for referral"
          placeholder="e.g. Needs NICU care"
          loadSuggestions={getAutocompleteReferralReasons}
          value={reason}
          onChange={setReason}
        />

        <button
          type="submit"
          disabled={saving || !centre.trim()}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Refer case'}
        </button>
      </form>
    </BottomSheet>
  )
}
