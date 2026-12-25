import { describe, expect, it } from 'vitest'
import type { PlannedSurgery } from '../../lib/db/types'
import {
  groupBySurgeryDate,
  isCallDue,
  isWorkupComplete,
  kannadaPlanMessage,
  monthGrid,
  pendingWorkup,
  whatsappNumber,
  whatsappPlanLink,
  WORKUP_ITEMS,
} from './plan'

function planned(over: Partial<PlannedSurgery>): PlannedSurgery {
  return {
    id: 'p-1',
    user_id: 'user-1',
    patient_name: 'Anitha R',
    status: 'waiting',
    updated_at: '2026-12-25T00:00:00Z',
    created_at: '2026-12-25T00:00:00Z',
    ...over,
  }
}

describe('workup', () => {
  it('lists what is still pending, in checklist order', () => {
    expect(pendingWorkup(planned({ workup_done: ['USG', 'Hb'] }))).toEqual(['Blood group', 'Viral markers', 'Fitness'])
  })

  it('is complete only when every item is done', () => {
    expect(isWorkupComplete(planned({ workup_done: null }))).toBe(false)
    expect(isWorkupComplete(planned({ workup_done: [...WORKUP_ITEMS] }))).toBe(true)
  })
})

describe('isCallDue', () => {
  it('is due on or before today for patients still on the list', () => {
    expect(isCallDue(planned({ next_call_date: '2026-12-25' }), '2026-12-25')).toBe(true)
    expect(isCallDue(planned({ status: 'booked', next_call_date: '2026-12-20' }), '2026-12-25')).toBe(true)
  })

  it('is not due later, without a date, or once done or cancelled', () => {
    expect(isCallDue(planned({ next_call_date: '2026-12-26' }), '2026-12-25')).toBe(false)
    expect(isCallDue(planned({ next_call_date: null }), '2026-12-25')).toBe(false)
    expect(isCallDue(planned({ status: 'done', next_call_date: '2026-12-20' }), '2026-12-25')).toBe(false)
    expect(isCallDue(planned({ status: 'cancelled', next_call_date: '2026-12-20' }), '2026-12-25')).toBe(false)
  })
})

describe('whatsappNumber', () => {
  it('adds the India code to a 10-digit mobile and tidies common forms', () => {
    expect(whatsappNumber('98450 12345')).toBe('919845012345')
    expect(whatsappNumber('+91 98450-12345')).toBe('919845012345')
    expect(whatsappNumber('09845012345')).toBe('919845012345')
  })

  it('returns null for numbers it cannot use', () => {
    expect(whatsappNumber('')).toBeNull()
    expect(whatsappNumber('12345')).toBeNull()
    expect(whatsappNumber(null)).toBeNull()
  })
})

describe('kannadaPlanMessage', () => {
  it('includes the booked date, cost and only the pending workup', () => {
    const msg = kannadaPlanMessage(
      planned({
        procedure: 'Abdominal hysterectomy',
        facility: 'GH Hadagali',
        status: 'booked',
        surgery_date: '2027-01-16',
        cost: 25000,
        workup_done: ['Hb', 'Blood group', 'Viral markers', 'USG'],
      }),
    )
    expect(msg).toContain('ನಮಸ್ಕಾರ Anitha R')
    expect(msg).toContain('Abdominal hysterectomy')
    expect(msg).toContain('16-01-2027')
    expect(msg).toContain('₹25,000')
    expect(msg).toContain('ಫಿಟ್‌ನೆಸ್')
    expect(msg).not.toContain('HBsAg')
  })

  it('says the date is not fixed yet while waiting', () => {
    expect(kannadaPlanMessage(planned({ surgery_date: '2027-01-16' }))).toContain('ಇನ್ನೂ ನಿಗದಿಯಾಗಿಲ್ಲ')
  })

  it('builds a wa.me link only when the phone number is usable', () => {
    expect(whatsappPlanLink(planned({ patient_phone: '9845012345' }))).toMatch(/^https:\/\/wa\.me\/919845012345\?text=/)
    expect(whatsappPlanLink(planned({ patient_phone: null }))).toBeNull()
  })
})

describe('groupBySurgeryDate', () => {
  it('groups booked and done patients by date, sorted by hospital then name', () => {
    const byDate = groupBySurgeryDate([
      planned({ id: 'a', patient_name: 'Zeba', status: 'booked', surgery_date: '2027-01-16', facility: 'Sai Hospital' }),
      planned({ id: 'b', patient_name: 'Asha', status: 'booked', surgery_date: '2027-01-16', facility: 'GH Hadagali' }),
      planned({ id: 'c', status: 'done', surgery_date: '2026-12-12' }),
      planned({ id: 'd', status: 'waiting', surgery_date: '2027-01-16' }),
      planned({ id: 'e', status: 'cancelled', surgery_date: '2027-01-16' }),
    ])
    expect(byDate.get('2027-01-16')?.map((p) => p.id)).toEqual(['b', 'a'])
    expect(byDate.get('2026-12-12')?.map((p) => p.id)).toEqual(['c'])
  })
})

describe('monthGrid', () => {
  it('starts weeks on Monday and pads both ends', () => {
    // January 2027 starts on a Friday and has 31 days
    const weeks = monthGrid(2027, 1)
    expect(weeks[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weeks.at(-1)).toEqual(['2027-01-25', '2027-01-26', '2027-01-27', '2027-01-28', '2027-01-29', '2027-01-30', '2027-01-31'])
    expect(weeks.every((w) => w.length === 7)).toBe(true)
  })
})
