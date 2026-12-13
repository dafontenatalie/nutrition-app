import { describe, expect, it, vi } from 'vitest'
import { chatTotals, gramsForGoal, mealForTime, remaining, resolveItem } from './ask'
import type { Food } from './types'

const tofu: Food = {
  id: 'f1', user_id: 'u', name: 'Tofu seco', brand: null, barcode: null,
  kcal_100g: 144, protein_100g: 15.6, carbs_100g: 1.2, fat_100g: 8.1,
  kind: 'product', default_grams: 125, use_count: 3, last_used_at: null, created_at: '',
}
const item = (o: object) => ({ name: 'x', brand: null, saved_food: null, grams: 100, grams_estimated: false, amount_text: null, estimate_per_100g: null, ...o })

describe('gramsForGoal', () => {
  it('computes grams for a protein goal, rounded to 5 g', () => {
    expect(gramsForGoal({ kcal_100g: 144, protein_100g: 15.6, carbs_100g: 1.2, fat_100g: 8.1 }, 'protein', 30)).toBe(190) // 192.3
  })
  it('is null when the food has none of the nutrient', () => {
    expect(gramsForGoal({ kcal_100g: 0, protein_100g: 0, carbs_100g: 0, fat_100g: 0 }, 'protein', 30)).toBeNull()
  })
})

describe('remaining', () => {
  it('subtracts per macro, negative when over', () => {
    expect(remaining({ kcal: 1800, protein_g: 120, carbs_g: 180, fat_g: 60 }, { kcal: 1900, protein_g: 80, carbs_g: 100, fat_g: 70 }))
      .toEqual({ kcal: -100, protein_g: 40, carbs_g: 80, fat_g: -10 })
  })
})

describe('resolveItem', () => {
  it('uses the saved food first (and its usual portion when no grams)', async () => {
    const search = vi.fn()
    const r = await resolveItem(item({ saved_food: 'f1', grams: null }), [tofu], search)
    expect(r).toMatchObject({ source: 'saved', name: 'Tofu seco', grams: 125, food: tofu })
    expect(search).not.toHaveBeenCalled()
  })
  it('tries Open Food Facts only for branded products', async () => {
    const search = vi.fn().mockResolvedValue([{ code: '1', product_name: 'Atún claro', brands: 'Hacendado', nutriments: { 'energy-kcal_100g': 186, proteins_100g: 25, carbohydrates_100g: 0, fat_100g: 9.5 } }])
    const r = await resolveItem(item({ name: 'atún', brand: 'Hacendado', estimate_per_100g: { kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1 } }), [], search)
    expect(r).toMatchObject({ source: 'open_food_facts', per100: { kcal_100g: 186, protein_100g: 25, carbs_100g: 0, fat_100g: 9.5 } })
  })
  it('falls back to the AI estimate, marked as such', async () => {
    const search = vi.fn()
    const r = await resolveItem(item({ name: 'arroz', estimate_per_100g: { kcal: 130, protein_g: 2.7, carbs_g: 28, fat_g: 0.3 } }), [], search)
    expect(r).toMatchObject({ source: 'estimate', per100: { kcal_100g: 130 } })
    expect(search).not.toHaveBeenCalled()
  })
  it('needs manual values when nothing is known', async () => {
    const r = await resolveItem(item({ name: 'algo', brand: 'X' }), [], vi.fn().mockResolvedValue([]))
    expect(r.source).toBe('none')
  })
})

it('chatTotals sums only complete items', () => {
  const per100 = { kcal_100g: 200, protein_100g: 20, carbs_100g: 10, fat_100g: 5 }
  expect(chatTotals([
    { key: 'a', name: 'a', brand: null, grams: 150, gramsEstimated: false, amountText: null, per100, source: 'saved', food: null },
    { key: 'b', name: 'b', brand: null, grams: null, gramsEstimated: true, amountText: null, per100, source: 'estimate', food: null },
  ])).toEqual({ kcal: 300, protein_g: 30, carbs_g: 15, fat_g: 7.5 })
})

it('mealForTime', () => {
  expect(mealForTime(new Date(2026, 0, 1, 8))).toBe('breakfast')
  expect(mealForTime(new Date(2026, 0, 1, 14))).toBe('lunch')
  expect(mealForTime(new Date(2026, 0, 1, 21))).toBe('dinner')
})
