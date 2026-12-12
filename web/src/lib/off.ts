// Open Food Facts: free, open product database (https://world.openfoodfacts.org).
// Called directly from the browser (CORS is open). Barcode lookups use the product API;
// name search uses OFF's search service (search.openfoodfacts.org), since the old
// /cgi/search.pl endpoint now refuses requests. We only search when the user asks.
import type { Extraction } from './types'

const BASE = 'https://world.openfoodfacts.org'
const SEARCH = 'https://search.openfoodfacts.org/search'
const FIELDS = 'code,product_name,product_name_es,brands,nutriments,serving_quantity,serving_size'

interface OffNutriments {
  [key: string]: number | string | undefined
}

export interface OffProduct {
  code: string
  product_name?: string
  product_name_es?: string
  /** Product API: "Hacendado, MERCADONA"; search service: ["xx:hacendado"]. */
  brands?: string | string[]
  nutriments?: OffNutriments
  serving_quantity?: number | string
  serving_size?: string
}

export class OffError extends Error {}

async function get<T>(url: string, { notFoundOk = false } = {}): Promise<T | null> {
  let res: Response
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(12_000) })
  } catch {
    throw new OffError('Couldn’t reach Open Food Facts. Check your connection.')
  }
  if (res.status === 404 && notFoundOk) return null
  if (res.status === 429) throw new OffError('Open Food Facts is busy (too many searches). Try again in a minute.')
  if (!res.ok) throw new OffError(`Open Food Facts returned an error (${res.status}).`)
  return res.json() as Promise<T>
}

export const isBarcode = (s: string) => /^[0-9]{6,14}$/.test(s.trim())

/** Product by barcode, or null if Open Food Facts doesn't know it. */
export async function lookupBarcode(code: string): Promise<OffProduct | null> {
  // OFF answers an unknown barcode with HTTP 404 (status 0 in the body)
  const data = await get<{ status: number; product?: OffProduct }>(
    `${BASE}/api/v2/product/${encodeURIComponent(code.trim())}?fields=${FIELDS}`,
    { notFoundOk: true },
  )
  return data?.status === 1 && data.product ? data.product : null
}

/** Name search (Spanish names preferred). Only products with usable nutrition values are returned. */
export async function searchProducts(query: string): Promise<OffProduct[]> {
  const params = new URLSearchParams({ q: query.trim(), page_size: '30', langs: 'es', fields: FIELDS })
  const data = await get<{ hits?: OffProduct[] }>(`${SEARCH}?${params}`)
  return (data?.hits ?? []).filter(p => offToExtraction(p).found).slice(0, 24)
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}

export const offName = (p: OffProduct) => (p.product_name_es || p.product_name || '').trim()
export function offBrand(p: OffProduct): string | null {
  const first = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0]
  const brand = first?.replace(/^[a-z]{2}:/, '').trim()
  if (!brand) return null
  // the search service lower-cases brands ("hacendado"); show them capitalised
  return brand === brand.toLowerCase() ? brand.replace(/(^|\s)\p{L}/gu, c => c.toUpperCase()) : brand
}

/**
 * Map an OFF product onto the same shape the label reader uses, so the shared
 * per100FromExtraction() code does all the maths. Prefers per-100 g values.
 */
export function offToExtraction(p: OffProduct): Extraction {
  const n = p.nutriments ?? {}
  const pick = (suffix: '_100g' | '_serving') => ({
    energy_kcal: num(n[`energy-kcal${suffix}`]),
    energy_kj: num(n[`energy-kj${suffix}`]),
    protein_g: num(n[`proteins${suffix}`]),
    carbs_g: num(n[`carbohydrates${suffix}`]),
    fat_g: num(n[`fat${suffix}`]),
    fiber_g: num(n[`fiber${suffix}`]),
    sugar_g: num(n[`sugars${suffix}`]),
    salt_g: num(n[`salt${suffix}`]),
  })
  const per100 = pick('_100g')
  const perServing = pick('_serving')
  const complete = (v: typeof per100) =>
    (v.energy_kcal != null || v.energy_kj != null) && v.protein_g != null && v.carbs_g != null && v.fat_g != null
  const servingG = num(p.serving_quantity)
  const usePer100 = complete(per100) || !complete(perServing)
  const values = usePer100 ? per100 : perServing
  const missing = !complete(values)
  return {
    found: complete(per100) || complete(perServing),
    name: offName(p) || null,
    brand: offBrand(p),
    basis: usePer100 ? 'per_100g' : 'per_serving',
    serving_size_g: servingG,
    serving_label: p.serving_size?.trim() || null,
    ...values,
    confidence: missing ? 'low' : 'medium',
    notes: missing ? 'Some values are missing in Open Food Facts; fill them in from the pack.' : null,
  }
}
