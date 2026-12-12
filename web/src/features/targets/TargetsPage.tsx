import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage, fetchTargetHistory, insertTarget } from '../../lib/data'
import { formatLongDate, todayISO } from '../../lib/dates'
import { fmt, parseNumber } from '../../lib/nutrition'
import type { DailyTarget } from '../../lib/types'
import { NumberField } from '../../components/ui/NumberField'

export function TargetsPage() {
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

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      await insertTarget(todayISO(), { kcal: Math.round(kcal), protein_g: protein, carbs_g: carbs, fat_g: fat })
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
        {error && <p className="text-sm text-over">{error}</p>}
        <button disabled={!valid || saving} className="w-full rounded-xl bg-brand py-3 font-medium text-white disabled:opacity-50">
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
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
