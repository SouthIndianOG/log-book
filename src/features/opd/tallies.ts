import { facilityKey } from '../payments/statement'
import type { OpdEntry, OpdProcedureType } from '../../lib/db/types'

export type TypeCounts = Record<OpdProcedureType, number>

export interface OpdTallies {
  today: TypeCounts
  month: TypeCounts
  todayTotal: number
  monthTotal: number
}

function emptyCounts(): TypeCounts {
  return { usg: 0, mtp: 0, contraception: 0, gdm: 0, ectopic_hcg: 0, other: 0 }
}

/**
 * Today and this-month OPD counts per type. `today` is a YYYY-MM-DD string;
 * `facility` is a case-insensitive facility key (empty = all facilities).
 */
export function opdTallies(entries: OpdEntry[], today: string, facility = ''): OpdTallies {
  const month = today.slice(0, 7)
  const t: OpdTallies = { today: emptyCounts(), month: emptyCounts(), todayTotal: 0, monthTotal: 0 }
  for (const e of entries) {
    if (facility && facilityKey(e.facility) !== facility) continue
    if (e.entry_date === today) {
      t.today[e.procedure_type] += 1
      t.todayTotal += 1
    }
    if (e.entry_date.startsWith(month)) {
      t.month[e.procedure_type] += 1
      t.monthTotal += 1
    }
  }
  return t
}
