import { useState, useEffect } from 'react'

const CAT_META = {
  produce: { label: 'Produce', icon: '🥬' },
  protein: { label: 'Protein', icon: '🥩' },
  dairy:   { label: 'Dairy',   icon: '🧀' },
  grains:  { label: 'Grains',  icon: '🌾' },
  pantry:  { label: 'Pantry',  icon: '🫙' },
  other:   { label: 'Other',   icon: '📦' },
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

export default function Grocery() {
  const [weekStart] = useState(getWeekStart())
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/grocery/${weekStart}`)
      .then(r => r.json())
      .then(data => { setGroups(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [weekStart])

  async function toggle(gi, ii, key, checked) {
    await fetch(`/api/grocery/${weekStart}/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemKey: key, checked }),
    })
    setGroups(prev => prev.map((g, gIdx) =>
      gIdx !== gi ? g : {
        ...g,
        items: g.items.map((item, iIdx) => iIdx !== ii ? item : { ...item, checked }),
      }
    ))
  }

  async function uncheckAll() {
    const allItems = groups.flatMap(g => g.items.filter(i => i.checked))
    await Promise.all(allItems.map(i =>
      fetch(`/api/grocery/${weekStart}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemKey: i.key, checked: false }),
      })
    ))
    setGroups(prev => prev.map(g => ({
      ...g,
      items: g.items.map(i => ({ ...i, checked: false })),
    })))
  }

  const total = groups.reduce((n, g) => n + g.items.length, 0)
  const checked = groups.reduce((n, g) => n + g.items.filter(i => i.checked).length, 0)

  return (
    <div className="max-w-md mx-auto px-4 pt-6">
      <div className="flex items-start justify-between mb-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Grocery List</h1>
          <p className="text-sm text-gray-400 mt-0.5">{formatWeekRange(weekStart)}</p>
        </div>
        {checked > 0 && (
          <button
            onClick={uncheckAll}
            className="text-xs text-gray-400 underline mt-1 active:text-gray-600"
          >
            Uncheck all
          </button>
        )}
      </div>

      {total > 0 && (
        <div className="mb-5 space-y-1">
          <div className="flex justify-between text-xs text-gray-400">
            <span>{checked} of {total} items</span>
            <span>{Math.round((checked / total) * 100)}%</span>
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
      ) : groups.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-5xl mb-4">🛒</div>
          <p className="text-gray-500 font-medium">No grocery list yet</p>
          <p className="text-gray-400 text-sm mt-1">Generate a meal plan to populate your list</p>
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-6">
          {groups.map((group, gi) => {
            const meta = CAT_META[group.category] || CAT_META.other
            const catChecked = group.items.filter(i => i.checked).length
            return (
              <div key={group.category} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-50">
                  <span className="text-xl">{meta.icon}</span>
                  <span className="font-bold text-gray-800 text-sm">{meta.label}</span>
                  <span className="text-xs text-gray-400 ml-auto">
                    {catChecked}/{group.items.length}
                  </span>
                </div>
                <div className="divide-y divide-gray-50">
                  {group.items.map((item, ii) => (
                    <label
                      key={item.key}
                      className="flex items-center gap-3 px-4 py-3.5 cursor-pointer active:bg-gray-50"
                    >
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={e => toggle(gi, ii, item.key, e.target.checked)}
                        className="w-5 h-5 rounded accent-green-600 shrink-0 cursor-pointer"
                      />
                      <span className={`text-sm flex-1 capitalize ${item.checked ? 'line-through text-gray-300' : 'text-gray-700'}`}>
                        {item.item}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
