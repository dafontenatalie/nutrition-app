// food-search: generic foods (eggs, chicken, rice…) with calories and macros per 100 g, from the free
// USDA FoodData Central. Signed-in users only, so the API key (USDA_API_KEY) is never exposed.
//
// POST { query } → 200 { items: [{ id, name, kcal_100g, protein_100g, carbs_100g, fat_100g }] }

import { asCaller } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/cors.ts'
import { searchUsda, UsdaError } from '../_shared/usda.ts'

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const caller = await asCaller(req)
  if (!caller) return json({ error: 'Sign in first' }, 401)

  const body = (await req.json().catch(() => null)) as { query?: unknown } | null
  const query = typeof body?.query === 'string' ? body.query.trim() : ''
  if (query.length < 2 || query.length > 80) return json({ error: 'Type 2 to 80 characters.' }, 400)

  try {
    // DEMO_KEY works for trying it out (about 10 searches an hour); set USDA_API_KEY for real use.
    const items = await searchUsda(query, Deno.env.get('USDA_API_KEY') || 'DEMO_KEY')
    return json({ items })
  } catch (e) {
    if (e instanceof UsdaError) return json({ error: e.message }, e.status)
    return json({ error: 'Something went wrong looking that up.' }, 500)
  }
}
