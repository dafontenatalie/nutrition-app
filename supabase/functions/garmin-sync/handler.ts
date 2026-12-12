// garmin-sync: copy the last N days of Garmin daily totals and workouts into daily_activity / activities.
// Read-only towards Garmin. The Garmin key is a server secret (GARMIN_API_KEY) and belongs to one person,
// so only the account whose email is GARMIN_OWNER_EMAIL may sync (multi-user later = per-user keys).
//
// POST { days?: 1..31 (default 7), today: "YYYY-MM-DD" (the phone's local date) }
// → 200 { days: n, activities: n, from, to }

import { z } from 'npm:zod@4.6.7'
import { asCaller } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/cors.ts'
import { fetchGarmin, GarminError } from '../_shared/garmin.ts'

const Body = z.object({
  days: z.number().int().min(1).max(31).default(7),
  today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const caller = await asCaller(req)
  if (!caller) return json({ error: 'Not signed in' }, 401)

  const apiKey = Deno.env.get('GARMIN_API_KEY')
  const owner = Deno.env.get('GARMIN_OWNER_EMAIL')?.trim().toLowerCase()
  if (!apiKey || !owner) return json({ error: 'Garmin is not configured yet.', code: 'not_configured' }, 501)
  if (caller.user.email?.toLowerCase() !== owner) return json({ error: 'Garmin is connected to another account.', code: 'not_owner' }, 403)

  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: 'Invalid request' }, 400)
  const { days, today } = parsed.data
  const from = addDays(today, -(days - 1))

  try {
    const g = await fetchGarmin(apiKey, from, today)
    const user_id = caller.user.id
    const synced_at = new Date().toISOString()
    if (g.days.length) {
      const { error } = await caller.supabase
        .from('daily_activity')
        .upsert(g.days.map(d => ({ ...d, user_id, source: 'garmin', synced_at })), { onConflict: 'user_id,activity_date' })
      if (error) throw error
    }
    if (g.activities.length) {
      const { error } = await caller.supabase
        .from('activities')
        .upsert(g.activities.map(a => ({ ...a, user_id, source: 'garmin', synced_at })), { onConflict: 'user_id,source,external_id' })
      if (error) throw error
    }
    return json({ days: g.days.length, activities: g.activities.length, from, to: today })
  } catch (e) {
    if (e instanceof GarminError) {
      console.error('garmin', e.kind, e.message)
      const status = { config: 501, auth: 502, rate_limit: 429, upstream: 502 }[e.kind]
      return json({ error: e.kind === 'upstream' ? 'Garmin had a problem. Try again later.' : e.message, code: `garmin_${e.kind}` }, status)
    }
    if (e instanceof DOMException && e.name === 'TimeoutError') return json({ error: 'Garmin took too long to answer.' }, 504)
    console.error('garmin-sync', e)
    return json({ error: 'Could not sync with Garmin.' }, 500)
  }
}
