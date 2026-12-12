import { describe, expect, it } from 'vitest'
import { parseNumber, scalePer100g, sumMacros } from './nutrition'

describe('scalePer100g', () => {
  it('scales salmon 150 g', () => {
    expect(scalePer100g({ kcal_100g: 208, protein_100g: 20, carbs_100g: 0, fat_100g: 13 }, 150)).toEqual({
      kcal: 312, protein_g: 30, carbs_g: 0, fat_g: 19.5,
    })
  })
  it('rounds to 1 decimal', () => {
    expect(scalePer100g({ kcal_100g: 33.3, protein_100g: 1.11, carbs_100g: 2.22, fat_100g: 0.05 }, 33).protein_g).toBe(0.4)
  })
  it('returns zeros for invalid grams', () => {
    expect(scalePer100g({ kcal_100g: 100, protein_100g: 10, carbs_100g: 10, fat_100g: 1 }, NaN).kcal).toBe(0)
    expect(scalePer100g({ kcal_100g: 100, protein_100g: 10, carbs_100g: 10, fat_100g: 1 }, -5).kcal).toBe(0)
  })
})

describe('sumMacros', () => {
  it('handles numeric strings from Postgres numeric columns', () => {
    const rows = [{ kcal: '100.5', protein_g: '10', carbs_g: '1', fat_g: '2' }] as unknown as Parameters<typeof sumMacros>[0]
    expect(sumMacros([...rows, { kcal: 0.1, protein_g: 0.2, carbs_g: 0, fat_g: 0 }])).toEqual({
      kcal: 100.6, protein_g: 10.2, carbs_g: 1, fat_g: 2,
    })
  })
})

describe('parseNumber', () => {
  it('accepts decimal comma', () => expect(parseNumber('12,5')).toBe(12.5))
  it('rejects junk and empty', () => {
    expect(parseNumber('')).toBeNaN()
    expect(parseNumber('abc')).toBeNaN()
  })
})

import { kcalOf, per100FromExtraction } from './nutrition'
import type { Extraction } from './types'

const base: Extraction = {
  found: true, name: 'Atún claro', brand: 'Calvo', basis: 'per_100g', serving_size_g: null, serving_label: null,
  energy_kcal: 186, energy_kj: 778, protein_g: 25, carbs_g: 0, fat_g: 9.5, fiber_g: null, sugar_g: 0, salt_g: 0.95,
  confidence: 'high', notes: null,
}

describe('per100FromExtraction', () => {
  it('passes per-100 g values through', () => {
    const r = per100FromExtraction(base)
    expect(r.per100).toEqual({ kcal_100g: 186, protein_100g: 25, carbs_100g: 0, fat_100g: 9.5 })
    expect(r.extras.salt_100g).toBe(0.95)
  })
  it('derives kcal from kJ only when kcal is missing', () => {
    expect(kcalOf({ energy_kcal: null, energy_kj: 778 })).toBeCloseTo(185.95, 1)
    expect(kcalOf({ energy_kcal: 186, energy_kj: 9999 })).toBe(186)
  })
  it('scales per-serving values using the printed serving weight', () => {
    const r = per100FromExtraction({ ...base, basis: 'per_serving', serving_size_g: 80, energy_kcal: 149, protein_g: 20, fat_g: 7.6 })
    expect(r.per100?.kcal_100g).toBe(186.3)
    expect(r.per100?.protein_100g).toBe(25)
    expect(r.per100?.fat_100g).toBe(9.5)
  })
  it('asks for the serving weight when it is unknown, then uses it', () => {
    const ex = { ...base, basis: 'per_serving' as const, serving_size_g: null, energy_kcal: 420, protein_g: 30 }
    expect(per100FromExtraction(ex).needsServingGrams).toBe(true)
    expect(per100FromExtraction(ex, 350).per100?.kcal_100g).toBe(120)
  })
  it('keeps missing values null', () => {
    expect(per100FromExtraction({ ...base, protein_g: null }).per100?.protein_100g).toBeNull()
  })
})
