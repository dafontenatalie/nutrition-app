// ask: turn a chat message into a structured request. The AI only interprets.
// The app then matches foods (saved foods → Open Food Facts → AI estimate), does all maths,
// and nothing is logged until the user taps to confirm.
//
// POST { message, date: "YYYY-MM-DD", meal_hint }  → 200 { intent, meal, items[], goal, reply }
// Saved foods are sent to the AI as a short numbered list; numbers are mapped back to ids here.

import { z } from 'npm:zod@4.6.7'
import { AiError, aiConfig, generateJson } from '../_shared/ai.ts'
import { asCaller } from '../_shared/auth.ts'
import { corsHeaders, json } from '../_shared/cors.ts'

const MEALS = ['breakfast', 'morning_snack', 'lunch', 'dessert', 'afternoon_snack', 'dinner'] as const
const MAX_FOODS_IN_PROMPT = 120

const Per100 = z
  .object({ kcal: z.number(), protein_g: z.number(), carbs_g: z.number(), fat_g: z.number() })
  .nullable()
  .describe('typical values per 100 g as eaten, ONLY when saved_food is null and it is a generic food; else null')

export const AskSchema = z.object({
  intent: z.enum(['log', 'amount_for_goal', 'remaining', 'other']),
  meal: z.enum(MEALS).nullable().describe('meal named or clearly implied; null if none'),
  items: z
    .array(
      z.object({
        name: z.string().describe('food name as the user said it'),
        brand: z.string().nullable().describe('brand if the user named one (e.g. Hacendado), else null'),
        saved_food: z.number().int().nullable().describe('number of the matching saved food, or null'),
        grams: z.number().nullable().describe('amount in grams; convert household measures to grams'),
        grams_estimated: z.boolean().describe('true if grams were not stated by the user in g/kg'),
        amount_text: z.string().nullable().describe('the amount as the user said it, e.g. "medio vaso", "2 huevos"'),
        estimate_per_100g: Per100,
      }),
    )
    .describe('foods to log (intent log); empty otherwise'),
  goal: z
    .object({
      food_name: z.string(),
      saved_food: z.number().int().nullable(),
      nutrient: z.enum(['kcal', 'protein', 'carbs', 'fat']),
      amount: z.number().describe('target amount of the nutrient (g, or kcal)'),
      estimate_per_100g: Per100,
    })
    .nullable()
    .describe('for intent amount_for_goal, e.g. "how much tofu for 30 g protein"; else null'),
  reply: z.string().nullable().describe('only for intent other: one or two short sentences; else null'),
})
export type Ask = z.infer<typeof AskSchema>

const SYSTEM = `You interpret short messages for a personal food-logging app (user in Barcelona, pescatarian; messages in Spanish, Catalan or English). Return JSON only. You never calculate macros or totals: the app does all maths.

Intents:
- log: the user ate / will eat something ("150 g de salmón y medio vaso de arroz para cenar"). List each food in items.
- amount_for_goal: how much of a food gives an amount of a nutrient ("¿cuánto tofu seco para 30 g de proteína?"). Fill goal.
- remaining: what is left today / how am I doing / what can I still eat. No items, no goal.
- other: anything else. Put a brief, helpful answer in reply; do not invent numbers about the user's day.

Rules for items and goal:
- Match each food to the saved foods list when it is clearly the same food (language and spelling may differ). Put its number in saved_food, else null.
- grams: use exactly what the user stated (g, kg). For household amounts (un vaso, una cucharada, 2 huevos, una lata, un plátano) give a typical weight in grams and set grams_estimated true. Use the default portion shown for a saved food when no amount is given. Never leave grams null for a log item.
- Cooked vs raw matters: "arroz" in a meal is cooked rice unless the user says raw/crudo.
- estimate_per_100g: only for generic foods with no saved match and no brand, typical values per 100 g as eaten (e.g. cooked rice ~130 kcal). null when saved_food is set or a brand was named.
- Meals: desayuno = breakfast; almuerzo / media mañana = morning_snack; comida = lunch; postre = dessert; merienda = afternoon_snack; cena = dinner. If no meal is mentioned use null.`

const Body = z.object({
  message: z.string().trim().min(1).max(500),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const caller = await asCaller(req)
  if (!caller) return json({ error: 'Not signed in' }, 401)
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return json({ error: 'Invalid request' }, 400)

  const { data: foods, error } = await caller.supabase
    .from('foods')
    .select('id, name, brand, default_grams')
    .order('last_used_at', { ascending: false, nullsFirst: false })
    .limit(MAX_FOODS_IN_PROMPT)
  if (error) return json({ error: 'Could not load your foods.' }, 500)

  const list = (foods ?? [])
    .map((f, i) => `${i + 1}. ${f.name}${f.brand ? ` (${f.brand})` : ''}${f.default_grams ? ` · usual ${Number(f.default_grams)} g` : ''}`)
    .join('\n')
  const text = `Saved foods:\n${list || '(none yet)'}\n\nMessage: ${parsed.data.message}`

  try {
    const config = aiConfig()
    const chatModel = Deno.env.get('AI_CHAT_MODEL')
    const ask = await generateJson(
      { name: 'food_request', system: SYSTEM, parts: [{ type: 'text', text }], schema: AskSchema },
      chatModel ? { ...config, model: chatModel } : config,
    )
    const idOf = (n: number | null) => (n !== null && foods && n >= 1 && n <= foods.length ? foods[n - 1].id : null)
    return json({
      ...ask,
      items: ask.intent === 'log' ? ask.items.map(i => ({ ...i, saved_food: idOf(i.saved_food) })) : [],
      goal: ask.intent === 'amount_for_goal' && ask.goal ? { ...ask.goal, saved_food: idOf(ask.goal.saved_food) } : null,
    })
  } catch (e) {
    if (e instanceof AiError) {
      console.error('AI error', e.kind, e.message)
      const map = {
        config: [500, 'AI is not configured yet.'],
        rate_limit: [429, 'The AI’s free quota is used up for now. Try again in a minute.'],
        refused: [422, 'I couldn’t answer that one.'],
        invalid_output: [502, 'I didn’t understand that. Try rephrasing, e.g. “150 g salmón para cenar”.'],
        upstream: [502, 'The AI service had a problem. Try again.'],
      } as const
      const [status, message] = map[e.kind]
      return json({ error: message }, status)
    }
    console.error('ask', e)
    return json({ error: 'Something went wrong.' }, 500)
  }
}
