import { useState, useEffect } from 'react'

const TYPE_STYLES = {
  breakfast: 'bg-amber-100 text-amber-700',
  lunch: 'bg-sky-100 text-sky-700',
  dinner: 'bg-violet-100 text-violet-700',
  snack: 'bg-emerald-100 text-emerald-700',
  dessert: 'bg-pink-100 text-pink-700',
}

function Macro({ label, value, unit = '' }) {
  return (
    <div className="text-center">
      <div className="text-xs text-gray-400 mb-0.5">{label}</div>
      <div className="text-sm font-semibold text-gray-700">
        {value != null ? `${value}${unit}` : '—'}
      </div>
    </div>
  )
}

function RecipeCard({ recipe }) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
      <div className="flex items-start justify-between gap-3 mb-3">
        <h3 className="font-semibold text-gray-900 text-sm leading-snug flex-1">{recipe.name}</h3>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {recipe.type && (
            <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium capitalize ${TYPE_STYLES[recipe.type] || 'bg-gray-100 text-gray-500'}`}>
              {recipe.type}
            </span>
          )}
          {recipe.nutritionist_approved && (
            <span className="text-xs text-green-600 font-medium">✓ approved</span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 bg-gray-50 rounded-xl p-2.5">
        <Macro label="kcal" value={recipe.calories} />
        <Macro label="protein" value={recipe.protein} unit="g" />
        <Macro label="carbs" value={recipe.carbs} unit="g" />
        <Macro label="fat" value={recipe.fat} unit="g" />
      </div>
      {recipe.protein_type && (
        <p className="mt-2.5 text-xs text-gray-400">
          Protein type: <span className="text-gray-600 font-medium">{recipe.protein_type}</span>
        </p>
      )}
      {recipe.tags?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {recipe.tags.map(tag => (
            <span key={tag} className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">{tag}</span>
          ))}
        </div>
      )}
    </div>
  )
}

function Spinner() {
  return <div className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
}

export default function Home() {
  const [recipes, setRecipes] = useState([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncMsg, setSyncMsg] = useState(null)
  const [filter, setFilter] = useState('all')

  useEffect(() => {
    fetch('/api/recipes')
      .then(r => r.json())
      .then(data => { setRecipes(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  async function sync() {
    setSyncing(true)
    setSyncMsg(null)
    try {
      const res = await fetch('/api/sync-recipes')
      const data = await res.json()
      if (data.error) throw new Error(data.error)
      setSyncMsg({ ok: true, text: `Synced ${data.synced} recipes from Notion` })
      const r = await fetch('/api/recipes')
      setRecipes(await r.json())
    } catch (err) {
      setSyncMsg({ ok: false, text: err.message })
    } finally {
      setSyncing(false)
    }
  }

  const types = ['all', ...new Set(recipes.map(r => r.type).filter(Boolean).sort())]
  const visible = filter === 'all' ? recipes : recipes.filter(r => r.type === filter)

  return (
    <div className="max-w-md mx-auto px-4 pt-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recipes</h1>
          {!loading && <p className="text-sm text-gray-400 mt-0.5">{recipes.length} total</p>}
        </div>
        <button
          onClick={sync}
          disabled={syncing}
          className="flex items-center gap-2 bg-green-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl disabled:opacity-60 active:scale-95 transition-transform shadow-sm"
        >
          {syncing ? <Spinner /> : (
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          )}
          {syncing ? 'Syncing…' : 'Sync'}
        </button>
      </div>

      {syncMsg && (
        <div className={`mb-4 px-4 py-3 rounded-xl text-sm font-medium ${
          syncMsg.ok ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-700 border border-red-100'
        }`}>
          {syncMsg.ok ? '✓ ' : '✗ '}{syncMsg.text}
        </div>
      )}

      {/* Filter pills */}
      {types.length > 1 && (
        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-2 mb-4">
          {types.map(type => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition-colors ${
                filter === type
                  ? 'bg-green-600 text-white shadow-sm'
                  : 'bg-white text-gray-500 border border-gray-200'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-16">
          <div className="text-5xl mb-4">🥗</div>
          <p className="text-gray-500 font-medium">No recipes yet</p>
          <p className="text-gray-400 text-sm mt-1">Tap Sync to import from Notion</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-6">
          {visible.map(r => <RecipeCard key={r.id} recipe={r} />)}
        </div>
      )}
    </div>
  )
}
