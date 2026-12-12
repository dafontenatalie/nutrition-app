// extract-nutrition: nutrition values from a label photo or a web page.
// Links: Open Food Facts first (OFF URL or the product's barcode in the page); AI only if that fails.
// Photos: the app already tried the barcode → OFF route before uploading, so this goes straight to AI.
// The AI only reads; all maths (kJ→kcal, per serving→per 100 g, portions) happens in app code.
// AI provider: AI_PROVIDER / AI_MODEL / AI_API_KEY (see ../_shared/ai.ts).
//
// POST { kind: "image", path: "<user_id>/<file>.jpg" }   (file in the private label-photos bucket)
// POST { kind: "url",   url: "https://…" }
// → 200 { source: "open_food_facts", product, barcode } | { source: "ai", extraction, sourceUrl?, truncated }

import { z } from 'npm:zod@4.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'
import { AiError, generateJson, type AiPart } from '../_shared/ai.ts'
import { corsHeaders, json } from '../_shared/cors.ts'
import { barcodeFromOffUrl, gtinFromHtml, offProductWithNutrition } from '../_shared/off.ts'
import { assertSafeUrl, fetchPage, pageToText, UrlError } from '../_shared/page.ts'

const n = () => z.number().nullable()
export const Extraction = z.object({
  found: z.boolean().describe('false if the source shows no nutrition information'),
  name: z.string().nullable(),
  brand: z.string().nullable(),
  basis: z.enum(['per_100g', 'per_100ml', 'per_serving']),
  serving_size_g: n().describe('weight of one serving in grams, only if stated'),
  serving_label: z.string().nullable().describe('e.g. "1 lata", "1 ración (30 g)"'),
  energy_kcal: n(),
  energy_kj: n(),
  protein_g: n(),
  carbs_g: n().describe('total carbohydrates (hidratos de carbono), not sugars'),
  fat_g: n().describe('total fat (grasas), not saturates'),
  fiber_g: n(),
  sugar_g: n(),
  salt_g: n(),
  confidence: z.enum(['high', 'medium', 'low']),
  notes: z.string().nullable().describe('one short sentence on anything to double-check, or null'),
})

const SYSTEM = `You read nutrition information for a personal food-logging app used in Barcelona. Extract exactly what the source states. Never estimate, calculate or invent numbers.

- Labels are often in Spanish or Catalan: valor energético (kJ / kcal), grasas, de las cuales saturadas, hidratos de carbono, de los cuales azúcares, fibra alimentaria, proteínas, sal.
- Prefer the "por 100 g" / "por 100 ml" column (basis per_100g or per_100ml). Use the per-serving column (por ración / porción) only when no per-100 column exists, and then give serving_size_g if the serving weight is printed.
- Recipe pages usually state nutrition per serving: use basis per_serving and give serving_size_g only if the page states the serving weight.
- serving_size_g and serving_label describe a real portion (por ración / porción / 1 lata). Never fill them from the "por 100 g" column header: use null when no portion is stated.
- Put the kcal figure in energy_kcal and the kJ figure in energy_kj, exactly as printed. Do not convert between them.
- carbs_g is total carbohydrates, not sugars. fat_g is total fat, not saturates.
- Use null for anything not shown or not readable. Set found to false if there is no nutrition information at all.
- name is the product or recipe name as printed (keep the original language); brand only if visible.
- confidence is low when the photo is blurry, cropped or at an angle, or the columns are ambiguous.
- notes: one short sentence on anything the user should double-check, or null.`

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

  let parts: AiPart[]
  let sourceUrl: string | undefined
  let truncated = false

  try {
    if (body.kind === 'image') {
      if (!body.path.startsWith(`${userId}/`) || body.path.includes('..')) return json({ error: 'Invalid photo path' }, 400)
      const { data: blob, error } = await supabase.storage.from('label-photos').download(body.path)
      if (error || !blob) return json({ error: 'Photo not found' }, 404)
      parts = [
        { type: 'image', mediaType: blob.type || 'image/jpeg', base64: encodeBase64(await blob.arrayBuffer()) },
        { type: 'text', text: 'Extract the nutrition information from this label photo.' },
      ]
    } else {
      // 1. An Open Food Facts product link: no page fetch, no AI.
      const offCode = barcodeFromOffUrl(assertSafeUrl(body.url))
      if (offCode) {
        const product = await offProductWithNutrition(offCode)
        if (product) return json({ source: 'open_food_facts', product, barcode: offCode })
      }
      const page = await fetchPage(body.url)
      // 2. A shop page with the product's barcode (schema.org gtin): try Open Food Facts first.
      const gtin = gtinFromHtml(page.html)
      if (gtin) {
        const product = await offProductWithNutrition(gtin)
        if (product) return json({ source: 'open_food_facts', product, barcode: gtin })
      }
      // 3. Otherwise read the page with AI.
      const maxChars = Number(Deno.env.get('AI_MAX_INPUT_CHARS')) || undefined
      const { text, truncated: cut } = pageToText(page.html, maxChars)
      sourceUrl = page.finalUrl
      truncated = cut
      parts = [
        {
          type: 'text',
          text: `Extract the nutrition information from this web page (${page.finalUrl}).${cut ? ' The page was long; these are the parts around nutrition words.' : ''}\n\n<page>\n${text}\n</page>`,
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
    const extraction = await generateJson({ name: 'nutrition_facts', system: SYSTEM, parts, schema: Extraction })
    return json({ source: 'ai', extraction, sourceUrl, truncated })
  } catch (e) {
    if (e instanceof AiError) {
      console.error('AI error', e.kind, e.message)
      const map = {
        config: [500, 'AI is not configured yet.'],
        rate_limit: [429, 'The AI’s free quota is used up for now. Try again in a minute, or enter the values by hand.'],
        refused: [422, 'Could not read nutrition information from that source.'],
        invalid_output: [502, 'Could not read nutrition information from that source.'],
        upstream: [502, 'The AI service had a problem. Try again.'],
      } as const
      const [status, message] = map[e.kind]
      return json({ error: message }, status)
    }
    console.error('unexpected', e)
    return json({ error: 'Something went wrong.' }, 500)
  }
})
