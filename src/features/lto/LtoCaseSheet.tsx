import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { createRecord, deleteRecord, updateRecord } from '../../lib/sync/outbox'
import { todayISO } from '../../lib/date'
import { normaliseFacility, toTitleCase } from '../../lib/db/autocomplete'
import type { LtoCase, LtoMethod } from '../../lib/db/types'
import { ANAESTHESIA_OPTIONS, COMPLICATION_OPTIONS, getAutocompleteLtoPlaces, METHOD_LABEL } from './lto'

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'
const LABEL_CLASS = 'block text-sm text-neutral-600 mb-1'
const LAST_PLACE_KEY = 'lto:lastPlace'

function chipClass(on: boolean) {
  return `text-sm px-3 py-1 rounded-full border ${
    on ? 'bg-neutral-900 text-white border-neutral-900' : 'bg-white text-neutral-600 border-neutral-300'
  }`
}

/** Log an LTO case, or edit one (when `lto` is given). */
export function LtoCaseSheet({ userId, lto, onClose }: { userId: string; lto?: LtoCase; onClose: () => void }) {
  const [date, setDate] = useState(lto?.case_date ?? todayISO())
  const [name, setName] = useState(lto?.patient_name ?? '')
  const [age, setAge] = useState(lto?.patient_age != null ? String(lto.patient_age) : '')
  const [parity, setParity] = useState(lto?.parity ?? '')
  const [living, setLiving] = useState(lto?.living_children != null ? String(lto.living_children) : '')
  const [place, setPlace] = useState(lto?.facility ?? localStorage.getItem(LAST_PLACE_KEY) ?? '')
  const [ipNo, setIpNo] = useState(lto?.ip_number ?? '')
  const [method, setMethod] = useState<LtoMethod | null>(lto?.method ?? null)
  const [anaesthesia, setAnaesthesia] = useState(lto?.anaesthesia ?? '')
  const [complication, setComplication] = useState(lto?.complication ?? '')
  const [followUp, setFollowUp] = useState(lto?.follow_up ?? '')
  const [independent, setIndependent] = useState(lto?.independent ?? true)
  const [notes, setNotes] = useState(lto?.notes ?? '')
  const [saving, setSaving] = useState(false)

  function formFields() {
    const facility = normaliseFacility(place)
    if (facility) localStorage.setItem(LAST_PLACE_KEY, facility)
    return {
      case_date: date,
      patient_name: toTitleCase(name),
      patient_age: age ? parseInt(age, 10) : null,
      parity: parity.trim().toUpperCase() || null,
      living_children: living ? parseInt(living, 10) : null,
      facility: facility || null,
      ip_number: ipNo.trim() || null,
      method,
      anaesthesia: anaesthesia.trim() || null,
      complication: complication.trim() || null,
      follow_up: followUp.trim() || null,
      independent,
      notes: notes.trim() || null,
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    if (lto) {
      await updateRecord('lto_cases', lto.id, formFields())
    } else {
      const now = new Date().toISOString()
      await createRecord('lto_cases', {
        id: crypto.randomUUID(),
        user_id: userId,
        ...formFields(),
        updated_at: now,
        created_at: now,
      })
    }
    setSaving(false)
    onClose()
  }

  async function handleDelete() {
    if (!lto || !window.confirm('Delete this LTO case?')) return
    await deleteRecord('lto_cases', lto.id)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-4">{lto ? 'LTO case' : 'Log LTO case'}</h2>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="lto-date" className={LABEL_CLASS}>
            Date
          </label>
          <input
            id="lto-date"
            name="caseDate"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="lto-name" className={LABEL_CLASS}>
              Patient name
            </label>
            <input
              id="lto-name"
              name="patientName"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="lto-age" className={LABEL_CLASS}>
              Age
            </label>
            <input
              id="lto-age"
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
            <label htmlFor="lto-parity" className={LABEL_CLASS}>
              Parity
            </label>
            <input
              id="lto-parity"
              name="parity"
              value={parity}
              onChange={(e) => setParity(e.target.value)}
              className={INPUT_CLASS}
              placeholder="e.g. P2L2"
            />
          </div>
          <div>
            <label htmlFor="lto-living" className={LABEL_CLASS}>
              Living children
            </label>
            <input
              id="lto-living"
              name="livingChildren"
              type="number"
              min="0"
              max="20"
              value={living}
              onChange={(e) => setLiving(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Autocomplete
            id="lto-place"
            label="Hospital / camp"
            placeholder="e.g. GH Hadagali"
            loadSuggestions={getAutocompleteLtoPlaces}
            value={place}
            onChange={setPlace}
          />
          <div>
            <label htmlFor="lto-ip" className={LABEL_CLASS}>
              IP no.
            </label>
            <input
              id="lto-ip"
              name="ipNumber"
              value={ipNo}
              onChange={(e) => setIpNo(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <span className={LABEL_CLASS}>Method</span>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(METHOD_LABEL) as LtoMethod[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(method === m ? null : m)}
                className={chipClass(method === m)}
              >
                {METHOD_LABEL[m]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="lto-anaesthesia" className={LABEL_CLASS}>
            Anaesthesia
          </label>
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {ANAESTHESIA_OPTIONS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAnaesthesia(anaesthesia === a ? '' : a)}
                className={chipClass(anaesthesia === a)}
              >
                {a}
              </button>
            ))}
          </div>
          <input
            id="lto-anaesthesia"
            name="anaesthesia"
            value={anaesthesia}
            onChange={(e) => setAnaesthesia(e.target.value)}
            className={INPUT_CLASS}
            placeholder="Or type, e.g. drugs and doses"
          />
        </div>

        <div>
          <label htmlFor="lto-complication" className={LABEL_CLASS}>
            Complication (blank = nil)
          </label>
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {COMPLICATION_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setComplication(complication === c ? '' : c)}
                className={chipClass(complication === c)}
              >
                {c}
              </button>
            ))}
          </div>
          <input
            id="lto-complication"
            name="complication"
            value={complication}
            onChange={(e) => setComplication(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="lto-followup" className={LABEL_CLASS}>
            Follow-up
          </label>
          <input
            id="lto-followup"
            name="followUp"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            className={INPUT_CLASS}
            placeholder="e.g. Day 7: wound healthy"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <input type="checkbox" checked={independent} onChange={(e) => setIndependent(e.target.checked)} />
          Done independently (counts toward 60)
        </label>

        <div>
          <label htmlFor="lto-notes" className={LABEL_CLASS}>
            Notes (optional, not exported)
          </label>
          <textarea
            id="lto-notes"
            name="notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <button
          type="submit"
          disabled={saving || !name.trim() || !date}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50"
        >
          {saving ? 'Saving…' : lto ? 'Save changes' : 'Save case'}
        </button>

        {lto && (
          <button type="button" onClick={handleDelete} className="w-full text-sm text-red-600 underline">
            Delete
          </button>
        )}
      </form>
    </BottomSheet>
  )
}
