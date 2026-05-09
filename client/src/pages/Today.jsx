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
const CAL_TARGET = 1480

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

function CheckCircle({ checked }) {
  return checked ? (
    <div className="w-8 h-8 shrink-0 rounded-full bg-green-500 flex items-center justify-center">
      <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    </div>
  ) : (
    <div className="w-8 h-8 shrink-0 rounded-full border-2 border-gray-200 bg-white" />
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

function AddMealSheet({ onClose, onAdd }) {
  const [name, setName] = useState('')
  const [calories, setCalories] = useState('')
  const [protein, setProtein] = useState('')
  const [carbs, setCarbs] = useState('')
  const [fat, setFat] = useState('')
  const [notes, setNotes] = useState('')

  const canSubmit = name.trim() && calories !== '' && Number(calories) >= 0

  function handleAdd() {
    if (!canSubmit) return
    onAdd({
      name: name.trim(),
      calories: Number(calories),
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fat: Number(fat) || 0,
      notes: notes.trim() || null,
    })
  }

  const inputClass = "w-full border border-gray-200 rounded-xl px-3 py-3 text-sm text-gray-900 placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-green-500 bg-white"
  const labelClass = "block text-xs font-semibold text-gray-500 mb-1.5"

  return (
    <div className="fixed inset-0 z-[60] flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl max-h-[90vh] flex flex-col shadow-xl">
        <div className="px-5 pt-5 pb-3 border-b border-gray-100 flex items-center justify-between shrink-0">
          <h3 className="font-bold text-gray-900 text-lg">Add extra meal</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 active:bg-gray-200"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto flex-1 px-5 py-4 space-y-4">
          <div>
            <label className={labelClass}>Meal name</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)}
              placeholder="Coffee with oat milk" className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Calories <span className="text-red-400">*</span></label>
              <input type="number" inputMode="decimal" value={calories}
                onChange={e => setCalories(e.target.value)} placeholder="0" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Protein (g)</label>
              <input type="number" inputMode="decimal" value={protein}
                onChange={e => setProtein(e.target.value)} placeholder="0" className={inputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Carbs (g)</label>
              <input type="number" inputMode="decimal" value={carbs}
                onChange={e => setCarbs(e.target.value)} placeholder="0" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Fat (g)</label>
              <input type="number" inputMode="decimal" value={fat}
                onChange={e => setFat(e.target.value)} placeholder="0" className={inputClass} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Notes</label>
            <input type="text" value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="At a restaurant, friend's birthday…" className={inputClass} />
          </div>
        </div>
        <div
          className="px-5 pt-3 border-t border-gray-100 shrink-0 bg-white flex gap-3"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
        >
          <button onClick={onClose}
            className="flex-1 py-3.5 rounded-2xl border border-gray-200 text-gray-600 font-semibold text-sm active:bg-gray-50">
            Cancel
          </button>
          <button onClick={handleAdd} disabled={!canSubmit}
            className="flex-1 py-3.5 rounded-2xl bg-green-600 text-white font-semibold text-sm disabled:opacity-40 active:scale-95 transition-transform">
            Add
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Today() {
  const [meals, setMeals] = useState({})
  const [unplanned, setUnplanned] = useState([])
  const [confirmed, setConfirmed] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [showAddSheet, setShowAddSheet] = useState(false)
  const [swapTarget, setSwapTarget] = useState(null)
  const [swapOptions, setSwapOptions] = useState([])
  const [loadingSwap, setLoadingSwap] = useState(false)

  const weekStart = getWeekStart()
  const dayIndex = todayDayIndex()
  const dayName = DAY_NAMES[new Date().getDay()]
  const dateStr = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

  const loadToday = useCallback(() => {
    setLoading(true)
    Promise.all([
      fetch(`/api/plan/${weekStart}`).then(r => r.json()),
      fetch(`/api/unplanned/${weekStart}/${dayIndex}`).then(r => r.json()),
      fetch(`/api/confirm/${weekStart}/${dayIndex}`).then(r => r.json()),
    ])
      .then(([planData, unplannedData, confirmedSlots]) => {
        const today = {}
        ;(Array.isArray(planData) ? planData : [])
          .filter(e => e.day_index === dayIndex && e.name)
          .forEach(e => { today[e.meal_slot] = e })
        setMeals(today)
        setUnplanned(Array.isArray(unplannedData) ? unplannedData : [])
        setConfirmed(new Set(Array.isArray(confirmedSlots) ? confirmedSlots : []))
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [weekStart, dayIndex])

  useEffect(() => { loadToday() }, [loadToday])

  async function toggleConfirm(slot) {
    const next = !confirmed.has(slot)
    // Optimistic update
    setConfirmed(prev => {
      const s = new Set(prev)
      next ? s.add(slot) : s.delete(slot)
      return s
    })
    await fetch(`/api/confirm/${weekStart}/${dayIndex}/${slot}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmed: next }),
    })
  }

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

  async function handleSync() {
    setSyncing(true)
    try {
      await fetch('/api/sync-recipes')
    } finally {
      setSyncing(false)
      loadToday()
    }
  }

  async function handleAddMeal(meal) {
    await fetch('/api/unplanned', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weekStart, dayIndex, ...meal }),
    })
    setShowAddSheet(false)
    loadToday()
  }

  const plannedEntries = Object.values(meals)
  const confirmedEntries = plannedEntries.filter(e => confirmed.has(e.meal_slot))

  // Macro bars show confirmed-only calories so you track what you actually ate
  const baseCal  = confirmedEntries.reduce((s, e) => s + (e.calories || 0), 0)
    + unplanned.reduce((s, e) => s + (e.calories || 0), 0)
  const baseProt = confirmedEntries.reduce((s, e) => s + (e.protein || 0), 0)
    + unplanned.reduce((s, e) => s + (e.protein || 0), 0)
  const baseCarb = confirmedEntries.reduce((s, e) => s + (e.carbs || 0), 0)
    + unplanned.reduce((s, e) => s + (e.carbs || 0), 0)
  const baseFat  = confirmedEntries.reduce((s, e) => s + (e.fat || 0), 0)
    + unplanned.reduce((s, e) => s + (e.fat || 0), 0)

  const hasAny = plannedEntries.length > 0 || unplanned.length > 0
  const calOver = baseCal > CAL_TARGET
  const confirmedCount = confirmedEntries.length
  const totalPlanned = plannedEntries.length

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
      {showAddSheet && (
        <AddMealSheet
          onClose={() => setShowAddSheet(false)}
          onAdd={handleAddMeal}
        />
      )}

      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{dayName}</h1>
          <p className="text-sm text-gray-400 mt-0.5">{dateStr}</p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          title="Sync recipes from Notion"
          className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 active:bg-gray-200 disabled:opacity-50 mt-1"
        >
          <svg className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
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
          {/* Macro summary */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-3 space-y-3">
            {totalPlanned > 0 && (
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-gray-400">
                  {confirmedCount === 0
                    ? 'Tap ○ to confirm meals you ate'
                    : `${confirmedCount} of ${totalPlanned} meals confirmed`}
                </span>
                {confirmedCount > 0 && (
                  <span className="text-xs font-semibold text-green-600">
                    {Math.round((confirmedCount / totalPlanned) * 100)}%
                  </span>
                )}
              </div>
            )}
            <MacroBar label="Calories" value={baseCal}  max={CAL_TARGET} color="bg-green-500" />
            <MacroBar label="Protein"  value={baseProt} max={108}        color="bg-blue-500" />
            <MacroBar label="Carbs"    value={baseCarb} max={180}        color="bg-amber-400" />
            <MacroBar label="Fat"      value={baseFat}  max={55}         color="bg-rose-400" />
          </div>

          {calOver && (
            <div className="bg-orange-50 border border-orange-100 rounded-2xl px-4 py-2.5 mb-3">
              <p className="text-sm text-orange-600 font-medium">
                You're {Math.round(baseCal - CAL_TARGET)} kcal over your daily target
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3 pb-32">
            {SLOTS.map(slot => {
              const entry = meals[slot]
              const meta = SLOT_META[slot]
              const isConfirmed = confirmed.has(slot)

              return (
                <div
                  key={slot}
                  className={`rounded-2xl border transition-colors ${
                    !entry
                      ? 'bg-gray-50 border-gray-100'
                      : isConfirmed
                      ? 'bg-green-50 border-green-200'
                      : meta.color
                  }`}
                >
                  <div className="p-4 flex items-start gap-3">
                    {/* Meal info — tappable for swap */}
                    <button
                      className="flex-1 text-left min-w-0"
                      onClick={() => entry && openSwap(slot, entry)}
                      disabled={!entry}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${entry ? (isConfirmed ? 'bg-green-500' : meta.dot) : 'bg-gray-300'}`} />
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{meta.label}</span>
                        {entry && !isConfirmed && (
                          <svg className="w-3.5 h-3.5 text-gray-300 ml-auto" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                          </svg>
                        )}
                        {isConfirmed && (
                          <span className="ml-auto text-xs font-semibold text-green-600">Eaten ✓</span>
                        )}
                      </div>
                      {entry ? (
                        <div className="pl-4">
                          <p className={`font-semibold text-sm leading-snug ${isConfirmed ? 'text-gray-500' : 'text-gray-900'}`}>
                            {entry.name}
                          </p>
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

                    {/* Confirm button */}
                    {entry && (
                      <button
                        onClick={() => toggleConfirm(slot)}
                        className="shrink-0 mt-0.5 active:scale-90 transition-transform"
                        aria-label={isConfirmed ? 'Unconfirm meal' : 'Confirm meal eaten'}
                      >
                        <CheckCircle checked={isConfirmed} />
                      </button>
                    )}
                  </div>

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

            {unplanned.map(item => (
              <div key={item.id} className="rounded-2xl border bg-orange-50 border-orange-100 p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-semibold text-orange-500 uppercase tracking-wide">⚡ Unplanned</span>
                </div>
                <p className="font-semibold text-gray-900 text-sm leading-snug">{item.name}</p>
                <div className="flex gap-3 mt-1.5 text-xs text-gray-500">
                  <span>{item.calories} kcal</span>
                  {item.protein > 0 && <span>{item.protein}g prot</span>}
                  {item.carbs > 0 && <span>{item.carbs}g carbs</span>}
                  {item.fat > 0 && <span>{item.fat}g fat</span>}
                </div>
                {item.notes && <p className="mt-1.5 text-xs text-gray-400 italic">{item.notes}</p>}
              </div>
            ))}
          </div>
        </>
      )}

      <button
        onClick={() => setShowAddSheet(true)}
        className="fixed right-6 z-40 w-14 h-14 bg-green-600 rounded-full shadow-lg flex items-center justify-center text-white active:scale-95 transition-transform"
        style={{ bottom: 'calc(env(safe-area-inset-bottom) + 88px)' }}
        aria-label="Add unplanned meal"
      >
        <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
      </button>
    </div>
  )
}
