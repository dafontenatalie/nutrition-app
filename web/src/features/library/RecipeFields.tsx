import { useMemo, useState } from 'react'
import { FIELD_BOX, FIELD_INPUT, NumberField } from '../../components/ui/NumberField'
import { fmt, parseNumber } from '../../lib/nutrition'
import { recipeTotals } from '../../lib/recipe'
import type { Food, RecipeItem } from '../../lib/types'
import type { RecipeInput } from '../../lib/data'

interface Line {
  key: string
  ingredientId: string
  grams: string
}

let n = 0
const key = () => `l${++n}`

/** State of a recipe being built: name, ingredient lines, serving size and the calculated totals. */
export function useRecipeDraft(products: Food[], recipe?: Food, items: RecipeItem[] = []) {
  const [name, setName] = useState(recipe?.name ?? '')
  const [lines, setLines] = useState<Line[]>(() => items.map(i => ({ key: key(), ingredientId: i.ingredient_id, grams: String(i.grams) })))
  const [serving, setServing] = useState(recipe?.default_grams != null ? String(recipe.default_grams) : '')

  const byId = useMemo(() => new Map(products.map(p => [p.id, p])), [products])
  const valid = lines.flatMap(l => {
    const f = byId.get(l.ingredientId)
    const g = parseNumber(l.grams)
    return f && Number.isFinite(g) && g > 0 ? [{ per100: f, grams: g }] : []
  })
  const totals = recipeTotals(valid)

  /** An error message for the person, or null when the recipe can be saved. */
  const problem = (): string | null => {
    if (!name.trim()) return 'Give the recipe a name.'
    if (lines.length === 0) return 'Add at least one ingredient.'
    if (valid.length !== lines.length) return 'Enter the grams for every ingredient.'
    if (serving.trim() && !(parseNumber(serving) > 0)) return 'One serving must be more than 0 g.'
    const p = totals.per100
    if (p.kcal_100g > 1000 || p.protein_100g > 100 || p.carbs_100g > 100 || p.fat_100g > 100) return 'These amounts give values above 100 g per 100 g. Check the grams.'
    return null
  }

  const input = (): RecipeInput => ({
    name,
    items: lines.map(l => ({ ingredientId: l.ingredientId, grams: parseNumber(l.grams) })),
    per100: totals.per100,
    servingGrams: serving.trim() ? parseNumber(serving) : totals.grams,
  })

  return { name, setName, lines, setLines, serving, setServing, byId, totals, valid, problem, input }
}

export type RecipeDraft = ReturnType<typeof useRecipeDraft>

/** Ingredients (picked from the saved products), serving size and the calculated totals. */
export function RecipeFields({ draft, products, onChange }: { draft: RecipeDraft; products: Food[]; onChange?: () => void }) {
  const { lines, setLines, byId, totals, valid, serving, setServing } = draft
  const [picking, setPicking] = useState(false)
  const [q, setQ] = useState('')
  const touched = () => onChange?.()

  const matches = useMemo(() => {
    const s = q.trim().toLowerCase()
    return products.filter(p => !s || `${p.name} ${p.brand ?? ''}`.toLowerCase().includes(s)).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 30)
  }, [products, q])

  const addLine = (p: Food) => {
    touched()
    setLines(ls => [...ls, { key: key(), ingredientId: p.id, grams: String(p.default_grams ?? 100) }])
    setPicking(false)
    setQ('')
  }

  return (
    <>
      <section aria-label="Ingredients">
        <h3 className="mb-3 text-[12px] leading-4 font-semibold text-ink">Ingredients</h3>
        {lines.length === 0 && <p className="mb-3 text-label text-ink-muted">No ingredients yet.</p>}
        <ul className="space-y-3">
          {lines.map(l => {
            const f = byId.get(l.ingredientId)
            return (
              <li key={l.key} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <NumberField
                    id={`i-${l.key}`}
                    label={f?.name ?? 'Removed product'}
                    suffix="g"
                    value={l.grams}
                    onChange={v => {
                      touched()
                      setLines(ls => ls.map(x => (x.key === l.key ? { ...x, grams: v } : x)))
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setLines(ls => ls.filter(x => x.key !== l.key))}
                  aria-label={`Remove ${f?.name ?? 'ingredient'}`}
                  className="mb-1 flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted"
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
                </button>
              </li>
            )
          })}
        </ul>

        {picking ? (
          <div className="mt-3 space-y-2 rounded-block border border-ink p-3">
            <div className={FIELD_BOX}>
              <input autoFocus type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search your products" aria-label="Search your products" className={FIELD_INPUT} />
            </div>
            {products.length === 0 ? (
              <p className="text-label text-ink-muted">You have no saved products yet. Create products in Library first, then add them here.</p>
            ) : (
              <ul className="max-h-56 overflow-y-auto">
                {matches.map(p => (
                  <li key={p.id}>
                    <button type="button" onClick={() => addLine(p)} className="flex w-full items-center justify-between gap-3 rounded-tile px-2 py-2 text-left hover:bg-track/50">
                      <span className="min-w-0 truncate text-body">{p.name}</span>
                      <span className="tabular shrink-0 text-label text-ink-muted">{fmt(p.kcal_100g)} kcal/100 g</span>
                    </button>
                  </li>
                ))}
                {matches.length === 0 && <li className="px-2 py-2 text-label text-ink-muted">Nothing matches.</li>}
              </ul>
            )}
            <button type="button" onClick={() => setPicking(false)} className="text-label text-ink-muted">Cancel</button>
          </div>
        ) : (
          <button type="button" onClick={() => setPicking(true)} className="mt-3 flex items-center gap-2 text-label text-ink">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
            Add ingredient
          </button>
        )}
      </section>

      <NumberField id="r-serving" label={`One serving (default ${fmt(totals.grams)} g, the whole recipe)`} suffix="g" value={serving} onChange={v => { touched(); setServing(v) }} />

      {valid.length > 0 && (
        <div className="rounded-block bg-ink p-4 text-white">
          <p className="text-[12px] leading-4 text-ink-muted-on-dark">Whole recipe · {fmt(totals.grams)} g</p>
          <p className="tabular mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-label">
            <span className="text-[24px] leading-7 font-semibold text-lavender">{fmt(totals.total.kcal)} kcal</span>
            <span>P {fmt(totals.total.protein_g)} g</span>
            <span>C {fmt(totals.total.carbs_g)} g</span>
            <span>F {fmt(totals.total.fat_g)} g</span>
          </p>
          <p className="tabular mt-2 text-label text-ink-muted-on-dark">
            Per 100 g: {fmt(totals.per100.kcal_100g)} kcal · P {fmt(totals.per100.protein_100g)} · C {fmt(totals.per100.carbs_100g)} · F {fmt(totals.per100.fat_100g)}
          </p>
        </div>
      )}
    </>
  )
}
