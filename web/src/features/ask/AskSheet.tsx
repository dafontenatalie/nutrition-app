import { useState } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { askAi, chatTotals, gramsForGoal, mealForTime, remaining, resolveItem, type ChatItem } from '../../lib/ask'
import { createLog, errorMessage, type FoodOrigin } from '../../lib/data'
import { fmt, parseNumber, scalePer100g } from '../../lib/nutrition'
import { MEALS, MEAL_LABELS, type AskResult, type DailyActivity, type DailyTarget, type Food, type Macros, type Meal } from '../../lib/types'

interface Props {
  date: string
  isToday: boolean
  foods: Food[]
  target: DailyTarget | null
  eaten: Macros
  burned: DailyActivity | null
  onClose: () => void
  onLogged: () => void
}

type Answer =
  | { kind: 'log'; items: ChatItem[] }
  | { kind: 'goal'; item: ChatItem; nutrient: string; amount: number }
  | { kind: 'remaining' }
  | { kind: 'text'; text: string }

const SOURCE_LABEL: Record<ChatItem['source'], string> = {
  saved: 'Your food',
  open_food_facts: 'Open Food Facts',
  estimate: 'AI estimate · check',
  none: 'No values found',
}
const NUTRIENT_LABEL: Record<string, string> = { kcal: 'kcal', protein: 'g protein', carbs: 'g carbs', fat: 'g fat' }
const EXAMPLES = ['150 g salmón y medio vaso de arroz para cenar', '¿Cuánto tofu seco para 30 g de proteína?', 'What’s left today?']

export function AskSheet({ date, isToday, foods, target, eaten, burned, onClose, onLogged }: Props) {
  const [message, setMessage] = useState('')
  const [asked, setAsked] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [meal, setMeal] = useState<Meal>(isToday ? mealForTime() : 'lunch')
  const [gramsText, setGramsText] = useState<Record<string, string>>({})

  async function send(text = message) {
    if (!text.trim() || busy) return
    setBusy(true)
    setError(null)
    setAnswer(null)
    setAsked(text.trim())
    try {
      const r: AskResult = await askAi(text.trim(), date)
      if (r.meal) setMeal(r.meal)
      if (r.intent === 'log' && r.items.length > 0) {
        const items = await Promise.all(r.items.map(i => resolveItem(i, foods)))
        setGramsText(Object.fromEntries(items.map(i => [i.key, i.grams ? String(i.grams) : ''])))
        setAnswer({ kind: 'log', items })
      } else if (r.intent === 'amount_for_goal' && r.goal) {
        const item = await resolveItem(
          { name: r.goal.food_name, brand: null, saved_food: r.goal.saved_food, grams: null, grams_estimated: false, amount_text: null, estimate_per_100g: r.goal.estimate_per_100g },
          foods,
        )
        const grams = item.per100 ? gramsForGoal(item.per100, r.goal.nutrient, r.goal.amount) : null
        const withGrams = { ...item, grams }
        setGramsText({ [item.key]: grams ? String(grams) : '' })
        setAnswer({ kind: 'goal', item: withGrams, nutrient: r.goal.nutrient, amount: r.goal.amount })
      } else if (r.intent === 'remaining') {
        setAnswer({ kind: 'remaining' })
      } else {
        setAnswer({ kind: 'text', text: r.reply || 'I can log food (“150 g salmón para cenar”), work out amounts, or tell you what’s left today.' })
      }
      setMessage('')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const itemsNow = (items: ChatItem[]): ChatItem[] =>
    items.map(i => {
      const g = parseNumber(gramsText[i.key] ?? '')
      return { ...i, grams: g > 0 ? g : null }
    })

  async function logItems(items: ChatItem[]) {
    const ready = itemsNow(items).filter(i => i.per100 && i.grams)
    if (ready.length === 0) return
    setBusy(true)
    setError(null)
    try {
      for (const i of ready) {
        const origin: FoodOrigin =
          i.source === 'open_food_facts'
            ? { kind: 'open_food_facts', via: 'chat', brand: i.brand }
            : i.source === 'estimate'
              ? { kind: 'ai_estimate', via: 'chat', brand: i.brand }
              : { kind: 'manual', via: 'chat' }
        await createLog({ date, meal, name: i.name, grams: i.grams!, per100: i.per100!, food: i.food, origin }, foods)
      }
      onLogged()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const itemList = (items: ChatItem[]) => {
    const current = itemsNow(items)
    const totals = chatTotals(current)
    const loggable = current.filter(i => i.per100 && i.grams).length
    return (
      <div className="space-y-3">
        <ul className="divide-y divide-line rounded-xl border border-line">
          {current.map(i => {
            const m = i.per100 && i.grams ? scalePer100g(i.per100, i.grams) : null
            return (
              <li key={i.key} className="space-y-1 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {i.name}
                      {i.brand && <span className="font-normal text-muted"> · {i.brand}</span>}
                    </p>
                    <p className={`text-xs ${i.source === 'estimate' || i.source === 'none' ? 'text-carbs' : 'text-muted'}`}>
                      {SOURCE_LABEL[i.source]}
                      {i.gramsEstimated && i.amountText ? ` · “${i.amountText}” ≈ weight estimated` : ''}
                    </p>
                  </div>
                  <label className="flex w-24 shrink-0 items-center rounded-lg border border-line focus-within:border-brand">
                    <span className="sr-only">Grams of {i.name}</span>
                    <input
                      inputMode="decimal"
                      value={gramsText[i.key] ?? ''}
                      onChange={e => setGramsText(t => ({ ...t, [i.key]: e.target.value }))}
                      className="tabular w-full min-w-0 bg-transparent px-2 py-1.5 text-right outline-none"
                      disabled={!i.per100}
                    />
                    <span className="pr-2 text-xs text-muted">g</span>
                  </label>
                </div>
                {m ? (
                  <p className="tabular text-xs text-muted">
                    {fmt(m.kcal)} kcal · P {fmt(m.protein_g)} · C {fmt(m.carbs_g)} · F {fmt(m.fat_g)}
                  </p>
                ) : (
                  i.source === 'none' && <p className="text-xs text-muted">Add it from a meal’s + with its label or values.</p>
                )}
              </li>
            )
          })}
        </ul>
        <div className="flex items-center gap-2">
          <label className="flex-1">
            <span className="sr-only">Meal</span>
            <select value={meal} onChange={e => setMeal(e.target.value as Meal)} className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 outline-none focus:border-brand">
              {MEALS.map(m => (
                <option key={m} value={m}>
                  {MEAL_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
          <p className="tabular shrink-0 text-sm font-medium">{fmt(totals.kcal)} kcal</p>
        </div>
        <button onClick={() => logItems(items)} disabled={busy || loggable === 0} className="w-full rounded-xl bg-brand py-3 font-medium text-white disabled:opacity-50">
          {busy ? 'Logging…' : loggable === 1 ? 'Log it' : `Log ${loggable} items`}
        </button>
        <p className="text-center text-xs text-muted">Check the amounts. Nothing is saved until you tap.</p>
      </div>
    )
  }

  const left = target ? remaining(target, eaten) : null

  return (
    <Sheet title="Ask" onClose={onClose}>
      <div className="space-y-4">
        <form
          onSubmit={e => {
            e.preventDefault()
            send()
          }}
          className="flex gap-2"
        >
          <label className="flex-1">
            <span className="sr-only">Message</span>
            <input
              autoFocus
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="150 g salmón para cenar…"
              maxLength={500}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 outline-none focus:border-brand"
            />
          </label>
          <button disabled={busy || !message.trim()} className="rounded-xl bg-brand px-4 font-medium text-white disabled:opacity-50">
            {busy && !answer ? '…' : 'Ask'}
          </button>
        </form>

        {!asked && (
          <div className="space-y-2">
            {EXAMPLES.map(x => (
              <button key={x} onClick={() => send(x)} className="block w-full rounded-xl bg-bg px-3 py-2 text-left text-sm text-muted">
                {x}
              </button>
            ))}
          </div>
        )}

        {asked && <p className="rounded-xl bg-brand/10 px-3 py-2 text-sm">{asked}</p>}
        {busy && !answer && <p className="text-sm text-muted">Thinking…</p>}
        {error && <p className="rounded-xl bg-over/10 p-3 text-sm text-over">{error}</p>}

        {answer?.kind === 'log' && itemList(answer.items)}

        {answer?.kind === 'goal' &&
          (answer.item.per100 && answer.item.grams ? (
            <div className="space-y-3">
              <p className="text-sm">
                About <strong className="tabular">{fmt(answer.item.grams)} g</strong> of {answer.item.name} gives {fmt(answer.amount)}{' '}
                {NUTRIENT_LABEL[answer.nutrient]}.
                {answer.item.source === 'estimate' && <span className="text-carbs"> (using an AI estimate of its values)</span>}
              </p>
              {itemList([answer.item])}
            </div>
          ) : (
            <p className="text-sm">
              I couldn’t find values for {answer.item.name}
              {answer.item.per100 ? ` — it has no ${answer.nutrient}` : ''}. Save it as a food first, then ask again.
            </p>
          ))}

        {answer?.kind === 'remaining' &&
          (left ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Left {isToday ? 'today' : 'for this day'}</p>
              <div className="tabular grid grid-cols-4 gap-2 text-center text-sm">
                {(
                  [
                    ['kcal', left.kcal, ''],
                    ['Protein', left.protein_g, 'g'],
                    ['Carbs', left.carbs_g, 'g'],
                    ['Fat', left.fat_g, 'g'],
                  ] as const
                ).map(([label, v, unit]) => (
                  <div key={label} className="rounded-xl bg-bg p-2">
                    <p className={`font-semibold ${v < 0 ? 'text-over' : ''}`}>
                      {v < 0 ? '−' : ''}
                      {fmt(Math.abs(v))}
                      {unit}
                    </p>
                    <p className="text-xs text-muted">{v < 0 ? `${label} over` : label}</p>
                  </div>
                ))}
              </div>
              {burned?.total_kcal != null && (
                <p className="text-xs text-muted">
                  Garmin: {fmt(burned.total_kcal)} kcal burned{isToday ? ' so far' : ''} ({fmt(burned.active_kcal ?? 0)} active). Your targets
                  stay as your nutritionist set them.
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm">Set your daily targets first, then I can tell you what’s left.</p>
          ))}

        {answer?.kind === 'text' && <p className="text-sm">{answer.text}</p>}
      </div>
    </Sheet>
  )
}
