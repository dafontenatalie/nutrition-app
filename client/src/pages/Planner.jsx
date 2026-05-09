import { useState, useEffect, useCallback } from 'react'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SLOTS = ['breakfast', 'lunch', 'dessert', 'snack', 'dinner']

const SLOT_META = {
  breakfast: { label: 'Breakfast', color: 'text-amber-500' },
  lunch:     { label: 'Lunch',     color: 'text-sky-500'   },
  dinner:    { label: 'Dinner',    color: 'text-violet-500' },
  snack:     { label: 'Snack',     color: 'text-emerald-500' },
  dessert:   { label: 'Dessert',   color: 'text-pink-500'  },
}

const SLOT_TARGETS = { breakfast: 280, lunch: 350, dinner: 390, snack: 280, dessert: 100 }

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
  const calPct  = Math.min(100, Math.round((calories / 1480) * 100))
  const protPct = Math.min(100, Math.round((protein  / 108)  * 100))
  const calOk   = Math.abs(calories - 1480) <= 100
  const calOver = calories > 1580
  const protOk  = protein >= 108
  if (!calories && !protein) return null
  return (
    <div className="space-y-2 mt-2">
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-gray-400">Calories</span>
          <span className={calOk ? 'text-green-600 font-semibold' : calOver ? 'text-orange-500' : 'text-gray-500'}>
            {Math.round(calories)} / 1480 kcal{calOk ? ' ✓' : ''}
          </span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${calOk ? 'bg-green-500' : calOver ? 'bg-amber-400' : 'bg-gray-300'}`}
            style={{ width: `${calPct}%` }}
          />
        </div>
      </div>
      <div>
        <div className="flex justify-between text-xs mb-1">
          <span className="text-gray-400">Protein</span>
          <span className={protOk ? 'text-green-600 font-semibold' : 'text-orange-500'}>
            {Math.round(protein)} / 108g{protOk ? ' ✓' : ''}
          </span>
        </div>
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${protOk ? 'bg-blue-500' : protPct >= 70 ? 'bg-amber-400' : 'bg-gray-300'}`}
            style={{ width: `${protPct}%` }}
          />
        </div>
      </div>
    </div>
  )
}

function FullPage({ title, subtitle, onClose, children, footer }) {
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
          <h2 className="font-bold text-gray-900 text-lg">{title}</h2>
          {subtitle && <p className="text-sm text-gray-400 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
      {footer && (
        <div
          className="px-4 pt-3 border-t border-gray-100 shrink-0 bg-white"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
        >
          {footer}
        </div>
      )}
    </div>
  )
}

function ErrorBanner({ message, onSync }) {
  return (
    <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3 mb-4">
      <p className="text-sm text-red-600 font-medium">{message}</p>
      {onSync && (
        <button
          onClick={onSync}
          className="mt-2 text-xs font-semibold text-red-700 underline underline-offset-2"
        >
          Sync recipes from Notion now
        </button>
      )}
    </div>
  )
}

export default function Planner() {
  const [weekStart, setWeekStart] = useState(getWeekStart())
  const [savedRows, setSavedRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [previewPlan, setPreviewPlan] = useState(null)
  const [allProteinTypes, setAllProteinTypes] = useState([])
  const [mode, setMode] = useState('view')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [selectedProteins, setSelectedProteins] = useState([])
  const [generateError, setGenerateError] = useState(null)
  const [swapTarget, setSwapTarget] = useState(null)
  const [swapOptions, setSwapOptions] = useState([])
  const [loadingSwap, setLoadingSwap] = useState(false)

  const loadRecipeTypes = useCallback(() => {
    fetch('/api/recipes')
      .then(r => r.json())
      .then(data => {
        const pts = [...new Set(
          (Array.isArray(data) ? data : [])
            .filter(r => r.nutritionist_approved && r.protein_type)
            .map(r => r.protein_type)
        )].sort()
        setAllProteinTypes(pts)
      })
      .catch(() => {})
  }, [])

  useEffect(() => { loadRecipeTypes() }, [loadRecipeTypes])

  const loadSaved = useCallback(() => {
    setLoading(true)
    fetch(`/api/plan/${weekStart}`)
      .then(r => r.json())
      .then(data => { setSavedRows(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [weekStart])

  useEffect(() => {
    loadSaved()
    setPreviewPlan(null)
    setMode('view')
  }, [loadSaved, weekStart])

  async function handleSync() {
    setSyncing(true)
    try {
      await fetch('/api/sync-recipes')
      loadRecipeTypes()
      setGenerateError(null)
    } catch {
      // silent
    } finally {
      setSyncing(false)
    }
  }

  async function handleGenerate() {
    setGenerating(true)
    setGenerateError(null)
    try {
      const res = await fetch('/api/plan/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart, preferredProteins: selectedProteins }),
      })
      const data = await res.json()
      if (data.error) {
        setGenerateError(data.error)
        return
      }
      setPreviewPlan(data.plan)
      if (data.allProteinTypes?.length) setAllProteinTypes(data.allProteinTypes)
      setMode('preview')
    } catch (err) {
      setGenerateError(err.message)
    } finally {
      setGenerating(false)
    }
  }

  async function handleSave() {
    if (!previewPlan) return
    setSaving(true)
    try {
      await fetch('/api/plan/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ weekStart, plan: previewPlan }),
      })
      setMode('view')
      setPreviewPlan(null)
      loadSaved()
    } finally {
      setSaving(false)
    }
  }

  function handleDiscard() {
    setPreviewPlan(null)
    setMode('view')
  }

  async function openSwap(dayIndex, slot, currentId, currentName) {
    setSwapTarget({ dayIndex, slot, currentId, currentName })
    setSwapOptions([])
    setLoadingSwap(true)
    try {
      if (mode === 'preview') {
        const res = await fetch('/api/recipes')
        const all = await res.json()
        const target = SLOT_TARGETS[slot] || 300
        const opts = (Array.isArray(all) ? all : [])
          .filter(r => r.nutritionist_approved && r.type === slot && r.id !== currentId)
          .sort((a, b) =>
            Math.abs((a.calories ?? target) - target) - Math.abs((b.calories ?? target) - target)
          )
          .slice(0, 6)
        setSwapOptions(opts)
      } else {
        const res = await fetch('/api/plan/swap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ weekStart, dayIndex, slot, currentRecipeId: currentId }),
        })
        const data = await res.json()
        setSwapOptions(Array.isArray(data.alternatives) ? data.alternatives : [])
      }
    } catch {
      setSwapOptions([])
    } finally {
      setLoadingSwap(false)
    }
  }

  function applyPreviewSwap(dayIndex, slot, newMeal) {
    setPreviewPlan(prev =>
      prev.map(day => {
        if (day.day_index !== dayIndex) return day
        const meals = { ...day.meals, [slot]: newMeal }
        const vals = Object.values(meals)
        const cal = vals.reduce((s, m) => s + (m?.calories || 0), 0)
        const prot = vals.reduce((s, m) => s + (m?.protein || 0), 0)
        return {
          ...day,
          meals,
          totals: {
            calories: Math.round(cal),
            protein: Math.round(prot),
            calories_ok: Math.abs(cal - 1480) <= 100,
            protein_ok: prot >= 108,
          },
        }
      })
    )
    setSwapTarget(null)
  }

  async function applySavedSwap(dayIndex, slot, recipeId) {
    await fetch(`/api/plan/${weekStart}/${dayIndex}/${slot}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipeId }),
    })
    setSwapTarget(null)
    loadSaved()
  }

  function handleSwapSelect(opt) {
    const isPreview = mode === 'preview' && !!previewPlan
    if (isPreview) {
      applyPreviewSwap(swapTarget.dayIndex, swapTarget.slot, {
        id: opt.id,
        name: opt.name,
        calories: opt.calories ?? null,
        protein: opt.protein ?? null,
        carbs: opt.carbs ?? null,
        fat: opt.fat ?? null,
        protein_type: opt.protein_type ?? null,
      })
    } else {
      applySavedSwap(swapTarget.dayIndex, swapTarget.slot, opt.id)
    }
  }

  function shiftWeek(delta) {
    const d = new Date(weekStart + 'T00:00:00')
    d.setDate(d.getDate() + delta * 7)
    setWeekStart(d.toISOString().split('T')[0])
  }

  function toggleProtein(pt) {
    setSelectedProteins(prev =>
      prev.includes(pt) ? prev.filter(x => x !== pt) : prev.length < 3 ? [...prev, pt] : prev
    )
  }

  const isPreview = mode === 'preview' && !!previewPlan

  const savedMap = {}
  savedRows.forEach(e => {
    if (!e.name) return
    if (!savedMap[e.day_index]) savedMap[e.day_index] = {}
    savedMap[e.day_index][e.meal_slot] = e
  })
  const savedTotals = {}
  savedRows.forEach(e => {
    if (!savedTotals[e.day_index]) savedTotals[e.day_index] = { calories: 0, protein: 0 }
    savedTotals[e.day_index].calories += e.calories || 0
    savedTotals[e.day_index].protein += e.protein || 0
  })

  return (
    <div className="max-w-md mx-auto px-4 pt-6">

      {/* Protein selector — full page */}
      {mode === 'selectProteins' && (
        <FullPage
          title="This week's proteins"
          onClose={() => setMode('view')}
          footer={
            <button
              onClick={handleGenerate}
              disabled={generating || syncing}
              className="w-full bg-green-600 text-white font-semibold py-3.5 rounded-2xl disabled:opacity-60 flex items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              {generating && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              {generating ? 'Generating…' : 'Generate Plan'}
            </button>
          }
        >
          {generateError && (
            <ErrorBanner
              message={generateError}
              onSync={generateError.toLowerCase().includes('sync') || generateError.toLowerCase().includes('approved') ? handleSync : null}
            />
          )}
          {syncing && (
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
              <div className="w-4 h-4 border-2 border-gray-200 border-t-green-500 rounded-full animate-spin shrink-0" />
              Syncing recipes…
            </div>
          )}
          {allProteinTypes.length > 0 ? (
            <>
              <p className="text-sm text-gray-500 mb-4">Which proteins do you want this week? Pick up to 3.</p>
              <div className="flex flex-wrap gap-2">
                {allProteinTypes.map(pt => {
                  const sel = selectedProteins.includes(pt)
                  const maxed = !sel && selectedProteins.length >= 3
                  return (
                    <button
                      key={pt}
                      onClick={() => !maxed && toggleProtein(pt)}
                      className={`px-4 py-2.5 rounded-full text-sm font-semibold border transition-colors ${
                        sel
                          ? 'bg-green-600 text-white border-green-600'
                          : maxed
                            ? 'bg-gray-50 text-gray-300 border-gray-100'
                            : 'bg-white text-gray-700 border-gray-200 active:bg-green-50 active:border-green-400'
                      }`}
                    >
                      {pt}
                    </button>
                  )
                })}
              </div>
              {selectedProteins.length === 0 && (
                <p className="text-xs text-gray-400 mt-4">None selected — all available proteins will be used.</p>
              )}
            </>
          ) : (
            <p className="text-sm text-gray-400">
              {syncing ? '' : 'No protein types found — the plan will use all available recipes.'}
            </p>
          )}
        </FullPage>
      )}

      {/* Swap — full page */}
      {swapTarget && (
        <FullPage
          title={`Swap ${SLOT_META[swapTarget.slot]?.label}`}
          subtitle={swapTarget.currentName}
          onClose={() => setSwapTarget(null)}
        >
          {loadingSwap ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
            </div>
          ) : swapOptions.length === 0 ? (
            <p className="text-center text-gray-400 py-16 text-sm">No alternatives available for this slot.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {swapOptions.map(opt => (
                <button
                  key={opt.id}
                  onClick={() => handleSwapSelect(opt)}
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
        </FullPage>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Planner</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={handleSync}
            disabled={syncing}
            title="Sync recipes from Notion"
            className="w-9 h-9 flex items-center justify-center rounded-full bg-gray-100 text-gray-500 active:bg-gray-200 disabled:opacity-50"
          >
            <svg className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
          {isPreview ? (
            <div className="flex gap-2">
              <button
                onClick={handleDiscard}
                className="text-sm font-semibold px-3 py-2 rounded-xl border border-gray-200 text-gray-500 active:bg-gray-50"
              >
                Discard
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-1.5 bg-green-600 text-white text-sm font-semibold px-4 py-2 rounded-xl disabled:opacity-60 active:scale-95 transition-transform shadow-sm"
              >
                {saving && <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                {saving ? 'Saving…' : 'Save Plan'}
              </button>
            </div>
          ) : (
            <button
              onClick={() => { setSelectedProteins([]); setGenerateError(null); setMode('selectProteins') }}
              className="flex items-center gap-2 bg-green-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl active:scale-95 transition-transform shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              Generate
            </button>
          )}
        </div>
      </div>

      {/* Preview banner */}
      {isPreview && (
        <div className="mb-4 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex items-center gap-3">
          <svg className="w-5 h-5 text-amber-500 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          <p className="text-sm text-amber-700 font-medium">Preview — tap any meal to swap, then save.</p>
        </div>
      )}

      {/* Week nav */}
      <div className="flex items-center justify-between mb-5 bg-white rounded-2xl px-4 py-3 shadow-sm border border-gray-100">
        <button onClick={() => shiftWeek(-1)} className="p-1 text-gray-400 active:text-gray-700 text-xl">‹</button>
        <span className="text-sm font-semibold text-gray-700">{formatWeekRange(weekStart)}</span>
        <button onClick={() => shiftWeek(1)} className="p-1 text-gray-400 active:text-gray-700 text-xl">›</button>
      </div>

      {loading && !isPreview ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-24">
          {DAYS.map((dayLabel, dayIndex) => {
            const dayData = isPreview ? previewPlan.find(d => d.day_index === dayIndex) : null
            const t = isPreview
              ? (dayData?.totals || { calories: 0, protein: 0 })
              : (savedTotals[dayIndex] || { calories: 0, protein: 0 })

            return (
              <div key={dayIndex} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-4 pt-3 pb-3 border-b border-gray-50">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-gray-900">{dayLabel}</h3>
                    {isPreview && dayData?.totals && (
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${dayData.totals.calories_ok && dayData.totals.protein_ok ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                        {dayData.totals.calories_ok && dayData.totals.protein_ok ? 'On track' : 'Off target'}
                      </span>
                    )}
                  </div>
                  <CalBar calories={t.calories} protein={t.protein} />
                </div>

                <div className="divide-y divide-gray-50">
                  {SLOTS.map(slot => {
                    const meta = SLOT_META[slot]
                    let entry = null
                    if (isPreview) {
                      const m = dayData?.meals?.[slot]
                      if (m) entry = { id: m.id, name: m.name, calories: m.calories, protein: m.protein, protein_type: m.protein_type }
                    } else {
                      entry = savedMap[dayIndex]?.[slot] || null
                    }

                    return (
                      <button
                        key={slot}
                        onClick={() => entry && openSwap(dayIndex, slot, entry.id, entry.name)}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 ${entry ? 'active:bg-gray-50' : ''}`}
                      >
                        <span className={`text-xs font-semibold w-16 shrink-0 pt-0.5 ${meta.color}`}>{meta.label}</span>
                        {entry ? (
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-800 leading-snug">{entry.name}</p>
                            <div className="flex gap-2 mt-1 text-xs text-gray-400">
                              {entry.calories != null && <span>{entry.calories} kcal</span>}
                              {entry.protein != null && <span>{entry.protein}g prot</span>}
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-200 flex-1 pt-0.5">—</span>
                        )}
                        {entry && (
                          <svg className="w-4 h-4 text-gray-200 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                          </svg>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {!isPreview && savedRows.length === 0 && (
            <div className="text-center py-12">
              <p className="text-gray-400 text-sm">No plan for this week yet.</p>
              <p className="text-gray-300 text-xs mt-1">Tap Generate to create one.</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
