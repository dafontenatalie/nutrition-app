import { useEffect, useState, type FormEvent } from 'react'
import { errorMessage, fetchBurnGoal, saveBurnGoal } from '../../lib/data'
import { parseNumber } from '../../lib/nutrition'
import { NumberField } from '../../components/ui/NumberField'

/** Burn goal for the Burned tile on Today. Reference only: it never changes the food targets. */
export function BurnGoalForm() {
  const [value, setValue] = useState('')
  const [state, setState] = useState<{ saving: boolean; saved: boolean; error: string | null }>({ saving: false, saved: false, error: null })

  useEffect(() => {
    fetchBurnGoal().then(g => setValue(g != null ? String(g) : ''))
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const kcal = value.trim() === '' ? null : Math.round(parseNumber(value))
    if (kcal != null && !(kcal >= 500 && kcal <= 10000)) return setState({ saving: false, saved: false, error: 'Enter a number between 500 and 10,000.' })
    setState({ saving: true, saved: false, error: null })
    try {
      await saveBurnGoal(kcal)
      setState({ saving: false, saved: true, error: null })
    } catch (err) {
      setState({ saving: false, saved: false, error: errorMessage(err) })
    }
  }

  return (
    <form onSubmit={submit} className="mb-8 space-y-3">
      <h2 className="text-title">Burn goal</h2>
      <p className="text-label text-ink-muted">Daily calories burned (Garmin total) to show on Today. For reference only: your food targets stay as they are.</p>
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <NumberField id="burn-goal" label="Burned per day" suffix="kcal" value={value} onChange={v => { setValue(v); setState(s => ({ ...s, saved: false })) }} />
        </div>
        <button disabled={state.saving} className="rounded-button bg-ink px-5 py-2.5 text-label text-white disabled:opacity-50">
          {state.saving ? 'Saving…' : 'Save'}
        </button>
      </div>
      {state.saved && <p className="text-label text-status-on">Saved</p>}
      {state.error && <p className="text-label text-status-off">{state.error}</p>}
    </form>
  )
}
