import { describe, expect, it } from 'vitest'
import { headline, suggestFood, upcomingMeals, walkKm } from './headline'
import type { DailyTarget, Food, FoodLog, Meal } from './types'

const target: DailyTarget = {
  id: 't', user_id: 'u', effective_from: '2026-12-01', notes: null, created_at: '',
  kcal: 1480, protein_g: 108, carbs_g: 158, fat_g: 33,
  meals: {
    breakfast: { kcal: 280, protein_g: 28, carbs_g: 18, fat_g: 8 },
    morning_snack: { kcal: 80, protein_g: 1, carbs_g: 20, fat_g: 0 },
    lunch: { kcal: 350, protein_g: 28, carbs_g: 32, fat_g: 8 },
    dessert: { kcal: 100, protein_g: 1, carbs_g: 12, fat_g: 6 },
    afternoon_snack: { kcal: 280, protein_g: 22, carbs_g: 28, fat_g: 3 },
    dinner: { kcal: 390, protein_g: 28, carbs_g: 48, fat_g: 8 },
  },
}
const log = (meal: Meal, kcal: number): FoodLog => ({
  id: meal + kcal, user_id: 'u', log_date: '2026-12-12', meal, food_id: null, label: 'x', grams: 100,
  source: 'manual', note: null, created_at: '', kcal, protein_g: 0, carbs_g: 0, fat_g: 0,
})
const food = (name: string, kcal_100g: number, grams: number, use_count = 1): Food => ({
  id: name, user_id: 'u', name, brand: null, barcode: null, kind: 'product', default_grams: grams, use_count, last_used_at: null, created_at: '',
  kcal_100g, protein_100g: 10, carbs_100g: 10, fat_100g: 5,
})
const at = (h: number, m = 0) => new Date(2026, 11, 12, h, m)
const base = { date: '2026-12-12', today: '2026-12-12', target, foods: [] as Food[] }
const text = (h: ReturnType<typeof headline>) => h.title.map(r => r.text).join('')

describe('walkKm', () => {
  it('rounds up to half kilometres, min 0.5', () => {
    expect(walkKm(10)).toBe(0.5)
    expect(walkKm(120)).toBe(2)
    expect(walkKm(121)).toBe(2.5)
  })
})

describe('upcomingMeals', () => {
  it('lists unlogged meals from the meal of the moment', () => {
    expect(upcomingMeals([log('lunch', 300)], at(13))).toEqual(['dessert', 'afternoon_snack', 'dinner'])
  })
})

describe('suggestFood', () => {
  it('picks the most used food that fits the budget', () => {
    const foods = [food('Big', 450, 100, 9), food('Salmón', 200, 150, 5), food('Yogur', 60, 125, 8)]
    expect(suggestFood(foods, 390)?.food.name).toBe('Salmón') // Big is 450 > 390 + 25
  })
  it('returns null when nothing fits', () => expect(suggestFood([food('Nuts', 600, 30)], 390)).toBeNull())
})

describe('headline', () => {
  it('is off target with a walk tip when over', () => {
    const h = headline({ ...base, logs: [log('breakfast', 1000), log('lunch', 600)], now: at(15) })
    expect(h.status).toBe('off')
    expect(text(h)).toBe('2 km walk can bring you back to target')
  })

  it('warns when what is left is less than the plan still needs', () => {
    const h = headline({ ...base, logs: [log('breakfast', 600), log('lunch', 600)], now: at(17) })
    // left 280; afternoon snack + dinner planned 670
    expect(h.status).toBe('watch')
    expect(text(h)).toBe('Hold on, you have only 280 kcal more')
    expect(h.summary).toBe('Your plan still has afternoon snack and dinner (670 kcal).')
  })

  it('suggests a saved food for the next meal when on track', () => {
    const h = headline({ ...base, foods: [food('Salmón', 200, 150)], logs: [log('breakfast', 280), log('lunch', 350), log('afternoon_snack', 280)], now: at(20) })
    expect(h.status).toBe('on')
    expect(text(h)).toBe('How about Salmón for dinner?')
    expect(h.suggestion).toMatchObject({ meal: 'dinner', grams: 150, kcal: 300 })
  })

  it('never warns or suggests for past days', () => {
    const h = headline({ ...base, date: '2026-12-11', logs: [log('dinner', 1500)] })
    expect(h.status).toBe('on')
    expect(h.suggestion).toBeNull()
  })

  it('has no status without a target', () => expect(headline({ ...base, target: null, logs: [] }).status).toBeNull())
})
