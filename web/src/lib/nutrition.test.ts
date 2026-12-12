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
