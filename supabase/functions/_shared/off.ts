// Server-side Open Food Facts lookup, used before any AI call for links.
const FIELDS = 'code,product_name,product_name_es,brands,nutriments,serving_quantity,serving_size'

export const isBarcode = (s: string) => /^[0-9]{8,14}$/.test(s)

/** Barcode from an openfoodfacts.org product URL, e.g. https://es.openfoodfacts.org/producto/8480000180551/… */
export function barcodeFromOffUrl(url: URL): string | null {
  if (!/(^|\.)openfoodfacts\.org$/.test(url.hostname)) return null
  const m = url.pathname.match(/\/(?:product|producto|produit)\/([0-9]{8,14})(?:\/|$)/)
  return m ? m[1] : null
}

/** GTIN/EAN from schema.org Product JSON-LD (gtin13, gtin, gtin12, gtin8, gtin14). */
export function gtinFromHtml(html: string): string | null {
  const m = html.match(/"gtin(?:13|12|14|8)?"\s*:\s*"?([0-9]{8,14})"?/)
  return m ? m[1] : null
}

/** Whether an OFF product has calories + the three macros (per 100 g or per serving). */
function hasNutrition(n: Record<string, unknown> | undefined): boolean {
  if (!n) return false
  const has = (s: string) =>
    (n[`energy-kcal${s}`] != null || n[`energy-kj${s}`] != null) &&
    n[`proteins${s}`] != null && n[`carbohydrates${s}`] != null && n[`fat${s}`] != null
  return has('_100g') || has('_serving')
}

/** The OFF product if it exists and has nutrition values; null otherwise (never throws). */
export async function offProductWithNutrition(code: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${FIELDS}`, {
      signal: AbortSignal.timeout(8_000),
      headers: { 'User-Agent': 'NutriPersonal/1.0 (personal food log)' },
    })
    if (!res.ok) return null
    const body = await res.json()
    return body?.status === 1 && hasNutrition(body.product?.nutriments) ? body.product : null
  } catch {
    return null
  }
}
