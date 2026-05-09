import { useState, useEffect, useCallback } from 'react'

const CAT_META = {
  protein: { label: 'Fish & Protein', icon: '🐟' },
  produce: { label: 'Vegetables',     icon: '🥦' },
  grains:  { label: 'Grains & Carbs', icon: '🌾' },
  dairy:   { label: 'Dairy & Alternatives', icon: '🥛' },
  fruit:   { label: 'Fruit',          icon: '🍎' },
  pantry:  { label: 'Pantry & Sauces',icon: '🥫' },
}

function getWeekStart(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay()
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1))
  return d.toISOString().split('T')[0]
}

function formatWeekRange(weekStart) {
  const s = new Date(weekStart + 'T00:00:00')
  const e = new Date(s); e.setDate(e.getDate() + 6)
  const fmt = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${fmt(s)} – ${fmt(e)}`
}

function formatQty(totalAmount, unit, count) {
  if (!unit || totalAmount === 0) return `×${count}`
  if (unit === 'g') return totalAmount >= 1000 ? `${(totalAmount / 1000).toFixed(1)}kg` : `${totalAmount}g`
  if (unit === 'ml') return totalAmount >= 1000 ? `${(totalAmount / 1000).toFixed(1)}L` : `${totalAmount}ml`
  return `${totalAmount} ${unit}`
}

export default function Grocery() {
  const [weekStart, setWeekStart] = useState(getWeekStart())
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [regenerating, setRegenerating] = useState(false)

  const loadList = useCallback((showSpinner = true) => {
    if (showSpinner) setLoading(true)
    fetch(`/api/grocery/${weekStart}`)
      .then(r => r.json())
      .then(d => {
        if (d.error) {
          setData({ noPlan: true, groups: [] })
        } else {
          setData(d)
        }
        setLoading(false)
        setRegenerating(false)
      })
      .catch(() => {
        setData({ noPlan: true, groups: [] })
        setLoading(false)
        setRegenerating(false)
      })
  }, [weekStart])

  useEffect(() => { loadList() }, [loadList])

  function shiftWeek(delta) {
    const d = new Date(weekStart + 'T00:00:00')
    d.setDate(d.getDate() + delta * 7)
    setWeekStart(d.toISOString().split('T')[0])
  }

  async function toggleItem(groupIdx, itemIdx, key, checked) {
    // Optimistic update
    setData(prev => {
      const groups = prev.groups.map((g, gi) =>
        gi !== groupIdx ? g : {
          ...g,
          items: g.items.map((item, ii) =>
            ii !== itemIdx ? item : { ...item, checked }
          ),
        }
      )
      return { ...prev, groups }
    })
    await fetch(`/api/grocery/${weekStart}/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemKey: key, checked }),
    })
  }

  async function uncheckAll() {
    if (!data) return
    const toUncheck = data.groups.flatMap(g => g.items.filter(i => i.checked))
    await Promise.all(toUncheck.map(i =>
      fetch(`/api/grocery/${weekStart}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemKey: i.key, checked: false }),
      })
    ))
    setData(prev => ({
      ...prev,
      groups: prev.groups.map(g => ({ ...g, items: g.items.map(i => ({ ...i, checked: false })) })),
    }))
  }

  function regenerate() {
    setRegenerating(true)
    loadList(false)
  }

  const groups = data?.groups || []
  const total   = groups.reduce((n, g) => n + g.items.length, 0)
  const checked = groups.reduce((n, g) => n + g.items.filter(i => i.checked).length, 0)

  return (
    <div className="max-w-md mx-auto px-4 pt-6 pb-28">

      {/* Header */}
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-gray-900">Grocery List</h1>
        <button
          onClick={regenerate}
          disabled={regenerating}
          className="flex items-center gap-1.5 text-xs font-semibold text-green-700 bg-green-50 border border-green-100 px-3 py-1.5 rounded-full active:bg-green-100 disabled:opacity-50"
        >
          <svg className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          {regenerating ? 'Updating…' : 'Regenerate'}
        </button>
      </div>

      {/* Week nav */}
      <div className="flex items-center justify-between mb-4 bg-white rounded-2xl px-4 py-3 shadow-sm border border-gray-100 mt-4">
        <button onClick={() => shiftWeek(-1)} className="p-1 text-gray-400 active:text-gray-700 text-xl">‹</button>
        <span className="text-sm font-semibold text-gray-700">{formatWeekRange(weekStart)}</span>
        <button onClick={() => shiftWeek(1)} className="p-1 text-gray-400 active:text-gray-700 text-xl">›</button>
      </div>

      {/* Progress bar */}
      {total > 0 && (
        <div className="mb-4 space-y-1">
          <div className="flex justify-between text-xs text-gray-400">
            <span>{checked} of {total} items</span>
            <div className="flex items-center gap-3">
              {checked > 0 && (
                <button onClick={uncheckAll} className="underline text-gray-400 active:text-gray-600">
                  Uncheck all
                </button>
              )}
              <span>{Math.round((checked / total) * 100)}%</span>
            </div>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-green-500 rounded-full transition-all duration-300"
              style={{ width: `${(checked / total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
        </div>
      ) : data?.noPlan ? (
        <div className="text-center py-16 px-4">
          <div className="text-5xl mb-4">🛒</div>
          <p className="text-gray-500 font-medium">No grocery list yet</p>
          <p className="text-gray-400 text-sm mt-2 leading-relaxed">
            Generate and save a meal plan in the Planner tab first — the grocery list builds automatically from your plan.
          </p>
          <p className="text-gray-400 text-sm mt-2">
            If you've already planned, try syncing recipes first.
          </p>
        </div>
      ) : groups.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-5xl mb-4">🛒</div>
          <p className="text-gray-500 font-medium">No items found</p>
          <p className="text-gray-400 text-sm mt-1">Tap Regenerate to refresh</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((group, gi) => {
            const meta = CAT_META[group.category] || { label: group.category, icon: '📦' }

            // Unchecked first, checked at bottom — stable sort within each group
            const sorted = [...group.items].sort((a, b) => {
              if (a.checked !== b.checked) return a.checked ? 1 : -1
              return a.item.localeCompare(b.item)
            })

            const catChecked = group.items.filter(i => i.checked).length

            return (
              <div key={group.category} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-50">
                  <span className="text-xl leading-none">{meta.icon}</span>
                  <span className="font-bold text-gray-800 text-sm flex-1">{meta.label}</span>
                  <span className="text-xs text-gray-400">{catChecked}/{group.items.length}</span>
                </div>
                <div className="divide-y divide-gray-50">
                  {sorted.map((item) => {
                    // Find real index in group.items for state update
                    const realIdx = group.items.findIndex(i => i.key === item.key)
                    return (
                      <label
                        key={item.key}
                        className={`flex items-start gap-3 px-4 py-3.5 cursor-pointer transition-colors ${item.checked ? 'bg-gray-50/50' : 'active:bg-gray-50'}`}
                      >
                        <input
                          type="checkbox"
                          checked={item.checked}
                          onChange={e => toggleItem(gi, realIdx, item.key, e.target.checked)}
                          className="w-5 h-5 mt-0.5 rounded accent-green-600 shrink-0 cursor-pointer"
                        />
                        <div className="flex-1 min-w-0">
                          <span className={`text-sm ${item.checked ? 'line-through text-gray-300' : 'text-gray-800'}`}>
                            {item.item}
                            {(item.totalAmount > 0 || item.count > 1) && (
                              <span className={`ml-1.5 text-xs font-semibold ${item.checked ? 'text-gray-300' : 'text-gray-400'}`}>
                                {formatQty(item.totalAmount, item.unit, item.count)}
                              </span>
                            )}
                          </span>
                          {item.recipes?.length > 0 && !item.checked && (
                            <p className="text-xs text-gray-400 mt-0.5 truncate">
                              {item.recipes.join(', ')}
                            </p>
                          )}
                        </div>
                      </label>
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
