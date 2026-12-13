import { assertEquals } from 'jsr:@std/assert@1'
import { tidyName, toGenericFoods } from './usda.ts'

const n = (kcal: number, p: number, f: number, c: number) => [
  { nutrientId: 1008, value: kcal }, { nutrientId: 1003, value: p }, { nutrientId: 1004, value: f }, { nutrientId: 1005, value: c },
]

Deno.test('maps USDA nutrients to per-100 g values', () => {
  const [egg] = toGenericFoods([{ fdcId: 1, description: 'Egg, whole, raw, fresh', foodNutrients: n(143, 12.56, 9.51, 0.72) }])
  assertEquals(egg, { id: 1, name: 'Egg, whole, raw, fresh', kcal_100g: 143, protein_100g: 12.6, carbs_100g: 0.7, fat_100g: 9.5 })
})

Deno.test('falls back to Atwater energy when kcal (1008) is missing', () => {
  const [x] = toGenericFoods([{ fdcId: 2, description: 'Rice', foodNutrients: [{ nutrientId: 2047, value: 130 }, ...n(0, 2.7, 0.3, 28).slice(1)] }])
  assertEquals(x.kcal_100g, 130)
})

Deno.test('skips foods without all four values and duplicate names', () => {
  const out = toGenericFoods([
    { fdcId: 1, description: 'Incomplete', foodNutrients: [{ nutrientId: 1008, value: 100 }] },
    { fdcId: 2, description: 'EGG, WHOLE', foodNutrients: n(143, 12, 9, 1) },
    { fdcId: 3, description: 'Egg, whole', foodNutrients: n(150, 12, 10, 1) },
  ])
  assertEquals(out.map(o => o.id), [2])
  assertEquals(out[0].name, 'Egg, whole')
})

Deno.test('tidyName lower-cases shouting only', () => {
  assertEquals(tidyName('CHICKEN, BREAST'), 'Chicken, breast')
  assertEquals(tidyName('Greek Yogurt'), 'Greek Yogurt')
})

Deno.test('plain foods come before parts and processed variants, unless asked for', () => {
  const hits = [
    { fdcId: 1, description: 'Egg white, raw', foodNutrients: n(52, 11, 0.2, 0.7) },
    { fdcId: 2, description: 'Egg, whole, raw', foodNutrients: n(143, 12, 9.5, 0.7) },
    { fdcId: 3, description: 'Bread, egg', foodNutrients: n(287, 10, 5, 50) },
    { fdcId: 4, description: 'Crackers, matzo, egg', foodNutrients: n(391, 11, 4, 77) },
  ]
  assertEquals(toGenericFoods(hits, 10, 'egg').map(o => o.id), [2, 1, 4, 3])
  assertEquals(toGenericFoods(hits, 10, 'eggs').map(o => o.id), [2, 1, 4, 3])
  assertEquals(toGenericFoods(hits, 10, 'egg white').map(o => o.id)[0], 1)
})
