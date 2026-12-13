import { useId, useLayoutEffect, useRef, useState } from 'react'
import { todayISO } from '../../lib/dates'
import type { DayTotal } from '../../lib/data'

const LETTER = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const int = (n: number) => Math.round(n).toLocaleString('en-GB')
const short = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('en-GB', { maximumFractionDigits: 1 })}k` : String(n))
const dayName = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', opts)

interface Props {
  days: DayTotal[]
  /** Garmin total burned per date; days without data are absent. */
  burned?: Record<string, number>
  /** Highlighted day (defaults to today). */
  selected?: string
  onPickDay?: (date: string) => void
}

const PAD_TOP = 12
const PAD_BOTTOM = 4
/** Room on the left for the value labels; the day columns start after it. */
const AXIS = 34

type Pt = { i: number; x: number; y: number; v: number }

/** Contiguous runs of points (a missing day breaks the line). */
const runsOf = (pts: (Pt | null)[]) =>
  pts.reduce<Pt[][]>((acc, p) => {
    if (!p) acc.push([])
    else (acc[acc.length - 1] ?? acc[acc.push([]) - 1]).push(p)
    return acc
  }, [[]]).filter(r => r.length > 0)

/** Smooth curve through points without overshoot (monotone cubic, Fritsch–Carlson). */
function smooth(run: Pt[]): string {
  if (run.length === 1) return `M${run[0].x} ${run[0].y}`
  const n = run.length
  const dx = run.slice(1).map((p, k) => p.x - run[k].x)
  const m = run.slice(1).map((p, k) => (p.y - run[k].y) / dx[k])
  const t = run.map((_, k) => (k === 0 ? m[0] : k === n - 1 ? m[n - 2] : m[k - 1] * m[k] <= 0 ? 0 : (m[k - 1] + m[k]) / 2))
  for (let k = 0; k < n - 1; k++) {
    if (m[k] === 0) { t[k] = t[k + 1] = 0; continue }
    const a = t[k] / m[k], b = t[k + 1] / m[k], s = a * a + b * b
    if (s > 9) { const r = 3 / Math.sqrt(s); t[k] = r * a * m[k]; t[k + 1] = r * b * m[k] }
  }
  let d = `M${run[0].x} ${run[0].y}`
  for (let k = 0; k < n - 1; k++) {
    const h = dx[k] / 3
    d += `C${run[k].x + h} ${run[k].y + t[k] * h} ${run[k + 1].x - h} ${run[k + 1].y - t[k + 1] * h} ${run[k + 1].x} ${run[k + 1].y}`
  }
  return d
}

/**
 * Calories eaten (green) and burned per Garmin (indigo), Mon–Sun, as smooth lines with a soft fade,
 * plus the food target as a quiet dashed reference. Days with nothing logged / no Garmin data are gaps.
 * Hover/focus shows both numbers; tap opens the day.
 */
export function WeekBlock({ days, burned = {}, selected = todayISO(), onPickDay }: Props) {
  const uid = useId().replace(/:/g, '')
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [active, setActive] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const today = todayISO()
  const target = days.find(d => d.target)?.target?.kcal ?? null
  const eatenOf = (d: DayTotal) => (d.date <= today && d.eaten.kcal > 0 ? d.eaten.kcal : null)
  const burnedOf = (d: DayTotal) => (d.date <= today && burned[d.date] != null ? burned[d.date] : null)
  const hasEaten = days.some(d => eatenOf(d) != null)
  const hasBurned = days.some(d => burnedOf(d) != null)

  const peak = Math.max(target ?? 0, ...days.map(d => Math.max(eatenOf(d) ?? 0, burnedOf(d) ?? 0)), 500)
  const step = peak > 1500 ? 1000 : 500
  const top = Math.ceil((peak * 1.08) / step) * step
  const ticks = Array.from({ length: top / step + 1 }, (_, k) => k * step)

  const { w, h } = size
  const x = (i: number) => AXIS + ((i + 0.5) * (w - AXIS)) / 7
  const y = (kcal: number) => PAD_TOP + (1 - kcal / top) * (h - PAD_TOP - PAD_BOTTOM)
  const pt = (i: number, v: number | null): Pt | null => (v == null ? null : { i, x: x(i), y: y(v), v })
  const eaten = days.map((d, i) => pt(i, eatenOf(d)))
  const burn = days.map((d, i) => pt(i, burnedOf(d)))
  const act = active != null ? days[active] : null

  const series = [
    { key: 'burned', pts: burn, color: 'var(--chart-burned)', show: hasBurned },
    { key: 'eaten', pts: eaten, color: 'var(--chart-eaten)', show: hasEaten },
  ]

  // End-of-line value chips, nudged apart when they would touch.
  const lastE = [...eaten].reverse().find(Boolean) ?? null
  const lastB = [...burn].reverse().find(Boolean) ?? null
  let yE = lastE?.y ?? 0
  let yB = lastB?.y ?? 0
  if (lastE && lastB && Math.abs(yE - yB) < 24) {
    const mid = (yE + yB) / 2
    ;[yE, yB] = yE <= yB ? [mid - 12, mid + 12] : [mid + 12, mid - 12]
  }

  return (
    <section aria-label="Calories eaten and burned by day" className="rise px-5 md:px-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-label">
        {([['Eaten', 'bg-chart-eaten', hasEaten, 'nothing logged'], ['Burned', 'bg-chart-burned', hasBurned, 'no Garmin data']] as const).map(([name, dot, on, empty]) => (
          <span
            key={name}
            className={`flex items-center gap-1.5 ${on ? 'text-ink' : 'text-ink-muted'}`}
          >
            <span className={`size-2 rounded-full ${on ? dot : 'bg-line'}`} /> {name}
            {!on && <span className="sr-only">: {empty} this week</span>}
          </span>
        ))}
      </div>

      <div ref={ref} className="relative h-[180px] md:h-[240px]">
        {w > 0 && (
          <svg aria-hidden width={w} height={h} className="absolute inset-0 overflow-visible">
            <defs>
              {series.map(s => (
                <linearGradient key={s.key} id={`${uid}-${s.key}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={s.color} stopOpacity={0.11} />
                  <stop offset="1" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              ))}
            </defs>

            {/* recessive grid with small value labels on the left */}
            {ticks.map(t => (
              <g key={t}>
                <line x1={AXIS} x2={w} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} strokeOpacity={t === 0 ? 1 : 0.6} />
                {!(target && Math.abs(y(t) - y(target)) < 12) && <text x={0} y={y(t) + 4} className="fill-ink-muted text-[10px] tabular">{short(t)}</text>}
              </g>
            ))}
            {target && (
              <text x={0} y={y(target) + 4} className="fill-ink text-[10px] font-medium tabular">
                {int(target)}
              </text>
            )}
            {target && <line x1={AXIS} x2={w} y1={y(target)} y2={y(target)} className="stroke-ink-muted" strokeOpacity={0.55} strokeWidth={1} strokeDasharray="2 4" strokeLinecap="round" />}
            {active != null && <line x1={x(active)} x2={x(active)} y1={PAD_TOP - 4} y2={y(0)} className="stroke-ink" strokeOpacity={0.12} strokeWidth={1} />}

            {series.filter(s => s.show).map(s =>
              runsOf(s.pts).map((run, k) => {
                const d = smooth(run)
                const area = run.length > 1 ? `${d}L${run[run.length - 1].x} ${y(0)}L${run[0].x} ${y(0)}Z` : null
                return (
                  <g key={`${s.key}${k}`}>
                    {area && <path d={area} fill={`url(#${uid}-${s.key})`} />}
                    <path d={d} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
                    {run.length === 1 && <circle cx={run[0].x} cy={run[0].y} r={3} fill={s.color} />}
                  </g>
                )
              }),
            )}

            {/* dots only where they matter: the hovered day and the latest point */}
            {series.filter(s => s.show).map(s =>
              s.pts.map(p =>
                p && (p.i === active || p === (s.key === 'eaten' ? lastE : lastB)) ? (
                  <circle key={`${s.key}d${p.i}`} cx={p.x} cy={p.y} r={p.i === active ? 5.5 : 4.5} fill={s.color} className="stroke-bg" strokeWidth={2.5} />
                ) : null,
              ),
            )}
          </svg>
        )}

        {/* value chips at the end of each line (text in ink; the dot carries the series colour) */}
        {w > 0 && active == null &&
          ([[lastE, yE, 'bg-chart-eaten', 'Eaten'], [lastB, yB, 'bg-chart-burned', 'Burned']] as const).map(
            ([p, ly, dot, name]) =>
              p && (
                <span
                  key={name}
                  aria-hidden
                  className="tabular pointer-events-none absolute flex -translate-y-1/2 items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-ink shadow-[0_1px_3px_rgba(8,31,37,0.12)]"
                  style={p.i < 6 ? { left: p.x + 10, top: ly } : { right: w - p.x + 10, top: ly }}
                >
                  <span className={`size-1.5 rounded-full ${dot}`} />
                  {int(p.v)}
                </span>
              ),
          )}

        {act && active != null && act.date <= today && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-tile bg-ink/95 px-3 py-2 text-white shadow-[0_8px_24px_rgba(8,31,37,0.22)] backdrop-blur"
            style={{ left: Math.min(Math.max(x(active), 76), w - 76) }}
          >
            <p className="text-[11px] leading-4 text-ink-muted-on-dark">{dayName(act.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
            <p className="tabular mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-label">
              <span className="size-2 rounded-full bg-chart-eaten" /> Eaten {eatenOf(act) != null ? int(eatenOf(act)!) : '–'}
            </p>
            <p className="tabular flex items-center gap-1.5 whitespace-nowrap text-label">
              <span className="size-2 rounded-full bg-chart-burned" /> Burned {burnedOf(act) != null ? int(burnedOf(act)!) : '–'}
            </p>
          </div>
        )}

        {/* one hit area per day (full column height) */}
        <div className="absolute inset-y-0 right-0 left-[34px] grid grid-cols-7" onMouseLeave={() => setActive(null)}>
          {days.map((d, i) => (
            <button
              key={d.date}
              onClick={() => onPickDay?.(d.date)}
              disabled={!onPickDay || d.date > today}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              aria-label={`${dayName(d.date, { weekday: 'long' })}: eaten ${int(d.eaten.kcal)}${d.target ? ` of ${int(d.target.kcal)}` : ''} kcal${
                burned[d.date] != null ? `, burned ${int(burned[d.date])} kcal` : ''
              }`}
              aria-current={d.date === selected ? 'date' : undefined}
              className="h-full rounded-tile outline-offset-2"
            />
          ))}
        </div>
      </div>

      <div aria-hidden className="mt-3 grid grid-cols-7 pl-[34px] text-center">
        {days.map((d, i) => (
          <span key={d.date} className="flex justify-center">
            <span className={`flex size-7 items-center justify-center rounded-full text-label ${d.date === selected ? 'bg-ink text-white' : 'text-ink-muted'}`}>
              {LETTER[i]}
            </span>
          </span>
        ))}
      </div>
    </section>
  )
}
