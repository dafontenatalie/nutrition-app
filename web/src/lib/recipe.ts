import type { Macros, Per100g } from './types'
import { scalePer100g } from './nutrition'

export interface RecipeLine {
  per100: Per100g
  grams: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Adds the ingredients up: totals for the whole recipe, and the same expressed per 100 g. */
export function recipeTotals(lines: RecipeLine[]): { grams: number; total: Macros; per100: Per100g } {
  const grams = lines.reduce((s, l) => s + l.grams, 0)
  const total = lines.reduce<Macros>(
    (t, l) => {
      const m = scalePer100g(l.per100, l.grams)
      return { kcal: t.kcal + m.kcal, protein_g: t.protein_g + m.protein_g, carbs_g: t.carbs_g + m.carbs_g, fat_g: t.fat_g + m.fat_g }
    },
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  )
  const per = (n: number) => (grams > 0 ? round1((n / grams) * 100) : 0)
  return {
    grams,
    total,
    per100: { kcal_100g: per(total.kcal), protein_100g: per(total.protein_g), carbs_100g: per(total.carbs_g), fat_100g: per(total.fat_g) },
  }
}
