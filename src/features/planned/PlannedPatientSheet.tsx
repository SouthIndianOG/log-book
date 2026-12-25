import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { createRecord, deleteRecord, updateRecord } from '../../lib/sync/outbox'
import { todayISO } from '../../lib/date'
import {
  canonicalProcedure,
  getAutocompleteFacilities,
  getAutocompleteProcedures,
  normaliseFacility,
  toTitleCase,
} from '../../lib/db/autocomplete'
import type { PlannedSurgery } from '../../lib/db/types'
import { DEFAULT_FACILITY, rememberFacility } from '../cases/caseDetails'
import {
  CALL_AFTER_DAYS,
  callDateAfter,
  formatDateIN,
  STATUS_LABEL,
  whatsappNumber,
  whatsappPlanLink,
  WORKUP_ITEMS,
} from './plan'

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'
const LABEL_CLASS = 'block text-sm text-neutral-600 mb-1'

/** Add a patient to the surgery waitlist, or edit one (when `patient` is given). */
export function PlannedPatientSheet({
  userId,
  patient,
  onClose,
}: {
  userId: string
  patient?: PlannedSurgery
  onClose: () => void
}) {
  const [name, setName] = useState(patient?.patient_name ?? '')
  const [age, setAge] = useState(patient?.patient_age != null ? String(patient.patient_age) : '')
  const [phone, setPhone] = useState(patient?.patient_phone ?? '')
  const [ref, setRef] = useState(patient?.patient_ref ?? '')
  const [diagnosis, setDiagnosis] = useState(patient?.diagnosis ?? '')
  const [procedure, setProcedure] = useState(patient?.procedure ?? '')
  const [facility, setFacility] = useState(patient?.facility ?? DEFAULT_FACILITY)
  const [cost, setCost] = useState(patient?.cost != null ? String(patient.cost) : '')
  const [workupDone, setWorkupDone] = useState<string[]>(patient?.workup_done ?? [])
  const [nextCall, setNextCall] = useState(patient?.next_call_date ?? '')
  const [notes, setNotes] = useState(patient?.notes ?? '')
  const [saving, setSaving] = useState(false)

  const isClosed = patient?.status === 'done' || patient?.status === 'cancelled'

  function toggleWorkup(item: string) {
    setWorkupDone((list) => (list.includes(item) ? list.filter((i) => i !== item) : [...list, item]))
  }

  function formFields() {
    const hospital = normaliseFacility(facility)
    rememberFacility(hospital)
    return {
      patient_name: toTitleCase(name),
      patient_age: age ? parseInt(age, 10) : null,
      patient_phone: phone.trim() || null,
      patient_ref: ref.trim() || null,
      diagnosis: diagnosis.trim() ? toTitleCase(diagnosis) : null,
      procedure: procedure.trim() ? canonicalProcedure(procedure) : null,
      facility: hospital || null,
      cost: cost.trim() === '' ? null : Number(cost),
      workup_done: WORKUP_ITEMS.filter((i) => workupDone.includes(i)),
      next_call_date: nextCall || null,
      notes: notes.trim() || null,
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    if (patient) {
      await updateRecord('planned_surgeries', patient.id, formFields())
    } else {
      const now = new Date().toISOString()
      await createRecord('planned_surgeries', {
        id: crypto.randomUUID(),
        user_id: userId,
        ...formFields(),
        status: 'waiting',
        surgery_date: null,
        case_id: null,
        updated_at: now,
        created_at: now,
      })
    }
    setSaving(false)
    onClose()
  }

  /** Saves the form first, so the message and the Ward case use what's on screen. */
  async function saveThen(patch: Partial<PlannedSurgery>) {
    if (!patient) return
    await updateRecord('planned_surgeries', patient.id, { ...formFields(), ...patch })
  }

  function handleWhatsapp() {
    if (!patient) return
    // Open first, while the tap still counts as a user action, then save.
    const link = whatsappPlanLink({ ...patient, ...formFields() })
    if (link) window.open(link, '_blank', 'noopener')
    void saveThen({})
  }

  async function handleUnbook() {
    await saveThen({ status: 'waiting', surgery_date: null })
    onClose()
  }

  async function handleCancel() {
    if (!window.confirm('Cancel this planned surgery?')) return
    await saveThen({ status: 'cancelled' })
    onClose()
  }

  async function handleReopen() {
    await saveThen({ status: patient?.surgery_date ? 'booked' : 'waiting' })
    onClose()
  }

  /** Operated: opens a Ward case with these details and marks this one done. */
  async function handleAdmit() {
    if (!patient) return
    const fields = formFields()
    const admitDate = patient.surgery_date ?? todayISO()
    if (!window.confirm(`Admit ${fields.patient_name} to the Ward with surgery on ${formatDateIN(admitDate)}?`)) return
    const now = new Date().toISOString()
    const caseId = crypto.randomUUID()
    await createRecord('cases', {
      id: caseId,
      user_id: userId,
      patient_name: fields.patient_name,
      patient_age: fields.patient_age,
      patient_ref: fields.patient_ref,
      diagnosis: fields.diagnosis,
      procedure: fields.procedure,
      role: 'performed',
      admit_date: admitDate,
      status: 'active',
      hpe_status: 'none',
      facility: fields.facility,
      urgency: 'elective',
      updated_at: now,
      created_at: now,
    })
    await saveThen({ status: 'done', case_id: caseId })
    onClose()
  }

  async function handleDelete() {
    if (!patient || !window.confirm('Delete this patient from the list?')) return
    await deleteRecord('planned_surgeries', patient.id)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-1">
        {patient ? 'Planned surgery' : 'Add to surgery list'}
      </h2>
      {patient && (
        <p className="text-sm text-neutral-500 mb-4">
          {STATUS_LABEL[patient.status]}
          {patient.surgery_date && patient.status !== 'waiting' ? ` · ${formatDateIN(patient.surgery_date)}` : ''}
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="plan-name" className={LABEL_CLASS}>
              Patient name
            </label>
            <input
              id="plan-name"
              name="patientName"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="plan-age" className={LABEL_CLASS}>
              Age
            </label>
            <input
              id="plan-age"
              name="patientAge"
              type="number"
              min="0"
              max="120"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="plan-phone" className={LABEL_CLASS}>
              Phone
            </label>
            <input
              id="plan-phone"
              name="patientPhone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={INPUT_CLASS}
              placeholder="10-digit mobile"
            />
          </div>
          <div>
            <label htmlFor="plan-ref" className={LABEL_CLASS}>
              OPD no. (optional)
            </label>
            <input
              id="plan-ref"
              name="patientRef"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="plan-diagnosis" className={LABEL_CLASS}>
            Diagnosis
          </label>
          <input
            id="plan-diagnosis"
            name="diagnosis"
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            className={INPUT_CLASS}
            placeholder="e.g. Fibroid uterus with AUB"
          />
        </div>

        <Autocomplete
          id="plan-procedure"
          label="Procedure"
          placeholder="Search or select procedure..."
          loadSuggestions={getAutocompleteProcedures}
          value={procedure}
          onChange={setProcedure}
        />

        <div className="grid grid-cols-2 gap-2">
          <Autocomplete
            id="plan-facility"
            label="Hospital"
            placeholder="e.g. GH Hadagali"
            loadSuggestions={getAutocompleteFacilities}
            value={facility}
            onChange={setFacility}
          />
          <div>
            <label htmlFor="plan-cost" className={LABEL_CLASS}>
              Package quoted (₹)
            </label>
            <input
              id="plan-cost"
              name="cost"
              type="number"
              inputMode="decimal"
              min="0"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <span className={LABEL_CLASS}>Workup done</span>
          <div className="flex flex-wrap gap-1.5">
            {WORKUP_ITEMS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => toggleWorkup(item)}
                className={`text-sm px-3 py-1 rounded-full border ${
                  workupDone.includes(item)
                    ? 'bg-green-600 text-white border-green-600'
                    : 'bg-white text-neutral-600 border-neutral-300'
                }`}
              >
                {workupDone.includes(item) ? `${item} ✓` : item}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="plan-next-call" className={LABEL_CLASS}>
            Next follow-up call
          </label>
          <div className="flex gap-1.5 items-center">
            <input
              id="plan-next-call"
              name="nextCall"
              type="date"
              value={nextCall}
              onChange={(e) => setNextCall(e.target.value)}
              className={INPUT_CLASS}
            />
            {CALL_AFTER_DAYS.map(({ label, days }) => (
              <button
                key={label}
                type="button"
                onClick={() => setNextCall(callDateAfter(days))}
                className="text-xs px-2 py-2 rounded-lg border border-neutral-300 text-neutral-600 shrink-0"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="plan-notes" className={LABEL_CLASS}>
            Notes (optional)
          </label>
          <textarea
            id="plan-notes"
            name="notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50"
        >
          {saving ? 'Saving…' : patient ? 'Save changes' : 'Add to list'}
        </button>

        {patient && (
          <div className="space-y-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              onClick={handleWhatsapp}
              disabled={!whatsappNumber(phone)}
              className="w-full rounded-lg bg-green-600 text-white py-2.5 font-medium disabled:opacity-50"
            >
              {whatsappNumber(phone) ? 'Send plan on WhatsApp' : 'Add a 10-digit phone to send the plan'}
            </button>
            {!isClosed && (
              <button
                type="button"
                onClick={handleAdmit}
                className="w-full rounded-lg border border-neutral-900 text-neutral-900 py-2.5 font-medium"
              >
                Operated: admit to Ward
              </button>
            )}
            {patient.status === 'booked' && (
              <button type="button" onClick={handleUnbook} className="w-full text-sm text-neutral-600 underline">
                Take off the surgery day
              </button>
            )}
            {patient.status === 'cancelled' && (
              <button type="button" onClick={handleReopen} className="w-full text-sm text-neutral-600 underline">
                Put back on the list
              </button>
            )}
            {!isClosed && (
              <button type="button" onClick={handleCancel} className="w-full text-sm text-neutral-600 underline">
                Cancel surgery
              </button>
            )}
            <button type="button" onClick={handleDelete} className="w-full text-sm text-red-600 underline">
              Delete
            </button>
          </div>
        )}
      </form>
    </BottomSheet>
  )
}
