import type { Case } from './types'

const PREV_LABELS = { none: '', prev_vd: 'Prev VD', prev_cs: 'Prev CS' } as const

/** Compact obstetric index, e.g. "G2P1L1, Prev CS, 38w". Empty string when nothing is recorded. */
export function formatObstetricIndex(
  c: Pick<Case, 'oi_gravida' | 'oi_parity' | 'oi_living' | 'oi_prev_delivery' | 'oi_ga'>,
): string {
  const parts: string[] = []
  const gpl = [
    c.oi_gravida != null ? `G${c.oi_gravida}` : '',
    c.oi_parity != null ? `P${c.oi_parity}` : '',
    c.oi_living != null ? `L${c.oi_living}` : '',
  ].join('')
  if (gpl) parts.push(gpl)
  if (c.oi_prev_delivery && PREV_LABELS[c.oi_prev_delivery]) parts.push(PREV_LABELS[c.oi_prev_delivery])
  if (c.oi_ga) parts.push(c.oi_ga)
  return parts.join(', ')
}
