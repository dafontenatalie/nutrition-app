import { useCallback, useEffect, useMemo, useState } from 'react'
import { errorMessage, fetchFoods, fetchRecipeItems } from '../../lib/data'
import { fmt } from '../../lib/nutrition'
import type { Food, RecipeItem } from '../../lib/types'
import { FIELD_BOX, FIELD_INPUT } from '../../components/ui/NumberField'
import { Segmented } from '../../components/ui/Segmented'
import { ProductSheet } from './ProductSheet'
import { RecipeSheet } from './RecipeSheet'

type View = 'product' | 'recipe'
type SheetState = { kind: View; food?: Food } | null

const SEGMENTS: { key: View; label: string }[] = [
  { key: 'product', label: 'Products' },
  { key: 'recipe', label: 'Recipes' },
]

/** Library tab: every saved product and recipe, with search. Create and edit from here. */
export function LibraryPage() {
  const [foods, setFoods] = useState<Food[] | null>(null)
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<View>('product')
  const [query, setQuery] = useState('')
  const [sheet, setSheet] = useState<SheetState>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [f, items] = await Promise.all([fetchFoods(), fetchRecipeItems().catch(() => [] as RecipeItem[])])
      setFoods(f)
      setRecipeItems(items)
    } catch (e) {
      setError(errorMessage(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (foods ?? [])
      .filter(f => f.kind === view && (!q || `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [foods, view, query])

  const products = useMemo(() => (foods ?? []).filter(f => f.kind === 'product'), [foods])
  const count = (k: View) => (foods ?? []).filter(f => f.kind === k).length

  return (
    <div className="space-y-4 px-4 pt-6 md:mx-auto md:max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-headline">Library</h1>
        <button
          onClick={() => setSheet({ kind: view })}
          className="flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-label font-medium text-white"
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
          {view === 'product' ? 'New product' : 'New recipe'}
        </button>
      </div>

      <Segmented
        label="Library"
        value={view}
        onChange={setView}
        options={SEGMENTS.map(s => ({ ...s, count: foods ? count(s.key) : undefined }))}
      />

      <div className={FIELD_BOX}>
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={view === 'product' ? 'Search products' : 'Search recipes'}
          aria-label="Search the library"
          className={FIELD_INPUT}
        />
      </div>

      {error && <p className="rounded-block border border-ink p-4 text-label">{error}</p>}

      {foods && shown.length === 0 && (
        <p className="rounded-block border border-dashed border-ink/30 p-6 text-center text-body text-ink-muted">
          {query
            ? 'Nothing matches your search.'
            : view === 'product'
              ? 'No products yet. Foods you log are saved here, or create one with “New product”.'
              : 'No recipes yet. Create one with “New recipe”: pick ingredients and amounts.'}
        </p>
      )}

      <ul className="space-y-2 pb-4">
        {shown.map(f => {
          const n = recipeItems.filter(i => i.recipe_id === f.id).length
          return (
            <li key={f.id}>
              <button
                onClick={() => setSheet({ kind: f.kind, food: f })}
                className="rise flex w-full items-center justify-between gap-3 rounded-block border border-ink px-4 py-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-body">{f.name}</span>
                  <span className="tabular block truncate text-label text-ink-muted">
                    {f.kind === 'recipe' ? `${n} ingredient${n === 1 ? '' : 's'}${f.default_grams ? ` · serving ${fmt(f.default_grams)} g` : ''} · ` : f.brand ? `${f.brand} · ` : ''}
                    P {fmt(f.protein_100g)} · C {fmt(f.carbs_100g)} · F {fmt(f.fat_100g)}
                  </span>
                </span>
                <span className="tabular shrink-0 text-right">
                  <span className="block text-body">{fmt(f.kcal_100g)}</span>
                  <span className="block text-label text-ink-muted">kcal/100 g</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {sheet?.kind === 'product' && (
        <ProductSheet
          food={sheet.food}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null)
            load()
          }}
        />
      )}
      {sheet?.kind === 'recipe' && (
        <RecipeSheet
          recipe={sheet.food}
          items={sheet.food ? recipeItems.filter(i => i.recipe_id === sheet.food!.id) : []}
          products={products}
          onClose={() => setSheet(null)}
          onSaved={() => {
            setSheet(null)
            load()
          }}
        />
      )}
    </div>
  )
}
