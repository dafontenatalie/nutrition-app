import { useState, type FormEvent } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { FIELD_BOX, FIELD_INPUT, FIELD_LABEL } from '../../components/ui/NumberField'
import { deleteFood, errorMessage, saveRecipe } from '../../lib/data'
import type { Food, RecipeItem } from '../../lib/types'
import { duplicateOr } from './ProductSheet'
import { RecipeFields, useRecipeDraft } from './RecipeFields'

/** Create or edit a recipe in Library: ingredients with grams; the values per 100 g are calculated from them. */
export function RecipeSheet({ recipe, items, products, onClose, onSaved }: { recipe?: Food; items: RecipeItem[]; products: Food[]; onClose: () => void; onSaved: () => void }) {
  const draft = useRecipeDraft(products, recipe, items)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const p = draft.problem()
    if (p) return setError(p)
    setBusy(true)
    try {
      await saveRecipe(recipe?.id ?? null, draft.input())
      onSaved()
    } catch (e) {
      setError(duplicateOr(e, 'recipe'))
      setBusy(false)
    }
  }

  async function remove() {
    if (!recipe) return
    setBusy(true)
    try {
      await deleteFood(recipe.id)
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <Sheet
      title={recipe ? recipe.name : draft.name.trim() || 'New recipe'}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error && <p className="text-label text-status-off">{error}</p>}
          <button form="recipe-form" disabled={busy} className="h-12 w-full rounded-full bg-accent text-label font-medium text-white transition-opacity disabled:opacity-40">
            {busy ? 'Saving…' : recipe ? 'Save changes' : 'Save recipe'}
          </button>
          {recipe &&
            (confirmDelete ? (
              <div className="flex gap-2">
                <button onClick={() => setConfirmDelete(false)} className="h-11 flex-1 rounded-full border border-ink text-label text-ink">Keep</button>
                <button onClick={remove} disabled={busy} className="h-11 flex-1 rounded-full bg-status-off text-label text-white">Delete recipe</button>
              </div>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="w-full py-2 text-label text-status-off">Delete recipe</button>
            ))}
        </div>
      }
    >
      <form id="recipe-form" onSubmit={submit} className="space-y-5">
        <label className="block">
          <span className={FIELD_LABEL}>Name</span>
          <div className={FIELD_BOX}>
            <input value={draft.name} onChange={e => { setError(null); draft.setName(e.target.value) }} autoFocus={!recipe} className={FIELD_INPUT} />
          </div>
        </label>
        <RecipeFields draft={draft} products={products} onChange={() => setError(null)} />
      </form>
    </Sheet>
  )
}
