import { describe, expect, it } from 'vitest'
import { isBarcode, offToExtraction } from './off'
import { per100FromExtraction } from './nutrition'

describe('offToExtraction', () => {
  it('uses per-100 g values (real shape, strings allowed)', () => {
    const ex = offToExtraction({
      code: '8480000180551',
      product_name_es: 'Atún Claro en Aceite de Girasol',
      brands: 'Hacendado, MERCADONA',
      nutriments: { 'energy-kcal_100g': 251.666666666667, proteins_100g: '21', carbohydrates_100g: 0, fat_100g: 18.6, salt_100g: 1.1 },
    })
    expect(ex.found).toBe(true)
    expect(ex.brand).toBe('Hacendado')
    expect(ex.basis).toBe('per_100g')
    expect(per100FromExtraction(ex).per100).toEqual({ kcal_100g: 251.7, protein_100g: 21, carbs_100g: 0, fat_100g: 18.6 })
  })
  it('falls back to per-serving values and converts with serving_quantity', () => {
    const ex = offToExtraction({
      code: '123456',
      product_name: 'Barrita',
      serving_quantity: '40',
      nutriments: { 'energy-kcal_serving': 160, proteins_serving: 8, carbohydrates_serving: 20, fat_serving: 4 },
    })
    expect(ex.basis).toBe('per_serving')
    expect(per100FromExtraction(ex).per100).toEqual({ kcal_100g: 400, protein_100g: 20, carbs_100g: 50, fat_100g: 10 })
  })
  it('reads brands from the search service format', () => {
    const ex = offToExtraction({ code: '1', brands: ['xx:hacendado', 'xx:mercadona'], nutriments: {} })
    expect(ex.brand).toBe('Hacendado')
  })
  it('marks products without nutrition as not found', () => {
    expect(offToExtraction({ code: '1', product_name: 'x', nutriments: {} }).found).toBe(false)
  })
  it('derives kcal from kJ via shared code when kcal is missing', () => {
    const ex = offToExtraction({ code: '1', nutriments: { 'energy-kj_100g': 418.4, proteins_100g: 1, carbohydrates_100g: 1, fat_100g: 1 } })
    expect(per100FromExtraction(ex).per100?.kcal_100g).toBe(100)
  })
})

describe('isBarcode', () => {
  it('accepts EAN/UPC digits only', () => {
    expect(isBarcode('8480000180551')).toBe(true)
    expect(isBarcode('84800a')).toBe(false)
  })
})

describe('lookupBarcode', () => {
  it('returns null for an unknown barcode (OFF answers 404)', async () => {
    const { lookupBarcode } = await import('./off')
    const orig = globalThis.fetch
    globalThis.fetch = (async () => new Response('{"status":0}', { status: 404 })) as typeof fetch
    try {
      expect(await lookupBarcode('2900000000005')).toBeNull()
    } finally {
      globalThis.fetch = orig
    }
  })
  it('still reports real errors', async () => {
    const { lookupBarcode } = await import('./off')
    const orig = globalThis.fetch
    globalThis.fetch = (async () => new Response('', { status: 500 })) as typeof fetch
    try {
      await expect(lookupBarcode('2900000000005')).rejects.toThrow('(500)')
    } finally {
      globalThis.fetch = orig
    }
  })
})
