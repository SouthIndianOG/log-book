import type { ExportRow } from './useExportRows'

const URGENCY_LABELS = { emergency: 'Emergency', elective: 'Elective' } as const
const FAMILY_PLANNING_LABELS = {
  none: 'None',
  ppiucd: 'PPIUCD',
  sterilisation: 'Sterilisation',
  other: 'Other',
} as const

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

export function rowsToCsv(rows: ExportRow[]): string {
  const header = [
    'S.No',
    'Procedure No',
    'Date',
    'Mode',
    'Patient Ref',
    'Patient Name',
    'Age',
    'Diagnosis',
    'Procedure Performed',
    'Surgical Role',
    'Fellowship Tag',
    'Findings / Outcome',
    'Complications',
    'HPE Status / Notes',
    'Facility',
    'Co-morbidities',
    'Obstetric Index',
    'Urgency',
    'Family Planning',
  ]

  const lines = [header.map(csvEscape).join(',')]
  for (const r of rows) {
    lines.push(
      [
        String(r.rowNo),
        r.procedureNo != null ? String(r.procedureNo) : '',
        r.date,
        r.mode,
        r.patientRef,
        r.patientName,
        r.patientAge,
        r.diagnosis,
        r.procedure,
        r.role,
        r.fellowshipTag,
        r.findingsOutcome,
        r.complications,
        r.hpeStatus,
        r.facility,
        r.comorbidities,
        r.obstetricIndex,
        r.urgency ? URGENCY_LABELS[r.urgency] : '',
        r.familyPlanning ? FAMILY_PLANNING_LABELS[r.familyPlanning] : '',
      ]
        .map(csvEscape)
        .join(','),
    )
  }
  return lines.join('\n')
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
