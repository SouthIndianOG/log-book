import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { orderMock, fromMock } = vi.hoisted(() => {
  const orderMock = vi.fn()
  const gtMock = vi.fn(() => ({ order: orderMock }))
  const eqMock = vi.fn(() => ({ gt: gtMock }))
  const selectMock = vi.fn(() => ({ eq: eqMock }))
  const fromMock = vi.fn(() => ({ select: selectMock }))
  return { orderMock, fromMock }
})

vi.mock('../supabase/client', () => ({
  supabase: { from: fromMock },
}))

import { db } from '../db/schema'
import { pullRemoteChanges } from './pull'

beforeEach(() => {
  orderMock.mockReset()
  orderMock.mockResolvedValue({ data: [], error: null })
})

afterEach(async () => {
  await db.cases.clear()
  await db.case_entries.clear()
  await db.opd_entries.clear()
  await db.hospital_visits.clear()
  await db.planned_surgeries.clear()
  await db.lto_cases.clear()
  await db.sync_meta.clear()
  fromMock.mockClear()
})

describe('pullRemoteChanges', () => {
  it('applies a remote row when there is no local copy', async () => {
    orderMock
      .mockResolvedValueOnce({
        data: [{ id: 'case-1', user_id: 'user-1', patient_name: 'Remote', updated_at: '2026-01-02T00:00:00Z' }],
        error: null,
      })
      .mockResolvedValue({ data: [], error: null })

    await pullRemoteChanges('user-1')

    const stored = await db.cases.get('case-1')
    expect(stored?.patient_name).toBe('Remote')

    const meta = await db.sync_meta.get('cases')
    expect(meta?.lastSyncedAt).toBe('2026-01-02T00:00:00Z')
  })

  it('overwrites local with remote when remote is newer (last-write-wins)', async () => {
    await db.cases.put({
      id: 'case-2',
      user_id: 'user-1',
      patient_name: 'Local (stale)',
      role: 'performed',
      admit_date: '2026-01-01',
      status: 'active',
      updated_at: '2026-01-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
    })

    orderMock
      .mockResolvedValueOnce({
        data: [
          { id: 'case-2', user_id: 'user-1', patient_name: 'Remote (fresh)', updated_at: '2026-01-03T00:00:00Z' },
        ],
        error: null,
      })
      .mockResolvedValue({ data: [], error: null })

    await pullRemoteChanges('user-1')

    const stored = await db.cases.get('case-2')
    expect(stored?.patient_name).toBe('Remote (fresh)')
  })

  it('keeps local when local is newer than the pulled remote row', async () => {
    await db.cases.put({
      id: 'case-3',
      user_id: 'user-1',
      patient_name: 'Local (fresh, unsynced edit)',
      role: 'performed',
      admit_date: '2026-01-01',
      status: 'active',
      updated_at: '2026-01-05T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
    })

    orderMock
      .mockResolvedValueOnce({
        data: [
          { id: 'case-3', user_id: 'user-1', patient_name: 'Remote (stale)', updated_at: '2026-01-04T00:00:00Z' },
        ],
        error: null,
      })
      .mockResolvedValue({ data: [], error: null })

    await pullRemoteChanges('user-1')

    const stored = await db.cases.get('case-3')
    expect(stored?.patient_name).toBe('Local (fresh, unsynced edit)')
  })

  it('pulls hospital_visits (the payment tracker table)', async () => {
    // Tables are pulled in PULLABLE_TABLES order: cases, case_entries, opd_entries, hospital_visits
    orderMock
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'visit-1',
            user_id: 'user-1',
            hospital: 'Sai Hospital',
            visit_date: '2026-03-10',
            patient_name: 'Remote',
            amount: 250,
            payment_status: 'unpaid',
            updated_at: '2026-03-10T00:00:00Z',
          },
        ],
        error: null,
      })
      .mockResolvedValue({ data: [], error: null })

    await pullRemoteChanges('user-1')

    expect((await db.hospital_visits.get('visit-1'))?.amount).toBe(250)
    expect((await db.sync_meta.get('hospital_visits'))?.lastSyncedAt).toBe('2026-03-10T00:00:00Z')
  })

  it('pulls planned_surgeries (the surgery waitlist)', async () => {
    // Fifth in PULLABLE_TABLES order, after hospital_visits
    orderMock
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'plan-1',
            user_id: 'user-1',
            patient_name: 'Remote',
            status: 'booked',
            surgery_date: '2027-01-16',
            updated_at: '2026-12-25T00:00:00Z',
          },
        ],
        error: null,
      })
      .mockResolvedValue({ data: [], error: null })

    await pullRemoteChanges('user-1')

    expect((await db.planned_surgeries.get('plan-1'))?.surgery_date).toBe('2027-01-16')
    expect((await db.sync_meta.get('planned_surgeries'))?.lastSyncedAt).toBe('2026-12-25T00:00:00Z')
  })

  it('pulls lto_cases (the LTO register)', async () => {
    // Sixth in PULLABLE_TABLES order, after planned_surgeries
    orderMock
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'lto-1',
            user_id: 'user-1',
            case_date: '2026-12-29',
            patient_name: 'Remote',
            method: 'ring',
            independent: true,
            updated_at: '2026-12-29T00:00:00Z',
          },
        ],
        error: null,
      })
      .mockResolvedValue({ data: [], error: null })

    await pullRemoteChanges('user-1')

    expect((await db.lto_cases.get('lto-1'))?.method).toBe('ring')
    expect((await db.sync_meta.get('lto_cases'))?.lastSyncedAt).toBe('2026-12-29T00:00:00Z')
  })
})
