import { Autocomplete, ChipAutocomplete } from '../../components/Autocomplete'
import {
  getAutocompleteComorbidities,
  getAutocompleteFacilities,
  toTitleCase,
} from '../../lib/db/autocomplete'
import type { FamilyPlanning, PrevDelivery, Urgency } from '../../lib/db/types'
import type { CaseDetailsValue } from './caseDetails'

const INPUT_CLASS = 'w-full rounded-lg border border-neutral-300 px-3 py-2 text-base'

const PREV_DELIVERY_OPTIONS: { value: PrevDelivery; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'prev_vd', label: 'Prev VD' },
  { value: 'prev_cs', label: 'Prev CS' },
]

const URGENCY_OPTIONS: { value: Urgency; label: string }[] = [
  { value: 'emergency', label: 'Emergency' },
  { value: 'elective', label: 'Elective' },
]

const FAMILY_PLANNING_OPTIONS: { value: FamilyPlanning; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'ppiucd', label: 'PPIUCD' },
  { value: 'sterilisation', label: 'Sterilisation' },
  { value: 'other', label: 'Other' },
]

function ChipRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T | null
  onChange: (next: T | null) => void
}) {
  return (
    <div>
      <span className="block text-sm text-neutral-600 mb-1">{label}</span>
      <div className="flex gap-2">
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(value === opt.value ? null : opt.value)}
            className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              value === opt.value
                ? 'bg-neutral-900 text-white border-neutral-900'
                : 'bg-white text-neutral-600 border-neutral-300'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function CaseDetailsFields({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string
  value: CaseDetailsValue
  onChange: (next: CaseDetailsValue) => void
}) {
  const set = <K extends keyof CaseDetailsValue>(key: K, v: CaseDetailsValue[K]) =>
    onChange({ ...value, [key]: v })

  return (
    <>
      <Autocomplete
        id={`${idPrefix}-facility`}
        label="Facility (where done)"
        placeholder="e.g. GH Hadagali"
        loadSuggestions={getAutocompleteFacilities}
        value={value.facility}
        onChange={(v) => set('facility', v)}
      />

      <ChipRow
        label="Urgency (surgery)"
        options={URGENCY_OPTIONS}
        value={value.urgency}
        onChange={(v) => set('urgency', v)}
      />

      <ChipRow
        label="Family planning"
        options={FAMILY_PLANNING_OPTIONS}
        value={value.familyPlanning}
        onChange={(v) => set('familyPlanning', v)}
      />

      <ChipAutocomplete
        id={`${idPrefix}-comorbidities`}
        label="Co-morbidities"
        placeholder="Type or pick, e.g. Hypertension"
        loadSuggestions={getAutocompleteComorbidities}
        values={value.comorbidities}
        onChange={(v) => set('comorbidities', v)}
        normalise={toTitleCase}
      />

      <fieldset className="rounded-lg border border-neutral-200 p-3 space-y-2">
        <legend className="px-1 text-sm text-neutral-600">Obstetric index</legend>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['gravida', 'G'],
              ['parity', 'P'],
              ['living', 'L'],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`${idPrefix}-${key}`} className="block text-xs text-neutral-500 mb-1">
                {label}
              </label>
              <input
                id={`${idPrefix}-${key}`}
                name={`${idPrefix}-${key}`}
                type="number"
                inputMode="numeric"
                min="0"
                max="20"
                value={value[key]}
                onChange={(e) => set(key, e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          {PREV_DELIVERY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => set('prevDelivery', value.prevDelivery === opt.value ? null : opt.value)}
              className={`flex-1 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                value.prevDelivery === opt.value
                  ? 'bg-neutral-900 text-white border-neutral-900'
                  : 'bg-white text-neutral-600 border-neutral-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor={`${idPrefix}-ga`} className="block text-xs text-neutral-500 mb-1">
            Current gestational age
          </label>
          <input
            id={`${idPrefix}-ga`}
            name={`${idPrefix}-ga`}
            value={value.ga}
            onChange={(e) => set('ga', e.target.value)}
            className={INPUT_CLASS}
            placeholder="e.g. 38w 2d"
          />
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-2 items-end">
        <div>
          <label htmlFor={`${idPrefix}-fee`} className="block text-sm text-neutral-600 mb-1">
            Fee agreed (optional)
          </label>
          <input
            id={`${idPrefix}-fee`}
            name={`${idPrefix}-fee`}
            type="number"
            inputMode="decimal"
            min="0"
            value={value.fee}
            onChange={(e) => set('fee', e.target.value)}
            className={INPUT_CLASS}
            placeholder="₹"
          />
        </div>
        <button
          type="button"
          disabled={value.fee.trim() === ''}
          onClick={() => set('feeStatus', value.feeStatus === 'paid' ? 'unpaid' : 'paid')}
          className={`py-2 text-sm font-medium rounded-lg border transition-colors disabled:opacity-40 ${
            value.feeStatus === 'paid'
              ? 'bg-green-600 text-white border-green-600'
              : 'bg-white text-neutral-600 border-neutral-300'
          }`}
        >
          {value.feeStatus === 'paid' ? 'Paid on the spot ✓' : 'Paid on the spot?'}
        </button>
      </div>
    </>
  )
}
