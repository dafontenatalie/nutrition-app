import { useState, type FormEvent } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { FIELD_BOX, FIELD_INPUT, FIELD_LABEL, NumberField } from '../../components/ui/NumberField'
import { createFood, deleteFood, errorMessage, updateFood } from '../../lib/data'
import { parseNumber } from '../../lib/nutrition'
import type { Food } from '../../lib/types'

const text = (n: number | null | undefined) => (n == null ? '' : String(n))

export function duplicateOr(e: unknown, what: string): string {
  return (e as { code?: string })?.code === '23505' ? `You already have a ${what} with this name.` : errorMessage(e)
}

/** Create or edit a saved product (values per 100 g). */
export function ProductSheet({ food, onClose, onSaved }: { food?: Food; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: food?.name ?? '',
    brand: food?.brand ?? '',
    kcal: text(food?.kcal_100g),
    protein: text(food?.protein_100g),
    carbs: text(food?.carbs_100g),
    fat: text(food?.fat_100g),
    serving: text(food?.default_grams),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (k: keyof typeof form) => (v: string) => {
    setError(null)
    setForm(f => ({ ...f, [k]: v }))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const per100 = {
      kcal_100g: parseNumber(form.kcal),
      protein_100g: parseNumber(form.protein),
      carbs_100g: parseNumber(form.carbs),
      fat_100g: parseNumber(form.fat),
    }
    const serving = form.serving.trim() ? parseNumber(form.serving) : null
    if (!form.name.trim()) return setError('Give the product a name.')
    if (!Object.values(per100).every(n => Number.isFinite(n))) return setError('Fill in calories, protein, carbs and fat per 100 g.')
    if (per100.kcal_100g > 1000 || per100.protein_100g > 100 || per100.carbs_100g > 100 || per100.fat_100g > 100 || Object.values(per100).some(n => n < 0))
      return setError('Check the per 100 g values: they look wrong.')
    if (serving != null && !(serving > 0)) return setError('One portion must be more than 0 g.')
    setBusy(true)
    try {
      const input = { name: form.name, brand: form.brand, per100, defaultGrams: serving }
      if (food) await updateFood(food.id, input)
      else await createFood(input)
      onSaved()
    } catch (e) {
      setError(duplicateOr(e, 'product'))
      setBusy(false)
    }
  }

  async function remove() {
    if (!food) return
    setBusy(true)
    try {
      await deleteFood(food.id)
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <Sheet
      title={food ? food.name : form.name.trim() || 'New product'}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {error && <p className="text-label text-status-off">{error}</p>}
          <button form="product-form" disabled={busy} className="h-12 w-full rounded-full bg-accent text-label font-medium text-white transition-opacity disabled:opacity-40">
            {busy ? 'Saving…' : food ? 'Save changes' : 'Save product'}
          </button>
          {food &&
            (confirmDelete ? (
              <div className="flex gap-2">
                <button onClick={() => setConfirmDelete(false)} className="h-11 flex-1 rounded-full border border-ink text-label text-ink">Keep</button>
                <button onClick={remove} disabled={busy} className="h-11 flex-1 rounded-full bg-status-off text-label text-white">Delete product</button>
              </div>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="w-full py-2 text-label text-status-off">Delete product</button>
            ))}
        </div>
      }
    >
      <form id="product-form" onSubmit={submit} className="space-y-5">
        <label className="block">
          <span className={FIELD_LABEL}>Name</span>
          <div className={FIELD_BOX}>
            <input value={form.name} onChange={e => set('name')(e.target.value)} autoFocus={!food} className={FIELD_INPUT} />
          </div>
        </label>
        <label className="block">
          <span className={FIELD_LABEL}>Brand (optional)</span>
          <div className={FIELD_BOX}>
            <input value={form.brand} onChange={e => set('brand')(e.target.value)} className={FIELD_INPUT} />
          </div>
        </label>
        <fieldset>
          <legend className="mb-3 text-[12px] leading-4 font-semibold text-ink">Per 100 g</legend>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="p-kcal" label="Calories" suffix="kcal" value={form.kcal} onChange={set('kcal')} />
            <NumberField id="p-protein" label="Protein" suffix="g" value={form.protein} onChange={set('protein')} />
            <NumberField id="p-carbs" label="Carbs" suffix="g" value={form.carbs} onChange={set('carbs')} />
            <NumberField id="p-fat" label="Fat" suffix="g" value={form.fat} onChange={set('fat')} />
          </div>
        </fieldset>
        <NumberField id="p-serving" label="One portion (optional)" suffix="g" value={form.serving} onChange={set('serving')} />
        {food && <p className="text-label text-ink-muted">Entries you already logged keep their own values.</p>}
      </form>
    </Sheet>
  )
}
