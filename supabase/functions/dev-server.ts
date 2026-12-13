// Local only: serve every edge function on one port, routed by the first path segment
// (http://localhost:8000/ask, /garmin-sync, /extract-nutrition, /food-search), like Supabase's /functions/v1/<name>.
import { handler as ask } from './ask/handler.ts'
import { handler as extractNutrition } from './extract-nutrition/handler.ts'
import { handler as foodSearch } from './food-search/handler.ts'
import { handler as garminSync } from './garmin-sync/handler.ts'
import { corsHeaders } from './_shared/cors.ts'

const routes: Record<string, (req: Request) => Promise<Response>> = {
  ask,
  'extract-nutrition': extractNutrition,
  'food-search': foodSearch,
  'garmin-sync': garminSync,
}

Deno.serve({ port: 8000 }, req => {
  const name = new URL(req.url).pathname.split('/').filter(Boolean)[0] ?? ''
  const route = routes[name]
  if (route) return route(req)
  return new Response(JSON.stringify({ error: `No function "${name}"` }), { status: 404, headers: corsHeaders })
})
