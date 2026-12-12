import { fmt } from '../../lib/nutrition'
import type { Activity, DailyActivity } from '../../lib/types'

const TYPE_ICON: Record<string, string> = {
  lap_swimming: '🏊', open_water_swimming: '🏊', running: '🏃', treadmill_running: '🏃', trail_running: '🏃',
  hiking: '🥾', walking: '🚶', cycling: '🚴', indoor_cycling: '🚴', strength_training: '🏋️', yoga: '🧘',
}

function duration(s: number | null) {
  if (!s) return ''
  const m = Math.round(s / 60)
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`
}

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  return h < 24 ? `${h} h ago` : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

interface Props {
  isToday: boolean
  day: DailyActivity | null
  workouts: Activity[]
  eatenKcal: number
  syncing: boolean
  syncError: string | null
  onSync: () => void
}

/** Energy burned from Garmin, for information: the nutritionist's targets are not adjusted. */
export function BurnedCard({ isToday, day, workouts, eatenKcal, syncing, syncError, onSync }: Props) {
  return (
    <section className="rise rounded-card bg-surface p-5" aria-label="Burned (Garmin)">
      <div className="flex items-baseline justify-between">
        <h2 className="text-body font-semibold">
          Burned{isToday && day ? <span className="text-xs font-normal text-ink-muted"> · so far</span> : null}
        </h2>
        <button onClick={onSync} disabled={syncing} className="text-xs text-accent disabled:text-ink-muted">
          {syncing ? 'Syncing…' : day ? `Garmin · ${ago(day.synced_at)} ↻` : 'Sync Garmin ↻'}
        </button>
      </div>
      {syncError && <p className="mt-1 text-xs text-over">{syncError}</p>}
      {day ? (
        <>
          <div className="tabular mt-2 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-lg font-semibold">{day.total_kcal != null ? fmt(day.total_kcal) : '–'}</p>
              <p className="text-xs text-ink-muted">total kcal</p>
            </div>
            <div>
              <p className="text-lg font-semibold">{day.active_kcal != null ? fmt(day.active_kcal) : '–'}</p>
              <p className="text-xs text-ink-muted">active</p>
            </div>
            <div>
              <p className="text-lg font-semibold">{day.steps != null ? day.steps.toLocaleString('en-GB') : '–'}</p>
              <p className="text-xs text-ink-muted">steps</p>
            </div>
          </div>
          {day.total_kcal != null && (
            <p className="tabular mt-2 text-center text-xs text-ink-muted">
              Eaten {fmt(eatenKcal)} · burned {fmt(day.total_kcal)}
              {isToday ? ' so far' : ''} · {eatenKcal - day.total_kcal >= 0 ? '+' : '−'}
              {fmt(Math.abs(eatenKcal - day.total_kcal))} kcal
            </p>
          )}
        </>
      ) : (
        !syncing && !syncError && <p className="mt-1 text-xs text-ink-muted">No Garmin data for this day.</p>
      )}
      {workouts.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {workouts.map(w => (
            <li key={w.id} className="flex items-center justify-between py-2 text-sm">
              <span className="min-w-0 truncate">
                <span aria-hidden>{TYPE_ICON[w.activity_type ?? ''] ?? '⚡'} </span>
                {w.name}
                <span className="text-xs text-ink-muted"> · {duration(w.duration_s)}</span>
              </span>
              <span className="tabular shrink-0 pl-3 text-xs text-ink-muted">{w.kcal != null ? `${fmt(w.kcal)} kcal` : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
