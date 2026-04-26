import { useState, useEffect, useCallback } from 'react'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert']

const SLOT_META = {
  breakfast: { label: 'Breakfast', color: 'text-amber-500' },
  lunch:     { label: 'Lunch',     color: 'text-sky-500' },
  dinner:    { label: 'Dinner',    color: 'text-violet-500' },
  snack:     { label: 'Snack',     color: 'text-emerald-500' },
  dessert:   { label: 'Dessert',   color: 'text-pink-500' },
}

function getWeekStart(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  return d.toISOString().split('T')[0]
}

function formatWeekRange(weekStart) {
  const s = new Date(weekStart + 'T00:00:00')
  const e = new Date(s)
  e.setDate(e.getDate() + 6)
  const fmt = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${fmt(s)} – ${fmt(e)}`
}

function CalBar({ calories, protein }) {
  const pct = Math.min(100, Math.round((calories / 1480) * 100))
  const protOk = protein >= 108
  if (!calories) return null
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-gray-400">{Math.round(calories)} / 1480 kcal</span>
        <span className={protOk ? 'text-green-600 font-semibold' : 'text-orange-500'}>
          {Math.round(protein)}g{protOk ? ' ✓' : ' / 108g prot'}
        </span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${pct >= 95 ? 'bg-green-500' : pct >= 70 ? 'bg-amber-400' : 'bg-gray-300'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

export default function Planner() {
  const [weekStart, setWeekStart] = useState(getWeekStart())
  const [plan, setPlan] = useState([])
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [editSlot, setEditSlot] = useState(null) // "dayIndex-slot"

  useEffect(() => {
    fetch('/api/recipes').then(r => r.json()).then(data => setRecipes(Array.isArray(data) ? data : []))
  }, [])

  const loadPlan = useCallback(() => {
    setLoading(true)
    fetch(`/api/plan/${weekStart}`)
      .then(r => r.json())
      .then(data => { setPlan(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [weekStart])

  useEffect(() => { loadPlan() }, [loadPlan])

  async function generate() {
    setGenerating(true)
    try {
      const res = await fetch('/api/plan/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart }),
      })
      const data = await res.json()
      if (data.error) { alert(data.error); return }
      loadPlan()
    } catch (err) {
      alert(err.message)
    } finally {
      setGenerating(false)
    }
  }

  async function assignRecipe(dayIndex, slot, recipeId) {
    await fetch(`/api/plan/${weekStart}/${dayIndex}/${slot}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipeId }),
    })
    loadPlan()
    setEditSlot(null)
  }

  function shiftWeek(delta) {
    const d = new Date(weekStart + 'T00:00:00')
    d.setDate(d.getDate() + delta * 7)
    setWeekStart(d.toISOString().split('T')[0])
  }

  // Build lookup: dayIndex -> slot -> entry
  const planMap = {}
  plan.forEach(e => {
    if (!planMap[e.day_index]) planMap[e.day_index] = {}
    planMap[e.day_index][e.meal_slot] = e
  })

  // Daily totals
  const totals = {}
  plan.forEach(e => {
    if (!totals[e.day_index]) totals[e.day_index] = { calories: 0, protein: 0 }
    totals[e.day_index].calories += e.calories || 0
    totals[e.day_index].protein += e.protein || 0
  })

  return (
    <div className="max-w-md mx-auto px-4 pt-6">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Planner</h1>
        <button
          onClick={generate}
          disabled={generating}
          className="flex items-center gap-2 bg-green-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl disabled:opacity-60 active:scale-95 transition-transform shadow-sm"
        >
          {generating ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
            </svg>
          )}
          {generating ? 'Generating…' : 'Generate'}
        </button>
      </div>

      {/* Week nav */}
      <div className="flex items-center justify-between mb-5 bg-white rounded-2xl px-4 py-3 shadow-sm border border-gray-100">
        <button onClick={() => shiftWeek(-1)} className="p-1 text-gray-400 active:text-gray-700 text-xl font-light">‹</button>
        <span className="text-sm font-semibold text-gray-700">{formatWeekRange(weekStart)}</span>
        <button onClick={() => shiftWeek(1)} className="p-1 text-gray-400 active:text-gray-700 text-xl font-light">›</button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-6">
          {DAYS.map((dayLabel, dayIndex) => {
            const t = totals[dayIndex] || { calories: 0, protein: 0 }
            return (
              <div key={dayIndex} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-4 pt-3 pb-2 border-b border-gray-50">
                  <h3 className="font-bold text-gray-900 mb-2">{dayLabel}</h3>
                  <CalBar calories={t.calories} protein={t.protein} />
                </div>
                <div className="divide-y divide-gray-50">
                  {SLOTS.map(slot => {
                    const entry = planMap[dayIndex]?.[slot]
                    const key = `${dayIndex}-${slot}`
                    const isEditing = editSlot === key
                    const meta = SLOT_META[slot]

                    if (isEditing) {
                      const opts = recipes.filter(r => r.type === slot)
                      return (
                        <div key={slot} className="px-4 py-3 bg-gray-50">
                          <div className="flex items-center justify-between mb-2">
                            <span className={`text-xs font-semibold uppercase tracking-wide ${meta.color}`}>{meta.label}</span>
                            <button onClick={() => setEditSlot(null)} className="text-xs text-gray-400 px-2 py-1 rounded-lg bg-white border border-gray-200">Cancel</button>
                          </div>
                          {opts.length === 0 ? (
                            <p className="text-sm text-gray-400">No {slot} recipes synced yet.</p>
                          ) : (
                            <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto">
                              {opts.map(r => (
                                <button
                                  key={r.id}
                                  onClick={() => assignRecipe(dayIndex, slot, r.id)}
                                  className="flex items-center justify-between w-full text-left px-3 py-2.5 bg-white rounded-xl border border-gray-100 active:border-green-400 active:bg-green-50 transition-colors"
                                >
                                  <span className="text-sm text-gray-800 font-medium">{r.name}</span>
                                  <span className="text-xs text-gray-400 shrink-0 ml-2">{r.calories} kcal</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    }

                    return (
                      <button
                        key={slot}
                        onClick={() => setEditSlot(key)}
                        className="w-full text-left px-4 py-3 flex items-center gap-3 active:bg-gray-50 group"
                      >
                        <span className={`text-xs font-semibold w-16 shrink-0 ${meta.color}`}>{meta.label}</span>
                        {entry ? (
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 truncate">{entry.name}</p>
                            <p className="text-xs text-gray-400 mt-0.5">{entry.calories} kcal · {entry.protein}g prot</p>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-300 flex-1">Tap to assign</span>
                        )}
                        <svg className="w-4 h-4 text-gray-200 group-active:text-gray-400 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
