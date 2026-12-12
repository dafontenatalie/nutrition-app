import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2.120.0'

/** A Supabase client acting as the signed-in caller (so every query goes through RLS), or null. */
export async function asCaller(req: Request): Promise<{ supabase: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get('Authorization') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })
  const { data, error } = await supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
  if (error || !data.user) return null
  return { supabase, user: data.user }
}
