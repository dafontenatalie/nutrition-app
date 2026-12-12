import { useMemo, useState, type FormEvent } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { NumberField } from '../../components/ui/NumberField'
import { createLog, deleteLog, errorMessage, sameName, updateLog } from '../../lib/data'
import { fmt, kcalFromMacros, parseNumber, scalePer100g } from '../../lib/nutrition'
import { MEALS, MEAL_LABELS, type Food, type FoodLog, type Meal, type Per100g } from '../../lib/types'

type Props =
  | { mode: 'add'; date: string; meal: Meal; foods: Food[]; onClose: () => void; onSaved: () => void }
  | { mode: 'edit'; log: FoodLog; foods: Food[]; onClose: () => void; onSaved: () => void }

/** Accent- and case-insensitive, so "salmon" finds "Salmón". */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))

export function LogSheet(props: Props) {
  const editing = props.mode === 'edit' ? props.log : null
  const [step, setStep] = useState<'search' | 'form'>(editing ? 'form' : 'search')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const [meal, setMeal] = useState<Meal>(editing ? editing.meal : props.mode === 'add' ? props.meal : 'breakfast')
  const [form, setForm] = useState({
    name: editing?.label ?? '',
    kcal: str(editing?.kcal_100g),
    protein: str(editing?.protein_100g),
    carbs: str(editing?.carbs_100g),
    fat: str(editing?.fat_100g),
    grams: str(editing?.grams),
  })
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const results = useMemo(() => {
    const q = norm(query)
    const list = q ? props.foods.filter(f => norm(`${f.name} ${f.brand ?? ''}`).includes(q)) : props.foods
    return list.slice(0, 30)
  }, [query, props.foods])

  function pick(f: Food) {
    setPicked(f)
    setForm({
      name: f.name,
      kcal: str(f.kcal_100g),
      protein: str(f.protein_100g),
      carbs: str(f.carbs_100g),
      fat: str(f.fat_100g),
      grams: str(f.default_grams ?? 100),
    })
    setStep('form')
  }

  function startNew() {
    setPicked(null)
    setForm({ name: query.trim(), kcal: '', protein: '', carbs: '', fat: '', grams: '' })
    setStep('form')
  }

  const per100: Per100g = {
    kcal_100g: parseNumber(form.kcal),
    protein_100g: parseNumber(form.protein),
    carbs_100g: parseNumber(form.carbs),
    fat_100g: parseNumber(form.fat),
  }
  const grams = parseNumber(form.grams)
  const per100Valid =
    Object.values(per100).every(n => Number.isFinite(n) && n >= 0) &&
    per100.kcal_100g <= 1000 &&
    per100.protein_100g <= 100 &&
    per100.carbs_100g <= 100 &&
    per100.fat_100g <= 100
  const valid = form.name.trim().length > 0 && per100Valid && Number.isFinite(grams) && grams > 0
  const preview = valid ? scalePer100g(per100, grams) : null
  const labelMismatch = per100Valid && per100.kcal_100g > 0 && Math.abs(kcalFromMacros(per100) - per100.kcal_100g) > Math.max(25, per100.kcal_100g * 0.2)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        await updateLog(editing.id, { meal, name: form.name, grams, per100 })
      } else if (props.mode === 'add') {
        // A picked food whose name was edited becomes a new food.
        const food = picked && sameName(picked.name, form.name) ? picked : null
        await createLog({ date: props.date, meal, name: form.name, grams, per100, food }, props.foods)
      }
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing) return
    setBusy(true)
    try {
      await deleteLog(editing.id)
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  if (step === 'search') {
    return (
      <Sheet title={`Add to ${MEAL_LABELS[meal].toLowerCase()}`} onClose={props.onClose}>
        <input
          autoFocus
          type="search"
          placeholder="Search your foods"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="w-full rounded-xl border border-line bg-bg px-3 py-2.5 outline-none focus:border-brand"
        />
        <button onClick={startNew} className="mt-3 w-full rounded-xl border border-dashed border-line px-3 py-3 text-left text-sm text-brand">
          + New food{query.trim() ? `: “${query.trim()}”` : ''}
        </button>
        {results.length > 0 && (
          <>
            <h3 className="mt-4 mb-1 text-xs font-semibold text-muted">{query ? 'Matches' : 'Recently used'}</h3>
            <ul className="divide-y divide-line">
              {results.map(f => (
                <li key={f.id}>
                  <button onClick={() => pick(f)} className="flex w-full items-center justify-between py-3 text-left">
                    <span>
                      <span className="block">{f.name}</span>
                      {f.brand && <span className="block text-xs text-muted">{f.brand}</span>}
                    </span>
                    <span className="tabular shrink-0 pl-3 text-xs text-muted">{fmt(f.kcal_100g)} kcal/100 g</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {props.foods.length === 0 && <p className="mt-6 text-center text-sm text-muted">No saved foods yet. Add your first one.</p>}
      </Sheet>
    )
  }

  const set = (k: keyof typeof form) => (v: string) => setForm(f => ({ ...f, [k]: v }))

  return (
    <Sheet
      title={editing ? 'Edit entry' : picked ? picked.name : 'New food'}
      onClose={props.onClose}
      footer={
        <div className="space-y-2">
          {error && <p className="text-sm text-over">{error}</p>}
          <button form="log-form" disabled={!valid || busy} className="w-full rounded-xl bg-brand py-3 font-medium text-white disabled:opacity-50">
            {busy ? 'Saving…' : editing ? 'Save changes' : preview ? `Log ${fmt(preview.kcal)} kcal` : 'Log'}
          </button>
          {editing &&
            (confirmDelete ? (
              <div className="flex gap-2">
                <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-xl border border-line py-2.5 text-sm">
                  Keep
                </button>
                <button onClick={remove} disabled={busy} className="flex-1 rounded-xl bg-over py-2.5 text-sm font-medium text-white">
                  Delete entry
                </button>
              </div>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="w-full py-2 text-sm text-over">
                Delete entry
              </button>
            ))}
        </div>
      }
    >
      <form id="log-form" onSubmit={submit} className="space-y-4">
        {!editing && (
          <button type="button" onClick={() => setStep('search')} className="text-sm text-brand">
            ← Back to search
          </button>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">Name</span>
          <input
            value={form.name}
            onChange={e => set('name')(e.target.value)}
            autoFocus={!picked && !editing}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 outline-none focus:border-brand"
          />
        </label>

        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-muted">Per 100 g</legend>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="f-kcal" label="Calories" suffix="kcal" value={form.kcal} onChange={set('kcal')} />
            <NumberField id="f-protein" label="Protein" suffix="g" value={form.protein} onChange={set('protein')} />
            <NumberField id="f-carbs" label="Carbs" suffix="g" value={form.carbs} onChange={set('carbs')} />
            <NumberField id="f-fat" label="Fat" suffix="g" value={form.fat} onChange={set('fat')} />
          </div>
          {labelMismatch && (
            <p className="mt-2 text-xs text-muted">
              Check the values: the macros suggest about {Math.round(kcalFromMacros(per100))} kcal per 100 g.
            </p>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <NumberField id="f-grams" label="Amount eaten" suffix="g" value={form.grams} onChange={set('grams')} autoFocus={!!picked} />
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">Meal</span>
            <select
              value={meal}
              onChange={e => setMeal(e.target.value as Meal)}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 outline-none focus:border-brand"
            >
              {MEALS.map(m => (
                <option key={m} value={m}>
                  {MEAL_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="rounded-xl bg-bg p-3">
          <p className="text-xs font-semibold text-muted">This portion</p>
          {preview ? (
            <p className="tabular mt-1 text-sm">
              <strong>{fmt(preview.kcal)} kcal</strong> · P {fmt(preview.protein_g)} g · C {fmt(preview.carbs_g)} g · F {fmt(preview.fat_g)} g
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted">Fill in the values and amount.</p>
          )}
        </div>
        {editing && <p className="text-xs text-muted">Editing changes this entry only, not the saved food.</p>}
        {!editing && picked && <p className="text-xs text-muted">Changing the per-100 g values also updates the saved food.</p>}
      </form>
    </Sheet>
  )
}
