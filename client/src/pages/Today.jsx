import { useState, useEffect } from 'react'

const SLOTS = ['breakfast', 'lunch', 'dessert', 'snack', 'dinner']

const SLOT_META = {
  breakfast: { label: 'Breakfast', color: 'bg-amber-50 border-amber-100', dot: 'bg-amber-400' },
  lunch:     { label: 'Lunch',     color: 'bg-sky-50 border-sky-100',    dot: 'bg-sky-400' },
  dinner:    { label: 'Dinner',    color: 'bg-violet-50 border-violet-100', dot: 'bg-violet-400' },
  snack:     { label: 'Snack',     color: 'bg-emerald-50 border-emerald-100', dot: 'bg-emerald-400' },
  dessert:   { label: 'Dessert',   color: 'bg-pink-50 border-pink-100',  dot: 'bg-pink-400' },
}

const DAY_NAMES = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

function getWeekStart(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  return d.toISOString().split('T')[0]
}

function todayDayIndex() {
  const day = new Date().getDay() // 0=Sun
  return day === 0 ? 6 : day - 1  // convert to Mon=0…Sun=6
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

export default function Today() {
  const [meals, setMeals] = useState({})
  const [loading, setLoading] = useState(true)

  const weekStart = getWeekStart()
  const dayIndex = todayDayIndex()
  const dayName = DAY_NAMES[new Date().getDay()]
  const dateStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

  useEffect(() => {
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

  const entries = Object.values(meals)
  const totalCal  = entries.reduce((s, e) => s + (e.calories || 0), 0)
  const totalProt = entries.reduce((s, e) => s + (e.protein || 0), 0)
  const totalCarb = entries.reduce((s, e) => s + (e.carbs || 0), 0)
  const totalFat  = entries.reduce((s, e) => s + (e.fat || 0), 0)
  const hasAny = entries.length > 0

  return (
    <div className="max-w-md mx-auto px-4 pt-6">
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
          {/* Daily macro summary */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-5 space-y-3">
            <MacroBar label="Calories" value={totalCal}  max={1480} color="bg-green-500" />
            <MacroBar label="Protein"  value={totalProt} max={108}  color="bg-blue-500" />
            <MacroBar label="Carbs"    value={totalCarb} max={180}  color="bg-amber-400" />
            <MacroBar label="Fat"      value={totalFat}  max={55}   color="bg-rose-400" />
          </div>

          {/* Meal cards */}
          <div className="flex flex-col gap-3 pb-6">
            {SLOTS.map(slot => {
              const entry = meals[slot]
              const meta = SLOT_META[slot]
              const cardClass = `rounded-2xl border p-4 ${entry ? meta.color : 'bg-gray-50 border-gray-100'}`
              const inner = (
                <>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${entry ? meta.dot : 'bg-gray-300'}`} />
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{meta.label}</span>
                    </div>
                    {entry?.notion_url && (
                      <svg className="w-3.5 h-3.5 text-gray-300" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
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
                </>
              )

              return entry?.notion_url
                ? <a key={slot} href={entry.notion_url} target="_blank" rel="noreferrer" className={cardClass}>{inner}</a>
                : <div key={slot} className={cardClass}>{inner}</div>
            })}
          </div>
        </>
      )}
    </div>
  )
}
