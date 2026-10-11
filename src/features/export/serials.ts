export interface SerialInput {
  date: string
  procedure: string
}

export interface Serials {
  /** 1..N across the whole logbook, in date order (oldest = 1). */
  rowNo: number
  /** Running count within the same procedure (case-insensitive), in date order. Null when no procedure. */
  procedureNo: number | null
}

export function procedureKey(procedure: string): string {
  return procedure.trim().toLowerCase()
}

/**
 * Numbers rows oldest-first. Ties on date keep input order (stable sort), so
 * numbers never change between renders. Returns rows in ascending order;
 * callers filter afterwards so serials stay stable under filtering.
 */
export function assignSerials<T extends SerialInput>(rows: T[]): (T & Serials)[] {
  const sorted = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (a.row.date < b.row.date ? -1 : a.row.date > b.row.date ? 1 : a.index - b.index))

  const perProcedure = new Map<string, number>()
  return sorted.map(({ row }, i) => {
    const key = procedureKey(row.procedure)
    let procedureNo: number | null = null
    if (key) {
      procedureNo = (perProcedure.get(key) ?? 0) + 1
      perProcedure.set(key, procedureNo)
    }
    return { ...row, rowNo: i + 1, procedureNo }
  })
}

export interface ProcedureCount {
  key: string
  label: string
  total: number
  performed: number
  assisted: number
  observed: number
  emergency: number
  elective: number
  ppiucd: number
  sterilisation: number
}

/** Counts rows per procedure (case-insensitive), most frequent first. */
export function summarizeProcedures(
  rows: { procedure: string; role: string; urgency?: string; familyPlanning?: string }[],
): ProcedureCount[] {
  const map = new Map<string, ProcedureCount>()
  for (const r of rows) {
    const key = procedureKey(r.procedure)
    if (!key) continue
    let entry = map.get(key)
    if (!entry) {
      entry = {
        key,
        label: r.procedure.trim(),
        total: 0,
        performed: 0,
        assisted: 0,
        observed: 0,
        emergency: 0,
        elective: 0,
        ppiucd: 0,
        sterilisation: 0,
      }
      map.set(key, entry)
    }
    entry.total += 1
    if (r.role === 'performed' || r.role === 'assisted' || r.role === 'observed') entry[r.role] += 1
    if (r.urgency === 'emergency' || r.urgency === 'elective') entry[r.urgency] += 1
    if (r.familyPlanning === 'ppiucd' || r.familyPlanning === 'sterilisation') entry[r.familyPlanning] += 1
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label))
}

/** "30 emergency, 12 elective · 8 PPIUCD" - the detail line under a procedure count. */
export function describeProcedureCount(p: ProcedureCount): string {
  const roles = [
    p.performed ? `${p.performed} performed` : '',
    p.assisted ? `${p.assisted} assisted` : '',
    p.observed ? `${p.observed} observed` : '',
  ].filter(Boolean)
  const urgency = [p.emergency ? `${p.emergency} emergency` : '', p.elective ? `${p.elective} elective` : ''].filter(Boolean)
  const fp = [p.ppiucd ? `${p.ppiucd} PPIUCD` : '', p.sterilisation ? `${p.sterilisation} sterilisation` : ''].filter(Boolean)
  return [roles.join(', '), urgency.join(', '), fp.join(', ')].filter(Boolean).join(' · ')
}

export interface ProcedureVariant {
  key: string
  label: string
  count: number
  ids: string[]
}

/**
 * Every distinct procedure spelling (case-insensitive), with the ids of the
 * cases using it - the input for the merge-names tool. Most used first.
 */
export function listProcedureVariants(cases: { id: string; procedure?: string | null }[]): ProcedureVariant[] {
  const map = new Map<string, ProcedureVariant>()
  for (const c of cases) {
    const label = c.procedure?.trim()
    if (!label) continue
    const key = procedureKey(label)
    const v = map.get(key) ?? { key, label, count: 0, ids: [] }
    v.count += 1
    v.ids.push(c.id)
    map.set(key, v)
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}
