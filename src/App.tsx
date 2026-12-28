import { useEffect, useState } from 'react'
import { AuthScreen } from './features/auth/AuthScreen'
import { useSession } from './features/auth/useSession'
import { supabase } from './lib/supabase/client'
import { ensureComplicationTypesSeeded } from './lib/db/seed'
import { CasesHome } from './features/cases/CasesHome'
import { OpdHome } from './features/opd/OpdHome'
import { ExportScreen } from './features/export/ExportScreen'
import { PaymentsHome } from './features/payments/PaymentsHome'
import { AnalyticsScreen } from './features/analytics/AnalyticsScreen'
import { EnableNudgeBanner } from './features/push/EnableNudgeBanner'
import { SyncDot } from './components/SyncDot'
import { useReferredCases } from './features/cases/useReferredCases'
import { PlannedHome } from './features/planned/PlannedHome'
import { usePlannedSurgeries } from './features/planned/usePlannedSurgeries'
import { LtoHome } from './features/lto/LtoHome'

type Mode = 'cases' | 'planned' | 'lto' | 'opd' | 'payments' | 'analytics' | 'export'

const TABS: { mode: Mode; label: string }[] = [
  { mode: 'cases', label: 'Ward' },
  { mode: 'planned', label: 'Plan' },
  { mode: 'lto', label: 'LTO' },
  { mode: 'opd', label: 'OPD' },
  { mode: 'payments', label: 'Pay' },
  { mode: 'analytics', label: 'Stats' },
  { mode: 'export', label: 'Export' },
]

function App() {
  const { session, loading } = useSession()
  const [mode, setMode] = useState<Mode>('cases')
  const { pendingCount: pendingReferrals } = useReferredCases()
  const { callsDue } = usePlannedSurgeries()

  useEffect(() => {
    if (session) void ensureComplicationTypesSeeded(session.user.id)
  }, [session])

  if (loading) {
    return <div className="min-h-svh bg-white" />
  }

  if (!session) {
    return <AuthScreen />
  }

  return (
    <div className="min-h-svh bg-white">
      <nav className="sticky top-0 z-40 bg-white border-b border-neutral-200 flex items-center">
        {TABS.map((tab) => (
          <button
            key={tab.mode}
            type="button"
            onClick={() => setMode(tab.mode)}
            className={`flex-1 py-3 text-sm font-medium border-b-2 ${
              mode === tab.mode ? 'text-neutral-900 border-neutral-900' : 'text-neutral-400 border-transparent'
            }`}
          >
            {tab.label}
            {tab.mode === 'cases' && pendingReferrals > 0 && (
              <span className="ml-1 align-top text-[10px] bg-amber-500 text-white rounded-full px-1.5 py-0.5">
                {pendingReferrals}
              </span>
            )}
            {tab.mode === 'planned' && callsDue > 0 && (
              <span className="ml-1 align-top text-[10px] bg-amber-500 text-white rounded-full px-1.5 py-0.5">
                {callsDue}
              </span>
            )}
          </button>
        ))}
        <SyncDot />
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="px-3 text-xs text-neutral-400 underline shrink-0"
        >
          Sign out
        </button>
      </nav>
      <EnableNudgeBanner userId={session.user.id} />
      {mode === 'cases' && <CasesHome userId={session.user.id} />}
      {mode === 'planned' && <PlannedHome userId={session.user.id} />}
      {mode === 'lto' && <LtoHome userId={session.user.id} />}
      {mode === 'opd' && <OpdHome userId={session.user.id} />}
      {mode === 'payments' && <PaymentsHome userId={session.user.id} />}
      {mode === 'analytics' && <AnalyticsScreen userId={session.user.id} />}
      {mode === 'export' && <ExportScreen userId={session.user.id} />}
    </div>
  )
}

export default App
