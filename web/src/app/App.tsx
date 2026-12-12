import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, supabaseConfigured } from '../lib/supabase'
import { Login } from '../features/auth/Login'
import { TodayPage } from '../features/log/TodayPage'
import { TargetsPage } from '../features/targets/TargetsPage'

type Tab = 'today' | 'targets'

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('today')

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
      <main className="flex-1 px-4 pt-safe pb-28">
        <div className="pt-4">
          {tab === 'today' ? <TodayPage onGoToTargets={() => setTab('targets')} /> : <TargetsPage />}
        </div>
        {tab === 'targets' && (
          <button onClick={() => supabase.auth.signOut()} className="mt-8 w-full py-2 text-sm text-muted">
            Sign out ({session.user.email})
          </button>
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 backdrop-blur pb-safe">
        <div className="mx-auto grid max-w-md grid-cols-2">
          {(
            [
              ['today', 'Today'],
              ['targets', 'Targets'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`py-3.5 text-sm font-medium ${tab === key ? 'text-brand' : 'text-muted'}`}
              aria-current={tab === key ? 'page' : undefined}
            >
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
