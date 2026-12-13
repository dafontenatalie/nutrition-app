import { describe, expect, it } from 'vitest'
import { recipeTotals } from './recipe'

const food = (kcal: number, p: number, c: number, f: number) => ({ kcal_100g: kcal, protein_100g: p, carbs_100g: c, fat_100g: f })

describe('recipeTotals', () => {
  it('adds ingredients and gives values per 100 g of the finished recipe', () => {
    const r = recipeTotals([
      { per100: food(100, 10, 0, 5), grams: 200 }, // 200 kcal, 20 P, 0 C, 10 F
      { per100: food(350, 10, 70, 1), grams: 100 }, // 350 kcal, 10 P, 70 C, 1 F
    ])
    expect(r.grams).toBe(300)
    expect(r.total.kcal).toBeCloseTo(550, 0)
    expect(r.total.protein_g).toBeCloseTo(30, 0)
    expect(r.per100.kcal_100g).toBeCloseTo(183.3, 1)
    expect(r.per100.carbs_100g).toBeCloseTo(23.3, 1)
  })

  it('is all zeros without ingredients', () => {
    const r = recipeTotals([])
    expect(r.grams).toBe(0)
    expect(r.per100).toEqual(food(0, 0, 0, 0))
  })
})
