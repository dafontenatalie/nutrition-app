import { useState, useEffect, useCallback } from 'react'

const SLOTS = ['breakfast', 'lunch', 'dessert', 'snack', 'dinner']

const SLOT_META = {
  breakfast: { label: 'Breakfast', color: 'bg-amber-50 border-amber-100',    dot: 'bg-amber-400' },
  lunch:     { label: 'Lunch',     color: 'bg-sky-50 border-sky-100',        dot: 'bg-sky-400' },
  dinner:    { label: 'Dinner',    color: 'bg-violet-50 border-violet-100',  dot: 'bg-violet-400' },
  snack:     { label: 'Snack',     color: 'bg-emerald-50 border-emerald-100',dot: 'bg-emerald-400' },
  dessert:   { label: 'Dessert',   color: 'bg-pink-50 border-pink-100',      dot: 'bg-pink-400' },
}

const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

function getWeekStart(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  return d.toISOString().split('T')[0]
}

function todayDayIndex() {
  const day = new Date().getDay()
  return day === 0 ? 6 : day - 1
}

function MacroBar({ label, value, max, color }) {
  const pct = Math.min(100, Math.round((value / max) * 100))
  const met = value >= max
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-gray-500">{label}</span>
        <span className={met ? 'text-green-600 font-semibold' : 'text-gray-500'}>
          {Math.round(value)}{met ? ' ✓' : ` / ${max}`}
        </span>
      </div>
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${color} ${met ? 'opacity-100' : 'opacity-70'}`}
          style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function SwapPage({ slot, currentName, options, loading, onSelect, onClose }) {
  const meta = SLOT_META[slot]
  return (
    <div className="fixed inset-0 z-[60] bg-gray-50 flex flex-col">
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4 flex items-center gap-3 shrink-0">
        <button
          onClick={onClose}
          className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 active:bg-gray-200 shrink-0"
        >
          <svg className="w-5 h-5 text-gray-700" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div>
          <h2 className="font-bold text-gray-900 text-lg">Swap {meta?.label}</h2>
          {currentName && <p className="text-sm text-gray-400 mt-0.5">{currentName}</p>}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
          </div>
        ) : options.length === 0 ? (
          <p className="text-center text-gray-400 py-16 text-sm">No alternatives available.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {options.map(opt => (
              <button
                key={opt.id}
                onClick={() => onSelect(opt)}
                className="w-full text-left bg-white rounded-2xl border border-gray-100 px-4 py-4 active:bg-green-50 active:border-green-200 transition-colors shadow-sm"
              >
                <p className="font-semibold text-gray-800 leading-snug">{opt.name}</p>
                {opt.protein_type && <p className="text-xs text-gray-400 mt-0.5">{opt.protein_type}</p>}
                <div className="flex gap-3 mt-2 text-xs text-gray-500">
                  {opt.calories != null && <span>{opt.calories} kcal</span>}
                  {opt.protein != null && <span>{opt.protein}g prot</span>}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function Today() {
  const [meals, setMeals] = useState({})
  const [loading, setLoading] = useState(true)
  const [swapTarget, setSwapTarget] = useState(null)
  const [swapOptions, setSwapOptions] = useState([])
  const [loadingSwap, setLoadingSwap] = useState(false)

  const weekStart = getWeekStart()
  const dayIndex = todayDayIndex()
  const dayName = DAY_NAMES[new Date().getDay()]
  const dateStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

  const loadToday = useCallback(() => {
    setLoading(true)
    fetch(`/api/plan/${weekStart}`)
      .then(r => r.json())
      .then(data => {
        const today = {}
        ;(Array.isArray(data) ? data : [])
          .filter(e => e.day_index === dayIndex && e.name)
          .forEach(e => { today[e.meal_slot] = e })
        setMeals(today)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [weekStart, dayIndex])

  useEffect(() => { loadToday() }, [loadToday])

  async function openSwap(slot, entry) {
    setSwapTarget({ slot, currentId: entry.recipe_id, currentName: entry.name })
    setSwapOptions([])
    setLoadingSwap(true)
    try {
      const res = await fetch('/api/plan/swap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart, dayIndex, slot, currentRecipeId: entry.recipe_id }),
      })
      const data = await res.json()
      setSwapOptions(Array.isArray(data.alternatives) ? data.alternatives : [])
    } catch {
      setSwapOptions([])
    } finally {
      setLoadingSwap(false)
    }
  }

  async function applySwap(opt) {
    await fetch(`/api/plan/${weekStart}/${dayIndex}/${swapTarget.slot}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipeId: opt.id }),
    })
    setSwapTarget(null)
    loadToday()
  }

  const entries = Object.values(meals)
  const totalCal  = entries.reduce((s, e) => s + (e.calories || 0), 0)
  const totalProt = entries.reduce((s, e) => s + (e.protein || 0), 0)
  const totalCarb = entries.reduce((s, e) => s + (e.carbs || 0), 0)
  const totalFat  = entries.reduce((s, e) => s + (e.fat || 0), 0)
  const hasAny = entries.length > 0

  return (
    <div className="max-w-md mx-auto px-4 pt-6">
      {swapTarget && (
        <SwapPage
          slot={swapTarget.slot}
          currentName={swapTarget.currentName}
          options={swapOptions}
          loading={loadingSwap}
          onSelect={applySwap}
          onClose={() => setSwapTarget(null)}
        />
      )}

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{dayName}</h1>
        <p className="text-sm text-gray-400 mt-0.5">{dateStr}</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
        </div>
      ) : !hasAny ? (
        <div className="text-center py-16">
          <div className="text-5xl mb-4">📅</div>
          <p className="text-gray-500 font-medium">No meals planned today</p>
          <p className="text-gray-400 text-sm mt-1">Go to Planner and tap Generate</p>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-5 space-y-3">
            <MacroBar label="Calories" value={totalCal}  max={1480} color="bg-green-500" />
            <MacroBar label="Protein"  value={totalProt} max={108}  color="bg-blue-500" />
            <MacroBar label="Carbs"    value={totalCarb} max={180}  color="bg-amber-400" />
            <MacroBar label="Fat"      value={totalFat}  max={55}   color="bg-rose-400" />
          </div>

          <div className="flex flex-col gap-3 pb-6">
            {SLOTS.map(slot => {
              const entry = meals[slot]
              const meta = SLOT_META[slot]

              return (
                <div key={slot} className={`rounded-2xl border ${entry ? meta.color : 'bg-gray-50 border-gray-100'}`}>
                  <button
                    className="w-full text-left p-4"
                    onClick={() => entry && openSwap(slot, entry)}
                    disabled={!entry}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${entry ? meta.dot : 'bg-gray-300'}`} />
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{meta.label}</span>
                      </div>
                      {entry && (
                        <svg className="w-3.5 h-3.5 text-gray-300" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                        </svg>
                      )}
                    </div>
                    {entry ? (
                      <div className="pl-4">
                        <p className="font-semibold text-gray-900 text-sm leading-snug">{entry.name}</p>
                        <div className="flex gap-3 mt-1.5 text-xs text-gray-500">
                          <span>{entry.calories} kcal</span>
                          <span>{entry.protein}g prot</span>
                          {entry.carbs != null && <span>{entry.carbs}g carbs</span>}
                          {entry.fat != null && <span>{entry.fat}g fat</span>}
                        </div>
                        {entry.protein_type && (
                          <span className="inline-block mt-1.5 text-xs text-gray-400">{entry.protein_type}</span>
                        )}
                      </div>
                    ) : (
                      <p className="pl-4 text-sm text-gray-300">Not planned</p>
                    )}
                  </button>
                  {entry?.notion_url && (
                    <a
                      href={entry.notion_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 px-4 pb-3 pl-10 text-xs text-gray-400 active:text-gray-600"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View in Notion
                    </a>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
