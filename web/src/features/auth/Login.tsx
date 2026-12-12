import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import { errorMessage } from '../../lib/data'

export function Login() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setStatus('sending')
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    })
    if (error) {
      setError(errorMessage(error))
      setStatus('idle')
    } else {
      setStatus('sent')
    }
  }

  return (
    <main className="mx-auto flex min-h-full max-w-sm flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Nutri</h1>
      <p className="mt-1 text-muted">Your food log.</p>
      {status === 'sent' ? (
        <div className="mt-8 rounded-2xl bg-surface p-4 text-sm">
          Check <strong>{email}</strong> for a sign-in link. Open it on this device.
          <button className="mt-3 block text-brand" onClick={() => setStatus('idle')}>
            Use another email
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 outline-none focus:border-brand"
            />
          </label>
          {error && <p className="text-sm text-over">{error}</p>}
          <button
            disabled={status === 'sending'}
            className="w-full rounded-xl bg-brand py-3 font-medium text-white disabled:opacity-60"
          >
            {status === 'sending' ? 'Sending…' : 'Send magic link'}
          </button>
        </form>
      )}
    </main>
  )
}
