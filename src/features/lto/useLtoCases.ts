import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import type { LtoCase } from '../../lib/db/types'
import { ltoProgress, numberCases, type LtoProgress } from './lto'

export interface LtoCases {
  all: LtoCase[]
  /** Newest first, with each independent case's running number. */
  numbered: { lto: LtoCase; caseNo: number | null }[]
  progress: LtoProgress
}

const EMPTY: LtoCases = { all: [], numbered: [], progress: ltoProgress([]) }

export function useLtoCases(): LtoCases {
  return (
    useLiveQuery(async () => {
      const all = await db.lto_cases.toArray()
      return { all, numbered: numberCases(all).reverse(), progress: ltoProgress(all) }
    }, []) ?? EMPTY
  )
}
