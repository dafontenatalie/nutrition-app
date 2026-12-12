import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '../lib/supabase'
import { Login } from '../features/auth/Login'
import { TodayPage, type TodayRequest } from '../features/log/TodayPage'
import { BottomBar, type NavItem } from './BottomBar'
import { WeekPage } from '../features/week/WeekPage'
import { todayISO } from '../lib/dates'
import { TargetsPage } from '../features/targets/TargetsPage'

type Tab = 'today' | 'week' | 'settings'

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('today')
  const [request, setRequest] = useState<TodayRequest>(null)
  const [date, setDate] = useState(todayISO())

  const onNav = (item: NavItem) => {
    if (item === 'today' || item === 'week') return setTab(item)
    setTab('today')
    setRequest(r => ({ kind: item, n: (r?.n ?? 0) + 1 }))
  }

  useEffect(() => {
    if (!supabaseConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabaseConfigured) {
    return (
      <main className="mx-auto max-w-sm p-6 text-sm">
        <h1 className="text-lg font-semibold">Supabase not configured</h1>
        <p className="mt-2 text-muted">
          Copy <code>web/.env.example</code> to <code>web/.env.local</code>, fill in your project URL and anon key, then restart <code>npm run dev</code>.
        </p>
      </main>
    )
  }
  if (session === undefined) return null
  if (!session) return <Login />

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col">
      <main className="flex-1 px-2 pt-safe" style={{ paddingBottom: 'calc(104px + env(safe-area-inset-bottom))' }}>
        <div className="pt-2">
          {tab === 'today' && (
            <TodayPage
              date={date}
              onDateChange={setDate}
              onGoToTargets={() => setTab('settings')}
              onSettings={() => setTab('settings')}
              onWeekDetails={() => setTab('week')}
              request={request}
            />
          )}
          {tab === 'week' && (
            <WeekPage
              onOpenDay={d => {
                setDate(d)
                setTab('today')
              }}
            />
          )}
          {tab === 'settings' && (
            <div className="px-3 pt-4">
              <TargetsPage />
              <button onClick={() => supabase.auth.signOut()} className="mt-8 w-full py-2 text-sm text-muted">
                Sign out ({session.user.email})
              </button>
            </div>
          )}
        </div>
      </main>
      <BottomBar active={tab === 'settings' ? null : tab} onSelect={onNav} />
    </div>
  )
}
