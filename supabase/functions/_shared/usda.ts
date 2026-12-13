// USDA FoodData Central (free): generic foods such as "egg, whole, raw" with values per 100 g.
// https://fdc.nal.usda.gov/api-guide.html

export interface GenericFood {
  id: number
  name: string
  kcal_100g: number
  protein_100g: number
  carbs_100g: number
  fat_100g: number
}

interface UsdaNutrient {
  nutrientId?: number
  nutrientNumber?: string
  value?: number
}
export interface UsdaHit {
  fdcId: number
  description: string
  foodNutrients?: UsdaNutrient[]
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Value of the first matching nutrient id (energy has several: 1008 kcal, 2047/2048 Atwater). */
function nutrient(n: UsdaNutrient[], ids: number[]): number | null {
  for (const id of ids) {
    const f = n.find(x => x.nutrientId === id || x.nutrientNumber === String(id))
    if (f && typeof f.value === 'number' && f.value >= 0) return f.value
  }
  return null
}

/** "EGG, WHOLE, RAW, FRESH" → "Egg, whole, raw, fresh". */
export function tidyName(s: string): string {
  const t = s.trim().replace(/\s+/g, ' ')
  return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t
}

/** Parts and processed variants ("egg white", "dried", "powder") rank after the plain food, unless asked for. */
const VARIANT = /\b(white|yolk|dried|dehydrated|powder|substitute|imitation|mix|canned|frozen|flour|bagels?|bread|noodles?|salad)\b/i

/** Hits that have calories and the three macros, once per name, plain foods first, then USDA's own order. */
export function toGenericFoods(hits: UsdaHit[], max = 10, query = ''): GenericFood[] {
  const asked = query.toLowerCase().trim()
  const stem = asked.replace(/s$/, '')
  // 0: the food itself (name starts with what was typed) · +1: a part/variant of it · +2: something else that mentions it
  const rank = (d: string) => {
    const v = VARIANT.exec(d)
    const variant = v && !asked.includes(v[0].toLowerCase()) ? 1 : 0
    return (d.toLowerCase().startsWith(stem) ? 0 : 2) + variant
  }
  const ordered = hits.map((h, i) => ({ h, i })).sort((a, b) => rank(a.h.description) - rank(b.h.description) || a.i - b.i).map(x => x.h)
  const seen = new Set<string>()
  const out: GenericFood[] = []
  for (const h of ordered) {
    const n = h.foodNutrients ?? []
    const kcal = nutrient(n, [1008, 2047, 2048])
    const protein = nutrient(n, [1003])
    const fat = nutrient(n, [1004])
    const carbs = nutrient(n, [1005])
    if (kcal == null || protein == null || fat == null || carbs == null) continue
    const name = tidyName(h.description)
    if (seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    out.push({ id: h.fdcId, name, kcal_100g: Math.round(kcal), protein_100g: round1(protein), carbs_100g: round1(carbs), fat_100g: round1(fat) })
    if (out.length >= max) break
  }
  return out
}

export class UsdaError extends Error {
  constructor(message: string, public status = 502) {
    super(message)
  }
}

/** Search Foundation and SR Legacy foods (values per 100 g, no brands). */
export async function searchUsda(query: string, apiKey: string, fetchFn: typeof fetch = fetch): Promise<GenericFood[]> {
  const params = new URLSearchParams({ api_key: apiKey, query, dataType: 'Foundation,SR Legacy', pageSize: '25' })
  let res: Response
  try {
    res = await fetchFn(`https://api.nal.usda.gov/fdc/v1/foods/search?${params}`, { signal: AbortSignal.timeout(8_000) })
  } catch {
    throw new UsdaError('Couldn’t reach the USDA food database.')
  }
  if (res.status === 429) throw new UsdaError('The USDA food database search limit was reached (it resets every hour). A personal USDA_API_KEY raises it.', 429)
  if (res.status === 403 || res.status === 401) throw new UsdaError('The USDA API key was rejected. Check USDA_API_KEY.', 502)
  if (!res.ok) throw new UsdaError(`The USDA food database returned an error (${res.status}).`)
  const data = (await res.json()) as { foods?: UsdaHit[] }
  return toGenericFoods(data.foods ?? [], 10, query)
}
