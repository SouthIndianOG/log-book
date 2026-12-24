import { describe, expect, it } from 'vitest'
import { addDaysISO, localDateISO, postOpDay, todayISO } from './date'

describe('localDateISO', () => {
  it('uses the local calendar date, not UTC', () => {
    // 00:30 local time on 5 March - in IST that is still 4 March in UTC
    expect(localDateISO(new Date(2026, 2, 5, 0, 30))).toBe('2026-03-05')
    expect(localDateISO(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  })

  it('todayISO is the local date', () => {
    expect(todayISO()).toBe(localDateISO(new Date()))
  })

  it('addDaysISO crosses month boundaries', () => {
    expect(addDaysISO('2026-01-31', 1)).toBe('2026-02-01')
  })
})

describe('postOpDay', () => {
  it('counts the day of surgery as POD 1, with no POD 0', () => {
    expect(postOpDay('2026-03-01', '2026-03-01')).toBe(1)
    expect(postOpDay('2026-03-01', '2026-03-02')).toBe(2)
    expect(postOpDay('2026-03-01', '2026-03-05')).toBe(5)
  })

  it('crosses month boundaries', () => {
    expect(postOpDay('2026-01-30', '2026-02-02')).toBe(4)
  })
})
