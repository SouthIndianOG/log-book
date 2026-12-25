import { addDaysISO, todayISO } from '../../lib/date'
import type { PlannedStatus, PlannedSurgery } from '../../lib/db/types'

/** Pre-op workup checklist; a patient is ready when every item is done. */
export const WORKUP_ITEMS = ['Hb', 'Blood group', 'Viral markers', 'USG', 'Fitness'] as const

/** Kannada wording of each workup item, used in the WhatsApp plan. */
const WORKUP_KANNADA: Record<string, string> = {
  Hb: 'ಹಿಮೋಗ್ಲೋಬಿನ್ (Hb) ಪರೀಕ್ಷೆ',
  'Blood group': 'ರಕ್ತದ ಗುಂಪು ಪರೀಕ್ಷೆ',
  'Viral markers': 'ವೈರಲ್ ಮಾರ್ಕರ್ ಪರೀಕ್ಷೆ (HIV, HBsAg, HCV)',
  USG: 'ಸ್ಕ್ಯಾನಿಂಗ್ (USG)',
  Fitness: 'ಅರಿವಳಿಕೆ ವೈದ್ಯರಿಂದ ಫಿಟ್‌ನೆಸ್',
}

/** Signs the WhatsApp plan. Change here if the name should read differently. */
export const DOCTOR_NAME_KANNADA = 'ಡಾ. ಪ್ರಶಾಂತ ಜಿ, ಸ್ತ್ರೀರೋಗ ತಜ್ಞರು'

export const STATUS_LABEL: Record<PlannedStatus, string> = {
  waiting: 'Waiting',
  booked: 'Booked',
  done: 'Done',
  cancelled: 'Cancelled',
}

export function pendingWorkup(p: Pick<PlannedSurgery, 'workup_done'>): string[] {
  const done = new Set(p.workup_done ?? [])
  return WORKUP_ITEMS.filter((item) => !done.has(item))
}

export function isWorkupComplete(p: Pick<PlannedSurgery, 'workup_done'>): boolean {
  return pendingWorkup(p).length === 0
}

/** Still on the list (not operated or cancelled). */
export function isOpen(p: Pick<PlannedSurgery, 'status'>): boolean {
  return p.status === 'waiting' || p.status === 'booked'
}

/** A follow-up call is due on or before `today` for a patient still on the list. */
export function isCallDue(p: Pick<PlannedSurgery, 'status' | 'next_call_date'>, today = todayISO()): boolean {
  return isOpen(p) && !!p.next_call_date && p.next_call_date <= today
}

/** Next-call quick picks, in days from today. */
export const CALL_AFTER_DAYS = [
  { label: '+1 wk', days: 7 },
  { label: '+2 wks', days: 14 },
  { label: '+4 wks', days: 28 },
] as const

export function callDateAfter(days: number, today = todayISO()): string {
  return addDaysISO(today, days)
}

/**
 * Digits for a wa.me link: a 10-digit Indian mobile gets the 91 country code;
 * a number already starting with 91 or 0 is tidied. Null when it can't be used.
 */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 12 && digits.startsWith('91')) return digits
  return null
}

/** "2027-01-16" -> "16-01-2027", the way dates are usually written on Indian slips. */
export function formatDateIN(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

/** The patient's plan, in Kannada, for the WhatsApp message. Procedure names stay as typed. */
export function kannadaPlanMessage(p: PlannedSurgery): string {
  const lines = [`ನಮಸ್ಕಾರ ${p.patient_name},`, '', 'ನಿಮ್ಮ ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಯ ವಿವರಗಳು:']
  if (p.diagnosis) lines.push(`ಕಾಯಿಲೆ: ${p.diagnosis}`)
  if (p.procedure) lines.push(`ಶಸ್ತ್ರಚಿಕಿತ್ಸೆ: ${p.procedure}`)
  if (p.facility) lines.push(`ಆಸ್ಪತ್ರೆ: ${p.facility}`)
  lines.push(
    `ದಿನಾಂಕ: ${p.status === 'booked' && p.surgery_date ? formatDateIN(p.surgery_date) : 'ಇನ್ನೂ ನಿಗದಿಯಾಗಿಲ್ಲ, ನಾವು ಕರೆ ಮಾಡಿ ತಿಳಿಸುತ್ತೇವೆ'}`,
  )
  if (p.cost != null) lines.push(`ಅಂದಾಜು ವೆಚ್ಚ: ₹${p.cost.toLocaleString('en-IN')}`)

  const pending = pendingWorkup(p)
  lines.push('')
  if (pending.length === 0) {
    lines.push('ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಗೆ ಮೊದಲು ಬೇಕಾದ ಎಲ್ಲಾ ಪರೀಕ್ಷೆಗಳು ಮುಗಿದಿವೆ.')
  } else {
    lines.push('ಶಸ್ತ್ರಚಿಕಿತ್ಸೆಗೆ ಮೊದಲು ಮಾಡಿಸಬೇಕಾದ ಪರೀಕ್ಷೆಗಳು:')
    for (const item of pending) lines.push(`• ${WORKUP_KANNADA[item] ?? item}`)
  }

  lines.push('', 'ಏನಾದರೂ ಸಂದೇಹವಿದ್ದರೆ ಈ ನಂಬರ್‌ಗೆ ಕರೆ ಮಾಡಿ.', DOCTOR_NAME_KANNADA)
  return lines.join('\n')
}

/** wa.me link that opens WhatsApp with the plan typed out; he presses send himself. */
export function whatsappPlanLink(p: PlannedSurgery): string | null {
  const number = whatsappNumber(p.patient_phone)
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(kannadaPlanMessage(p))}`
}

/** Booked and operated patients grouped by surgery date, for the calendar. */
export function groupBySurgeryDate(list: PlannedSurgery[]): Map<string, PlannedSurgery[]> {
  const byDate = new Map<string, PlannedSurgery[]>()
  for (const p of list) {
    if (!p.surgery_date || (p.status !== 'booked' && p.status !== 'done')) continue
    const day = byDate.get(p.surgery_date) ?? []
    day.push(p)
    byDate.set(p.surgery_date, day)
  }
  for (const day of byDate.values()) {
    day.sort((a, b) => (a.facility ?? '').localeCompare(b.facility ?? '') || a.patient_name.localeCompare(b.patient_name))
  }
  return byDate
}

/**
 * The month as weeks of ISO dates (Monday first), padded with nulls before
 * the 1st and after the last day. `month` is 1-12.
 */
export function monthGrid(year: number, month: number): (string | null)[][] {
  const pad = (n: number) => String(n).padStart(2, '0')
  const first = new Date(Date.UTC(year, month - 1, 1))
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const lead = (first.getUTCDay() + 6) % 7 // Monday = 0
  const cells: (string | null)[] = Array(lead).fill(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(`${year}-${pad(month)}-${pad(d)}`)
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}

export function sumCost(list: PlannedSurgery[]): number {
  return list.reduce((total, p) => total + (p.cost ?? 0), 0)
}
