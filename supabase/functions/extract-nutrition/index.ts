// extract-nutrition: reads a nutrition label photo or a web page and returns the values it states.
// Claude only extracts; all maths (kJ→kcal, per-serving→per-100 g, portions) happens in app code.
//
// POST { kind: "image", path: "<user_id>/<file>.jpg" }   (file in the private label-photos bucket)
// POST { kind: "url",   url: "https://…" }
// → 200 { extraction, sourceUrl?, truncated }

import Anthropic from 'npm:@anthropic-ai/sdk@1.20.0'
import { betaZodOutputFormat } from 'npm:@anthropic-ai/sdk@1.20.0/helpers/beta/zod'
import { z } from 'npm:zod@4.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { corsHeaders, json } from '../_shared/cors.ts'
import { fetchPage, pageToText, UrlError } from '../_shared/page.ts'

const MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5'

const Extraction = z.object({
  found: z.boolean().describe('false if the source shows no nutrition information'),
  name: z.string().nullable(),
  brand: z.string().nullable(),
  basis: z.enum(['per_100g', 'per_100ml', 'per_serving']),
  serving_size_g: z.number().nullable().describe('weight of one serving in grams, only if stated'),
  serving_label: z.string().nullable().describe('e.g. "1 lata", "1 ración (30 g)"'),
  energy_kcal: z.number().nullable(),
  energy_kj: z.number().nullable(),
  protein_g: z.number().nullable(),
  carbs_g: z.number().nullable().describe('total carbohydrates (hidratos de carbono), not sugars'),
  fat_g: z.number().nullable().describe('total fat (grasas), not saturates'),
  fiber_g: z.number().nullable(),
  sugar_g: z.number().nullable(),
  salt_g: z.number().nullable(),
  confidence: z.enum(['high', 'medium', 'low']),
  notes: z.string().nullable().describe('one short sentence on anything to double-check, or null'),
})
export type Extraction = z.infer<typeof Extraction>

const SYSTEM = `You read nutrition information for a personal food-logging app used in Barcelona. Extract exactly what the source states. Never estimate, calculate or invent numbers.

- Labels are often in Spanish or Catalan: valor energético (kJ / kcal), grasas, de las cuales saturadas, hidratos de carbono, de los cuales azúcares, fibra alimentaria, proteínas, sal.
- Prefer the "por 100 g" / "por 100 ml" column (basis per_100g or per_100ml). Use the per-serving column (por ración / porción) only when no per-100 column exists, and then give serving_size_g if the serving weight is printed.
- Recipe pages usually state nutrition per serving: use basis per_serving and give serving_size_g only if the page states the serving weight.
- Put the kcal figure in energy_kcal and the kJ figure in energy_kj, exactly as printed. Do not convert between them.
- carbs_g is total carbohydrates, not sugars. fat_g is total fat, not saturates.
- Use null for anything not shown or not readable. Set found to false if there is no nutrition information at all.
- name is the product or recipe name as printed (keep the original language); brand only if visible.
- confidence is low when the photo is blurry, cropped or at an angle, or the columns are ambiguous.`

const anthropic = new Anthropic() // reads ANTHROPIC_API_KEY

const Body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('image'), path: z.string().min(1).max(300) }),
  z.object({ kind: z.literal('url'), url: z.string().min(4).max(2000) }),
])

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  // Act as the signed-in user, so storage reads go through RLS.
  const authHeader = req.headers.get('Authorization') ?? ''
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  })
  const { data: userData, error: authError } = await supabase.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
  if (authError || !userData.user) return json({ error: 'Not signed in' }, 401)
  const userId = userData.user.id

  const parsedBody = Body.safeParse(await req.json().catch(() => null))
  if (!parsedBody.success) return json({ error: 'Invalid request' }, 400)
  const body = parsedBody.data

  let content: Anthropic.Beta.BetaContentBlockParam[]
  let sourceUrl: string | undefined
  let truncated = false

  try {
    if (body.kind === 'image') {
      if (!body.path.startsWith(`${userId}/`) || body.path.includes('..')) return json({ error: 'Invalid photo path' }, 400)
      const { data: blob, error } = await supabase.storage.from('label-photos').download(body.path)
      if (error || !blob) return json({ error: 'Photo not found' }, 404)
      const mediaType = (['image/jpeg', 'image/png', 'image/webp'] as const).find(t => t === blob.type) ?? 'image/jpeg'
      content = [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: encodeBase64(await blob.arrayBuffer()) } },
        { type: 'text', text: 'Extract the nutrition information from this label photo.' },
      ]
    } else {
      const page = await fetchPage(body.url)
      const { text, truncated: cut } = pageToText(page.html)
      sourceUrl = page.finalUrl
      truncated = cut
      content = [
        {
          type: 'text',
          text: `Extract the nutrition information from this web page (${page.finalUrl}).${cut ? ' The page was long; this is its first part.' : ''}\n\n<page>\n${text}\n</page>`,
        },
      ]
    }
  } catch (e) {
    if (e instanceof UrlError) return json({ error: e.message }, 400)
    if (e instanceof DOMException && e.name === 'TimeoutError') return json({ error: 'The page took too long to load.' }, 504)
    console.error('input error', e)
    return json({ error: 'Could not read that source.' }, 502)
  }

  try {
    const response = await anthropic.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(Extraction) },
      system: SYSTEM,
      messages: [{ role: 'user', content }],
    })
    if (response.stop_reason === 'refusal') return json({ error: 'Could not read nutrition information from that source.' }, 422)
    if (response.stop_reason === 'max_tokens' || !response.parsed_output) {
      console.error('no parsed output', response.stop_reason)
      return json({ error: 'Could not read nutrition information from that source.' }, 502)
    }
    return json({ extraction: response.parsed_output, sourceUrl, truncated })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) {
      console.error('Anthropic auth failed: check the ANTHROPIC_API_KEY secret')
      return json({ error: 'AI is not configured yet.' }, 500)
    }
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'Too many requests, try again in a minute.' }, 429)
    if (e instanceof Anthropic.APIError) {
      console.error('Anthropic API error', e.status, e.message)
      return json({ error: 'The AI service had a problem. Try again.' }, 502)
    }
    console.error('unexpected', e)
    return json({ error: 'Something went wrong.' }, 500)
  }
})
