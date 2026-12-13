import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '../lib/supabase'
import { Login } from '../features/auth/Login'
import { TodayPage, type TodayRequest } from '../features/log/TodayPage'
import { BottomBar, type NavItem } from './BottomBar'
import { WeekPage } from '../features/week/WeekPage'
import { DiaryPage } from '../features/diary/DiaryPage'
import { LibraryPage } from '../features/library/LibraryPage'
import { todayISO } from '../lib/dates'
import { TargetsPage } from '../features/targets/TargetsPage'
import { BurnGoalForm } from '../features/targets/BurnGoalForm'
import type { Meal } from '../lib/types'

type Tab = 'today' | 'week' | 'library' | 'settings'

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('today')
  const [request, setRequest] = useState<TodayRequest>(null)
  const [date, setDate] = useState(todayISO())
  const [focusMeal, setFocusMeal] = useState<Meal | null>(null)
  /** Week tab: false = the week overview, true = that day's entries (what used to be the Diary tab). */
  const [dayOpen, setDayOpen] = useState(false)

  const onNav = (item: NavItem) => {
    if (item === 'today' || item === 'week' || item === 'library') {
      setFocusMeal(null)
      setDayOpen(false)
      return setTab(item)
    }
    // Chat and Add food open over Today.
    setTab('today')
    setRequest(r => ({ kind: item, n: (r?.n ?? 0) + 1 }))
  }

  useEffect(() => {
    if (!supabaseConfigured) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!focusMeal) window.scrollTo(0, 0)
  }, [tab, focusMeal])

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
    <div className="mx-auto flex min-h-full w-full max-w-md flex-col md:max-w-3xl lg:max-w-5xl">
      <main className="flex-1 px-2 pt-safe" style={{ paddingBottom: 'calc(112px + env(safe-area-inset-bottom))' }}>
        <div className="pt-2">
          {tab === 'today' && (
            <TodayPage
              date={date}
              onDateChange={setDate}
              onGoToTargets={() => setTab('settings')}
              onSettings={() => setTab('settings')}
              onViewDetails={meal => {
                setFocusMeal(meal)
                setDayOpen(true)
                setTab('week')
              }}
              request={request}
            />
          )}
          {tab === 'week' &&
            (dayOpen ? (
              <DiaryPage date={date} onDateChange={setDate} focusMeal={focusMeal} onBack={() => { setFocusMeal(null); setDayOpen(false) }} />
            ) : (
              <WeekPage
                onOpenDay={d => {
                  setDate(d)
                  setDayOpen(true)
                }}
              />
            ))}
          {tab === 'library' && <LibraryPage />}
          {tab === 'settings' && (
            <div className="mx-auto max-w-xl px-4 pt-6">
              <BurnGoalForm />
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
