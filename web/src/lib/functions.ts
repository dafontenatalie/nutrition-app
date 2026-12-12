import { supabase } from './supabase'

export const FUNCTIONS_URL =
  import.meta.env.VITE_FUNCTIONS_URL || `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`

export class FunctionError extends Error {
  constructor(message: string, public status: number, public code?: string) {
    super(message)
  }
}

/** POST to one of our edge functions as the signed-in user. Secrets stay server-side. */
export async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new FunctionError('Not signed in', 401)
  let res: Response
  try {
    res = await fetch(`${FUNCTIONS_URL}/${name}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new FunctionError('Couldn’t reach the server. Check your connection (or that the local functions are running).', 0)
  }
  const payload = await res.json().catch(() => ({}))
  if (!res.ok) throw new FunctionError(payload.error || `Request failed (${res.status})`, res.status, payload.code)
  return payload as T
}
