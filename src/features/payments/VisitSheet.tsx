import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { createRecord, deleteRecord, updateRecord } from '../../lib/sync/outbox'
import { todayISO } from '../../lib/date'
import { getAutocompleteFacilities, normaliseFacility, toTitleCase } from '../../lib/db/autocomplete'
import type { HospitalVisit, PaymentStatus } from '../../lib/db/types'
import { getLastFacility, rememberFacility } from '../cases/caseDetails'

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'

/** Add (or edit, when `visit` is given) an OPD visit billed to a hospital. */
export function VisitSheet({
  userId,
  visit,
  onClose,
}: {
  userId: string
  visit?: HospitalVisit
  onClose: () => void
}) {
  const [hospital, setHospital] = useState(visit?.hospital ?? getLastFacility())
  const [visitDate, setVisitDate] = useState(visit?.visit_date ?? todayISO())
  const [patientName, setPatientName] = useState(visit?.patient_name ?? '')
  const [patientRef, setPatientRef] = useState(visit?.patient_ref ?? '')
  const [service, setService] = useState(visit?.service ?? '')
  const [amount, setAmount] = useState(visit ? String(visit.amount) : '')
  const [status, setStatus] = useState<PaymentStatus>(visit?.payment_status ?? 'unpaid')
  // Blank = paid in full (the agreed fee)
  const [paidAmount, setPaidAmount] = useState(visit?.paid_amount != null ? String(visit.paid_amount) : '')
  const [notes, setNotes] = useState(visit?.notes ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const hospitalName = normaliseFacility(hospital)
    rememberFacility(hospitalName)
    const agreed = Number(amount) || 0
    const paidNum = paidAmount.trim() === '' ? NaN : Number(paidAmount)
    const storedPaid = status === 'paid' && !Number.isNaN(paidNum) && paidNum !== agreed ? paidNum : null
    const fields = {
      hospital: hospitalName,
      visit_date: visitDate,
      patient_name: toTitleCase(patientName),
      patient_ref: patientRef.trim() || null,
      service: service.trim() ? toTitleCase(service) : null,
      amount: agreed,
      payment_status: status,
      paid_date: status === 'paid' ? (visit?.paid_date ?? visitDate) : null,
      // Only write the column when there is a different amount to store or clear
      ...(storedPaid != null || visit?.paid_amount != null ? { paid_amount: storedPaid } : {}),
      notes: notes.trim() || null,
    }
    if (visit) {
      await updateRecord('hospital_visits', visit.id, fields)
    } else {
      const now = new Date().toISOString()
      await createRecord('hospital_visits', {
        id: crypto.randomUUID(),
        user_id: userId,
        ...fields,
        updated_at: now,
        created_at: now,
      })
    }
    setSaving(false)
    onClose()
  }

  async function handleDelete() {
    if (!visit || !window.confirm('Delete this visit?')) return
    await deleteRecord('hospital_visits', visit.id)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-4">{visit ? 'Edit OPD visit' : 'Add OPD visit'}</h2>
      <form onSubmit={handleSubmit} className="space-y-3">
        <Autocomplete
          id="visit-hospital"
          label="Hospital"
          placeholder="e.g. GH Hadagali"
          loadSuggestions={getAutocompleteFacilities}
          value={hospital}
          onChange={setHospital}
        />

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="visit-date" className="block text-sm text-neutral-600 mb-1">
              Visit date
            </label>
            <input
              id="visit-date"
              name="visitDate"
              type="date"
              required
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="visit-amount" className="block text-sm text-neutral-600 mb-1">
              Fee agreed (₹)
            </label>
            <input
              id="visit-amount"
              name="amount"
              type="number"
              inputMode="decimal"
              min="0"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="visit-patient" className="block text-sm text-neutral-600 mb-1">
              Patient name
            </label>
            <input
              id="visit-patient"
              name="patientName"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="visit-ref" className="block text-sm text-neutral-600 mb-1">
              OPD no. (optional)
            </label>
            <input
              id="visit-ref"
              name="patientRef"
              value={patientRef}
              onChange={(e) => setPatientRef(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="visit-service" className="block text-sm text-neutral-600 mb-1">
            Service (optional)
          </label>
          <input
            id="visit-service"
            name="service"
            value={service}
            onChange={(e) => setService(e.target.value)}
            className={INPUT_CLASS}
            placeholder="e.g. ANC consult, Pap smear"
          />
        </div>

        <div>
          <label htmlFor="visit-notes" className="block text-sm text-neutral-600 mb-1">
            Notes (optional)
          </label>
          <input
            id="visit-notes"
            name="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <button
          type="button"
          onClick={() => setStatus(status === 'paid' ? 'unpaid' : 'paid')}
          className={`w-full py-2 text-sm font-medium rounded-lg border transition-colors ${
            status === 'paid'
              ? 'bg-green-600 text-white border-green-600'
              : 'bg-white text-neutral-600 border-neutral-300'
          }`}
        >
          {status === 'paid' ? 'Paid on the spot ✓' : 'Paid on the spot?'}
        </button>

        {status === 'paid' && (
          <div>
            <label htmlFor="visit-paid-amount" className="block text-sm text-neutral-600 mb-1">
              Amount paid (₹), if different from agreed
            </label>
            <input
              id="visit-paid-amount"
              name="paidAmount"
              type="number"
              inputMode="decimal"
              min="0"
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
              className={INPUT_CLASS}
              placeholder={amount ? `₹${amount}` : '₹'}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={saving || !hospital.trim() || !patientName.trim() || amount === ''}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50"
        >
          {saving ? 'Saving…' : visit ? 'Save changes' : 'Add visit'}
        </button>
        {visit && (
          <button type="button" onClick={handleDelete} className="w-full text-sm text-red-600 underline">
            Delete visit
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
