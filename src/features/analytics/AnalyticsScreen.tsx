import { useMemo, useState, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db/schema'
import { addDaysISO, todayISO } from '../../lib/date'
import { formatRupees } from '../payments/statement'
import { computeAnalytics, type AnalyticsInput, type CountItem } from './analytics'

type Preset = 'this_month' | 'last_3_months' | 'fellowship_year' | 'all'

const PRESETS: { id: Preset; label: string }[] = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_3_months', label: 'Last 3 Months' },
  { id: 'fellowship_year', label: 'Fellowship Year' },
  { id: 'all', label: 'All Time' },
]

function presetRange(preset: Preset): { from: string; to: string } {
  const today = todayISO()
  if (preset === 'all') return { from: '', to: '' }
  if (preset === 'this_month') return { from: today.slice(0, 8) + '01', to: today }
  if (preset === 'last_3_months') return { from: addDaysISO(today, -90), to: today }
  return { from: addDaysISO(today, -365), to: today }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="text-sm font-semibold text-neutral-900 mb-2">{title}</h2>
      {children}
    </section>
  )
}

function BarList({ items, empty = 'No data yet.' }: { items: CountItem[]; empty?: string }) {
  const max = Math.max(1, ...items.map((i) => i.count))
  if (items.every((i) => i.count === 0)) return <p className="text-xs text-neutral-500">{empty}</p>
  return (
    <ul className="space-y-1.5">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-xs">
          <span className="w-32 shrink-0 truncate text-neutral-700 capitalize" title={item.label}>
            {item.label}
          </span>
          <div className="flex-1 h-4 bg-neutral-100 rounded">
            <div
              className="h-4 rounded bg-neutral-800"
              style={{ width: `${(item.count / max) * 100}%`, minWidth: item.count > 0 ? '2px' : 0 }}
            />
          </div>
          <span className="w-8 text-right font-medium text-neutral-900">{item.count}</span>
        </li>
      ))}
    </ul>
  )
}

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg bg-neutral-50 py-2 text-center">
      <p className="text-[11px] text-neutral-500">{label}</p>
      <p className="text-base font-semibold text-neutral-900">{value}</p>
    </div>
  )
}

export function AnalyticsScreen({ userId }: { userId: string }) {
  const [preset, setPreset] = useState<Preset>('all')
  const [facility, setFacility] = useState('')
  const range = useMemo(() => presetRange(preset), [preset])

  const input = useLiveQuery<AnalyticsInput>(async () => {
    const [cases, entries, opd, visits] = await Promise.all([
      db.cases.where('user_id').equals(userId).toArray(),
      db.case_entries.where('user_id').equals(userId).toArray(),
      db.opd_entries.where('user_id').equals(userId).toArray(),
      db.hospital_visits.where('user_id').equals(userId).toArray(),
    ])
    return { cases, entries, opd, visits }
  }, [userId])

  const analytics = useMemo(
    () => (input ? computeAnalytics(input, { ...range, facility }) : null),
    [input, range, facility],
  )
  const facilityOptions = useMemo(
    () => (input ? computeAnalytics(input, { ...range, facility: '' }).facilities : []),
    [input, range],
  )

  const maxMonthly = Math.max(1, ...(analytics?.monthly ?? []).map((m) => m.cases + m.opd))

  return (
    <div className="min-h-svh bg-white p-4 pb-12">
      <h1 className="text-base font-semibold text-neutral-900 mb-3">Analytics</h1>

      <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPreset(p.id)}
            className={`px-2.5 py-1 text-xs rounded-lg border whitespace-nowrap ${
              preset === p.id
                ? 'bg-neutral-900 text-white border-neutral-900'
                : 'bg-neutral-100 text-neutral-700 border-neutral-200'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="mb-5">
        <label htmlFor="analytics-facility" className="block text-xs text-neutral-600 mb-1">
          Facility
        </label>
        <select
          id="analytics-facility"
          name="facility"
          value={facility}
          onChange={(e) => setFacility(e.target.value)}
          className="w-full rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white"
        >
          <option value="">All facilities (merged)</option>
          {facilityOptions.map((f) => (
            <option key={f.key} value={f.key}>
              {f.facility}
            </option>
          ))}
        </select>
      </div>

      {!analytics ? null : analytics.totals.cases + analytics.totals.opd === 0 &&
        analytics.facilities.length === 0 ? (
        <p className="text-sm text-neutral-500 py-8 text-center">Nothing logged in this period.</p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-2 mb-6">
            <Tile label="Ward cases" value={analytics.totals.cases} />
            <Tile label="OPD log" value={analytics.totals.opd} />
            <Tile label="Discharged" value={analytics.totals.discharged} />
            <Tile label="Referred" value={analytics.totals.referred} />
          </div>

          <Section title="Procedures">
            <BarList items={analytics.procedureMix} empty="No procedures recorded." />
          </Section>

          <Section title="Role">
            <BarList items={analytics.roleMix} />
          </Section>

          <Section title="Urgency">
            <BarList items={analytics.urgency} empty="No urgency recorded." />
          </Section>

          <Section title="Family planning">
            <BarList items={analytics.familyPlanning} empty="No family planning recorded." />
          </Section>

          <Section title="Monthly volume">
            {analytics.monthly.length === 0 ? (
              <p className="text-xs text-neutral-500">No data yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <div className="flex items-end gap-2 h-32 min-w-fit">
                  {analytics.monthly.map((m) => (
                    <div key={m.month} className="flex flex-col items-center justify-end h-full w-9 shrink-0">
                      <span className="text-[10px] text-neutral-700 mb-0.5">{m.cases + m.opd}</span>
                      <div className="w-5 flex flex-col justify-end" style={{ height: `${((m.cases + m.opd) / maxMonthly) * 80}%` }}>
                        <div className="bg-emerald-500" style={{ flex: m.opd }} title={`${m.opd} OPD`} />
                        <div className="bg-neutral-800" style={{ flex: m.cases }} title={`${m.cases} ward`} />
                      </div>
                      <span className="text-[10px] text-neutral-500 mt-1">{m.month.slice(2)}</span>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-neutral-500 mt-1">
                  <span className="inline-block w-2 h-2 bg-neutral-800 mr-1" />
                  Ward
                  <span className="inline-block w-2 h-2 bg-emerald-500 ml-3 mr-1" />
                  OPD log
                </p>
              </div>
            )}
          </Section>

          <Section title="By facility">
            <div className="overflow-x-auto border border-neutral-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-neutral-100 text-neutral-700 font-semibold">
                    <th className="px-2 py-1.5">Facility</th>
                    <th className="px-2 py-1.5 text-right">Ward</th>
                    <th className="px-2 py-1.5 text-right">OPD log</th>
                    <th className="px-2 py-1.5 text-right">Billed</th>
                    <th className="px-2 py-1.5 text-right">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {analytics.facilities.map((f) => (
                    <tr key={f.key}>
                      <td className="px-2 py-1.5 text-neutral-900">{f.facility}</td>
                      <td className="px-2 py-1.5 text-right">{f.cases}</td>
                      <td className="px-2 py-1.5 text-right">{f.opd}</td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap">{formatRupees(f.billed)}</td>
                      <td className="px-2 py-1.5 text-right whitespace-nowrap text-amber-700">
                        {f.outstanding > 0 ? formatRupees(f.outstanding) : '–'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Age">
            <BarList items={analytics.ageBands} />
          </Section>

          <Section title="Co-morbidities">
            <BarList items={analytics.comorbidities} empty="No co-morbidities recorded." />
          </Section>

          <Section title="Obstetric index">
            <BarList items={[...analytics.obstetric.parity, ...analytics.obstetric.previousDelivery]} empty="No obstetric index recorded." />
          </Section>

          <Section title="Referrals">
            {analytics.referrals.total === 0 ? (
              <p className="text-xs text-neutral-500">No referrals in this period.</p>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Tile label="Referred" value={analytics.referrals.total} />
                  <Tile label="Outcome pending" value={analytics.referrals.pending} />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">By centre</p>
                  <BarList items={analytics.referrals.byCentre} />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">By reason</p>
                  <BarList items={analytics.referrals.byReason} empty="No reasons recorded." />
                </div>
                <div>
                  <p className="text-xs text-neutral-500 mb-1">Outcome</p>
                  <BarList items={analytics.referrals.byOutcome} />
                </div>
              </div>
            )}
          </Section>

          <Section title="Outcomes">
            <div className="grid grid-cols-3 gap-2 mb-3">
              <Tile label="With complication" value={analytics.outcomes.casesWithComplication} />
              <Tile
                label="Avg stay (days)"
                value={analytics.outcomes.avgLengthOfStay != null ? analytics.outcomes.avgLengthOfStay.toFixed(1) : '–'}
              />
              <Tile label="HPE pending" value={`${analytics.outcomes.hpePending}/${analytics.outcomes.hpeSent}`} />
            </div>
            {analytics.outcomes.complicationsByProcedure.length > 0 && (
              <ul className="space-y-1 text-xs">
                {analytics.outcomes.complicationsByProcedure.map((p) => (
                  <li key={p.label} className="flex justify-between gap-3">
                    <span className="text-neutral-700 truncate">{p.label}</span>
                    <span className="text-neutral-900 shrink-0">
                      {p.withComplication}/{p.cases} ({Math.round((p.withComplication / p.cases) * 100)}%)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </div>
  )
}
