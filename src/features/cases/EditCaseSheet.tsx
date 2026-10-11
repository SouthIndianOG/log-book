import { useState, type FormEvent } from 'react'
import { BottomSheet } from '../../components/BottomSheet'
import { Autocomplete } from '../../components/Autocomplete'
import { updateRecord } from '../../lib/sync/outbox'
import { getAutocompleteProcedures, toTitleCase } from '../../lib/db/autocomplete'
import type { Case } from '../../lib/db/types'
import { CaseDetailsFields } from './CaseDetailsFields'
import {
  caseDetailsFromCase,
  caseDetailsToFields,
  rememberFacility,
  type CaseDetailsValue,
} from './caseDetails'

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'

export function EditCaseSheet({
  activeCase,
  onClose,
}: {
  activeCase: Case
  onClose: () => void
}) {
  const [patientName, setPatientName] = useState(activeCase.patient_name)
  const [patientAge, setPatientAge] = useState(
    activeCase.patient_age != null ? String(activeCase.patient_age) : '',
  )
  const [patientRef, setPatientRef] = useState(activeCase.patient_ref ?? '')
  const [diagnosis, setDiagnosis] = useState(activeCase.diagnosis ?? '')
  const [procedure, setProcedure] = useState(activeCase.procedure ?? '')
  const [details, setDetails] = useState<CaseDetailsValue>(() => caseDetailsFromCase(activeCase))
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    const detailFields = caseDetailsToFields(details, activeCase)
    rememberFacility(detailFields.facility ?? '')
    await updateRecord('cases', activeCase.id, {
      patient_name: patientName.trim(),
      patient_age: patientAge ? parseInt(patientAge, 10) : null,
      patient_ref: patientRef.trim() || null,
      diagnosis: diagnosis.trim() ? toTitleCase(diagnosis) : null,
      procedure: procedure.trim() ? toTitleCase(procedure) : null,
      ...detailFields,
    })
    setSaving(false)
    onClose()
  }

  return (
    <BottomSheet onClose={onClose}>
      <h2 className="text-base font-medium text-neutral-900 mb-4">Edit case</h2>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="edit-case-name" className="block text-sm text-neutral-600 mb-1">
              Patient name
            </label>
            <input
              id="edit-case-name"
              name="patientName"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label htmlFor="edit-case-age" className="block text-sm text-neutral-600 mb-1">
              Age
            </label>
            <input
              id="edit-case-age"
              name="patientAge"
              type="number"
              min="0"
              max="120"
              value={patientAge}
              onChange={(e) => setPatientAge(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label htmlFor="edit-case-ref" className="block text-sm text-neutral-600 mb-1">
            Patient ref / IPD No.
          </label>
          <input
            id="edit-case-ref"
            name="patientRef"
            value={patientRef}
            onChange={(e) => setPatientRef(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor="edit-case-diagnosis" className="block text-sm text-neutral-600 mb-1">
            Diagnosis / indication
          </label>
          <input
            id="edit-case-diagnosis"
            name="diagnosis"
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <Autocomplete
          id="edit-case-procedure"
          label="Procedure"
          loadSuggestions={getAutocompleteProcedures}
          value={procedure}
          onChange={setProcedure}
        />

        <CaseDetailsFields idPrefix="edit-case" value={details} onChange={setDetails} />

        <button
          type="submit"
          disabled={saving || !patientName.trim()}
          className="w-full rounded-lg bg-neutral-900 text-white py-2.5 font-medium disabled:opacity-50 mt-2"
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>
    </BottomSheet>
  )
}
