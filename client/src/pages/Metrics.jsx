import { useState, useEffect } from 'react'
import {
  ResponsiveContainer,
  BarChart, Bar, Cell,
  LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
} from 'recharts'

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

function calBarColor(actual) {
  if (!actual) return '#e5e7eb'
  if (Math.abs(actual - 1480) <= 100) return '#4ade80'
  if (actual > 1580) return '#fbbf24'
  return '#93c5fd'
}

const CalTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-100 rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.dataKey} style={{ color: p.fill === '#fb923c' ? '#ea580c' : '#2563eb' }}>
          {p.name}: {p.value} kcal
        </p>
      ))}
    </div>
  )
}

const ProtTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-gray-100 rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-semibold text-gray-700 mb-1">{label}</p>
      {payload.map(p => (
        <p key={p.dataKey} style={{ color: p.stroke }}>
          {p.name}: {p.value}g
        </p>
      ))}
    </div>
  )
}

export default function Metrics() {
  const [weekStart, setWeekStart] = useState(getWeekStart())
  const [data, setData]   = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/metrics/weekly?date=${weekStart}`)
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false) })
      .catch(() => setLoading(false))
  }, [weekStart])

  function shiftWeek(delta) {
    const d = new Date(weekStart + 'T00:00:00')
    d.setDate(d.getDate() + delta * 7)
    setWeekStart(d.toISOString().split('T')[0])
  }

  const s = data?.weekSummary
  const adherenceColor = !s ? 'text-gray-400'
    : s.adherencePercent >= 85 ? 'text-green-600'
    : s.adherencePercent >= 70 ? 'text-amber-500'
    : 'text-red-500'

  const adherenceDiff = s ? s.adherencePercent - s.previousWeekAdherence : 0

  const totalWeeklyCals = s?.totalActualCalories || 0
  const unplannedPct = totalWeeklyCals > 0
    ? Math.round((s.unplannedCalories / totalWeeklyCals) * 100)
    : 0

  return (
    <div className="max-w-md mx-auto px-4 pt-6 pb-28">

      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold text-gray-900">Metrics</h1>
      </div>

      {/* Week nav */}
      <div className="flex items-center justify-between mb-5 bg-white rounded-2xl px-4 py-3 shadow-sm border border-gray-100">
        <button onClick={() => shiftWeek(-1)} className="p-1 text-gray-400 active:text-gray-700 text-xl">‹</button>
        <span className="text-sm font-semibold text-gray-700">{formatWeekRange(weekStart)}</span>
        <button onClick={() => shiftWeek(1)} className="p-1 text-gray-400 active:text-gray-700 text-xl">›</button>
      </div>

      {loading ? (
        <div className="flex justify-center py-24">
          <div className="w-8 h-8 border-2 border-green-100 border-t-green-600 rounded-full animate-spin" />
        </div>
      ) : !data ? (
        <p className="text-center text-gray-400 py-16">No data available.</p>
      ) : (
        <div className="space-y-4">

          {/* Row 1: Adherence + Unplanned side by side */}
          <div className="grid grid-cols-2 gap-3">

            {/* Adherence card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Adherence</p>
              <p className={`text-4xl font-bold leading-none ${adherenceColor}`}>
                {s.adherencePercent}%
              </p>
              <p className="text-xs text-gray-400 mt-2 leading-snug">
                {s.mealsOnPlan} of {s.totalMeals} planned
              </p>
              {s.confirmedCount > 0 && (
                <p className="text-xs font-semibold text-green-600 mt-1.5">
                  ✓ {s.confirmedCount} confirmed ({s.confirmationPercent}% eaten)
                </p>
              )}
              {s.previousWeekAdherence > 0 && (
                <p className={`text-xs font-semibold mt-2 ${adherenceDiff >= 0 ? 'text-green-500' : 'text-red-400'}`}>
                  {adherenceDiff >= 0 ? '↑' : '↓'} {Math.abs(adherenceDiff)}% vs last week
                </p>
              )}
            </div>

            {/* Unplanned meals card */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Unplanned</p>
              <p className="text-4xl font-bold leading-none text-orange-500">
                {s.unplannedCount}
              </p>
              <p className="text-xs text-gray-400 mt-2">{s.unplannedCalories} kcal extra</p>

              {s.topUnplannedMeals.length > 0 && (
                <div className="mt-3 space-y-1">
                  {s.topUnplannedMeals.map((m, i) => (
                    <p key={i} className="text-xs text-gray-500 truncate">
                      {m.name}{m.count > 1 ? ` (${m.count}×)` : ''}
                    </p>
                  ))}
                </div>
              )}

              {s.unplannedCalories > 0 && (
                <div className="mt-3">
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-orange-400 rounded-full"
                      style={{ width: `${Math.min(100, unplannedPct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{unplannedPct}% of intake</p>
                </div>
              )}
            </div>
          </div>

          {/* Calories bar chart */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
            <p className="text-sm font-semibold text-gray-700 mb-4">Daily Calories</p>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={data.days} margin={{ top: 4, right: 4, left: -20, bottom: 0 }} barCategoryGap="20%">
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} domain={[0, 2000]} />
                <Tooltip content={<CalTooltip />} />
                <ReferenceLine y={1480} stroke="#f97316" strokeDasharray="4 3" strokeWidth={1.5} />
                <Bar dataKey="plannedCalories" stackId="a" name="Planned" maxBarSize={32}>
                  {data.days.map((entry, i) => (
                    <Cell key={i} fill={calBarColor(entry.actualCalories)} fillOpacity={0.5} />
                  ))}
                </Bar>
                <Bar dataKey="unplannedCalories" stackId="a" name="Unplanned" maxBarSize={32} radius={[4, 4, 0, 0]} fill="#fb923c" fillOpacity={0.85} />
              </BarChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-4 mt-2">
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-blue-300 opacity-80" />
                <span className="text-xs text-gray-400">Planned</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-orange-400" />
                <span className="text-xs text-gray-400">Unplanned</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 border-t border-dashed border-orange-400" />
                <span className="text-xs text-gray-400">Target</span>
              </div>
            </div>
          </div>

          {/* Protein line chart */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
            <p className="text-sm font-semibold text-gray-700 mb-4">Daily Protein</p>
            <ResponsiveContainer width="100%" height={180}>
              <LineChart data={data.days} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} domain={[0, 150]} />
                <Tooltip content={<ProtTooltip />} />
                <ReferenceLine y={108} stroke="#6366f1" strokeDasharray="4 3" strokeWidth={1.5} />
                <Line
                  type="monotone"
                  dataKey="plannedProtein"
                  name="Planned"
                  stroke="#93c5fd"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={{ r: 4, fill: '#93c5fd', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="actualProtein"
                  name="Actual"
                  stroke="#22c55e"
                  strokeWidth={2}
                  dot={{ r: 4, fill: '#22c55e', strokeWidth: 0 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
            <div className="flex items-center gap-4 mt-2">
              <div className="flex items-center gap-1.5">
                <span className="w-5 border-t-2 border-dashed border-blue-300" />
                <span className="text-xs text-gray-400">Planned</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 border-t-2 border-green-500" />
                <span className="text-xs text-gray-400">Actual</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-5 border-t border-dashed border-indigo-400" />
                <span className="text-xs text-gray-400">108g target</span>
              </div>
            </div>
          </div>

        </div>
      )}
    </div>
  )
}
