import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage, fetchTargetHistory, insertTarget } from '../../lib/data'
import { formatLongDate, todayISO } from '../../lib/dates'
import { fmt, parseNumber } from '../../lib/nutrition'
import { MEALS, MEAL_LABELS, type DailyTarget, type Macros, type Meal, type MealTargets } from '../../lib/types'
import { NumberField } from '../../components/ui/NumberField'

type MacroText = { kcal: string; protein: string; carbs: string; fat: string }
const EMPTY: MacroText = { kcal: '', protein: '', carbs: '', fat: '' }
const toText = (m?: Macros): MacroText =>
  m ? { kcal: String(m.kcal), protein: String(m.protein_g), carbs: String(m.carbs_g), fat: String(m.fat_g) } : EMPTY
const filled = (t: MacroText) => Object.values(t).some(v => v.trim() !== '')
/** Empty macro fields count as 0 once a meal has any value. */
function parseMeal(t: MacroText): Macros | null {
  const n = (v: string) => (v.trim() === '' ? 0 : parseNumber(v))
  const m = { kcal: n(t.kcal), protein_g: n(t.protein), carbs_g: n(t.carbs), fat_g: n(t.fat) }
  return Object.values(m).every(v => Number.isFinite(v) && v >= 0) ? m : null
}

export function TargetsPage() {
  const [perMeal, setPerMeal] = useState(false)
  const [meals, setMeals] = useState<Record<Meal, MacroText>>(() => Object.fromEntries(MEALS.map(m => [m, EMPTY])) as Record<Meal, MacroText>)
  const [history, setHistory] = useState<DailyTarget[] | null>(null)
  const [form, setForm] = useState({ kcal: '', protein: '', carbs: '', fat: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  async function load() {
    try {
      const h = await fetchTargetHistory()
      setHistory(h)
      const today = todayISO()
      const current = h.find(t => t.effective_from <= today)
      if (current) {
        setForm({
          kcal: String(current.kcal),
          protein: String(current.protein_g),
          carbs: String(current.carbs_g),
          fat: String(current.fat_g),
        })
        const hasMeals = Object.keys(current.meals ?? {}).length > 0
        setPerMeal(hasMeals)
        setMeals(Object.fromEntries(MEALS.map(m => [m, toText(current.meals?.[m])])) as Record<Meal, MacroText>)
      }
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  useEffect(() => {
    load()
  }, [])

  const kcal = parseNumber(form.kcal)
  const protein = parseNumber(form.protein)
  const carbs = parseNumber(form.carbs)
  const fat = parseNumber(form.fat)
  const valid = [kcal, protein, carbs, fat].every(n => Number.isFinite(n) && n >= 0) && kcal > 0
  const macroKcal = valid ? protein * 4 + carbs * 4 + fat * 9 : 0
  const mismatch = valid && Math.abs(macroKcal - kcal) > kcal * 0.1

  const mealEntries = perMeal ? MEALS.filter(m => filled(meals[m])).map(m => [m, parseMeal(meals[m])] as const) : []
  const mealsValid = mealEntries.every(([, v]) => v !== null)
  const mealSum = mealEntries.reduce(
    (s, [, v]) => (v ? { kcal: s.kcal + v.kcal, protein_g: s.protein_g + v.protein_g, carbs_g: s.carbs_g + v.carbs_g, fat_g: s.fat_g + v.fat_g } : s),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  )
  const r1 = (n: number) => Math.round(n * 10) / 10
  const sumDiffers =
    mealEntries.length > 0 &&
    (Math.round(mealSum.kcal) !== Math.round(kcal) || r1(mealSum.protein_g) !== r1(protein) || r1(mealSum.carbs_g) !== r1(carbs) || r1(mealSum.fat_g) !== r1(fat))
  const setMeal = (m: Meal, k: keyof MacroText, v: string) => setMeals(all => ({ ...all, [m]: { ...all[m], [k]: v } }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid || !mealsValid) return
    setSaving(true)
    setError(null)
    try {
      const mealTargets: MealTargets = Object.fromEntries(mealEntries.map(([m, v]) => [m, { ...v!, kcal: Math.round(v!.kcal) }]))
      await insertTarget(todayISO(), { kcal: Math.round(kcal), protein_g: protein, carbs_g: carbs, fat_g: fat }, mealTargets)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
      await load()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const today = todayISO()
  const current = history?.find(t => t.effective_from <= today)

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Targets</h1>
        <p className="mt-1 text-sm text-muted">
          {current
            ? `Current since ${formatLongDate(current.effective_from)}.`
            : 'Set the daily targets from your nutritionist’s plan.'}{' '}
          Saving applies from today; past days keep their old targets.
        </p>
      </header>

      <form onSubmit={submit} className="space-y-4 rounded-2xl bg-surface p-4">
        <NumberField id="t-kcal" label="Calories" suffix="kcal" value={form.kcal} onChange={v => setForm(f => ({ ...f, kcal: v }))} />
        <div className="grid grid-cols-3 gap-3">
          <NumberField id="t-protein" label="Protein" suffix="g" value={form.protein} onChange={v => setForm(f => ({ ...f, protein: v }))} />
          <NumberField id="t-carbs" label="Carbs" suffix="g" value={form.carbs} onChange={v => setForm(f => ({ ...f, carbs: v }))} />
          <NumberField id="t-fat" label="Fat" suffix="g" value={form.fat} onChange={v => setForm(f => ({ ...f, fat: v }))} />
        </div>
        {mismatch && (
          <p className="text-xs text-muted">
            Heads-up: these macros add up to about {Math.round(macroKcal)} kcal (4/4/9), not {Math.round(kcal)}.
          </p>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={perMeal} onChange={e => setPerMeal(e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
          Targets per meal
        </label>
        {perMeal && (
          <div className="space-y-2">
            <div className="tabular grid grid-cols-[1fr_repeat(4,3.4rem)] gap-1.5 text-[11px] text-muted">
              <span />
              <span className="text-center">kcal</span>
              <span className="text-center">P g</span>
              <span className="text-center">C g</span>
              <span className="text-center">F g</span>
            </div>
            {MEALS.map(m => (
              <div key={m} className="grid grid-cols-[1fr_repeat(4,3.4rem)] items-center gap-1.5">
                <span className="truncate text-sm">{MEAL_LABELS[m]}</span>
                {(['kcal', 'protein', 'carbs', 'fat'] as const).map(k => (
                  <input
                    key={k}
                    aria-label={`${MEAL_LABELS[m]} ${k}`}
                    inputMode="decimal"
                    value={meals[m][k]}
                    onChange={e => setMeal(m, k, e.target.value)}
                    className="tabular w-full min-w-0 rounded-lg border border-line bg-surface px-1.5 py-1.5 text-center text-sm outline-none focus:border-brand"
                  />
                ))}
              </div>
            ))}
            {!mealsValid && <p className="text-xs text-over">Check the meal numbers.</p>}
            {sumDiffers && mealsValid && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-bg p-2 text-xs text-muted">
                <span className="tabular">
                  Meals add up to {Math.round(mealSum.kcal)} kcal · P {fmt(mealSum.protein_g)} · C {fmt(mealSum.carbs_g)} · F {fmt(mealSum.fat_g)}
                </span>
                <button
                  type="button"
                  className="shrink-0 font-medium text-brand"
                  onClick={() =>
                    setForm({ kcal: String(Math.round(mealSum.kcal)), protein: String(r1(mealSum.protein_g)), carbs: String(r1(mealSum.carbs_g)), fat: String(r1(mealSum.fat_g)) })
                  }
                >
                  Use as daily
                </button>
              </div>
            )}
          </div>
        )}

        {error && <p className="text-sm text-over">{error}</p>}
        <button disabled={!valid || !mealsValid || saving} className="w-full rounded-xl bg-brand py-3 font-medium text-white disabled:opacity-50">
          {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save targets from today'}
        </button>
      </form>

      {history && history.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold text-muted">History</h2>
          <ul className="divide-y divide-line rounded-2xl bg-surface">
            {history.map(t => (
              <li key={t.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{formatLongDate(t.effective_from)}</span>
                <span className="tabular text-muted">
                  {fmt(t.kcal)} kcal · P {fmt(t.protein_g)} · C {fmt(t.carbs_g)} · F {fmt(t.fat_g)}
                  {Object.keys(t.meals ?? {}).length > 0 && ' · per meal'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
