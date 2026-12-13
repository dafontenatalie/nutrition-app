import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { fetchFrequentFoodIds, fetchLogs, fetchTargetFor } from '../../lib/data'
import { suggestFoods, type FoodPick } from '../../lib/headline'
import { fmt, scalePer100g, sumMacros } from '../../lib/nutrition'
import { MEALS, MEAL_LABELS, type DailyTarget, type Food, type FoodLog, type Meal } from '../../lib/types'

const int = (n: number) => Math.round(n).toLocaleString('en-GB')

/** Round header button: frosted glass with a hairline ring; 44px tap target around a 36px circle. */
const ROUND =
  'flex size-11 items-center justify-center rounded-full before:absolute before:size-9 before:rounded-full before:glass-light before:transition-transform active:before:scale-95 text-ink [&>*]:relative'

// Minimal Web Speech API typing (Chrome/Safari expose it prefixed).
type Recognition = {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onend: (() => void) | null
  onerror: (() => void) | null
  start: () => void
  stop: () => void
}
const SpeechRec = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition

const Icon = {
  close: (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  ),
  caret: (
    <svg viewBox="0 0 6.292 8.8" width="9" height="7" aria-hidden className="-rotate-90">
      <path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" />
    </svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  ),
  barcode: (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16" />
      <path d="M8 9v6M11 9v6M14 9v6M17 9v6" strokeWidth="1.5" />
    </svg>
  ),
  label: (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 3.5h10A1.5 1.5 0 0 1 18.5 5v14A1.5 1.5 0 0 1 17 20.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" />
    </svg>
  ),
  stop: (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  ),
  mic: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
    </svg>
  ),
  send: (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  ),
}

interface Props {
  date: string
  meal: Meal
  onMealChange: (m: Meal) => void
  foods: Food[]
  query: string
  onQuery: (q: string) => void
  /** Enter / send in the composer. */
  onSubmit: () => void
  /** Search results for the typed text (rendered by the caller). */
  results: ReactNode
  onPick: (food: Food) => void
  onQuickLog: (pick: FoodPick) => Promise<void>
  onScanBarcode: () => void
  /** "Add meal" on the empty recommendation card: start a new food. */
  onNewFood: () => void
  /** Present only when label reading is enabled. */
  onLabelPhoto?: () => void
  error: string | null
  onClose: () => void
}

/**
 * Full-screen "add food" for one meal, as in the design: meal chip (opens the meal picker), a
 * recommended-food carousel, "often tracked" chips and a composer at the bottom (type, photo =
 * scan barcode/label, voice, send).
 */
export function AddFoodScreen(p: Props) {
  const [target, setTarget] = useState<DailyTarget | null>(null)
  const [logs, setLogs] = useState<FoodLog[]>([])
  const [frequent, setFrequent] = useState<string[]>([])
  const [picker, setPicker] = useState(false)
  const [photoMenu, setPhotoMenu] = useState(false)
  const [listening, setListening] = useState(false)
  const [logging, setLogging] = useState<string | null>(null)
  const rec = useRef<Recognition | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const cameraBtn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    fetchTargetFor(p.date).then(setTarget).catch(() => setTarget(null))
    fetchLogs(p.date).then(setLogs).catch(() => setLogs([]))
  }, [p.date])
  useEffect(() => {
    fetchFrequentFoodIds(p.meal).then(setFrequent)
  }, [p.meal])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (picker) setPicker(false)
      else if (photoMenu) setPhotoMenu(false)
      else p.onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [picker, photoMenu, p])

  // Tapping anywhere outside the photo menu (and its button) closes it.
  useEffect(() => {
    if (!photoMenu) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menuRef.current?.contains(t) && !cameraBtn.current?.contains(t)) setPhotoMenu(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [photoMenu])

  useEffect(() => () => rec.current?.stop(), [])

  const mealTarget = target?.meals?.[p.meal]?.kcal ?? null
  const eatenInMeal = sumMacros(logs.filter(l => l.meal === p.meal)).kcal
  const budget = mealTarget != null ? mealTarget - eatenInMeal : target ? target.kcal - sumMacros(logs).kcal : 0
  const picks = suggestFoods(p.foods, budget, 3)
  const often = frequent.map(id => p.foods.find(f => f.id === id)).filter((f): f is Food => !!f)
  const mealName = MEAL_LABELS[p.meal]
  const typing = p.query.trim().length > 0

  function voice() {
    if (!SpeechRec) return
    if (listening) return rec.current?.stop()
    const r = new SpeechRec()
    r.lang = navigator.language || 'en-GB'
    r.interimResults = true
    r.onresult = e => p.onQuery(Array.from(e.results).map(x => x[0].transcript).join(' '))
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (typing) p.onSubmit()
  }

  async function quick(pick: FoodPick) {
    setLogging(pick.food.id)
    try {
      await p.onQuickLog(pick)
    } finally {
      setLogging(null)
    }
  }

  const label = p.onLabelPhoto != null
  const square = 'flex size-8 shrink-0 items-center justify-center rounded-chip backdrop-blur-md'

  return (
    <div role="dialog" aria-modal="true" aria-label={`Add food to ${mealName.toLowerCase()}`} className="screen-in fixed inset-0 z-50 overflow-hidden bg-bg">
      {/* lavender glow behind the composer, as in the design */}
      <div
        aria-hidden
        className="pointer-events-none absolute size-[640px] rounded-full"
        style={{ left: 'calc(50% - 320px)', bottom: 'calc(-320px + 70px + env(safe-area-inset-bottom))', background: 'radial-gradient(closest-side, var(--glow), rgb(255 255 255 / 0))' }}
      />

      <div className="relative mx-auto flex h-full max-w-md flex-col pt-safe md:max-w-xl">
        {/* header: meal chip centred, close on the right */}
        <div className="relative flex h-16 shrink-0 items-center justify-center px-4">
          <button
            onClick={() => setPicker(true)}
            aria-haspopup="dialog"
            aria-label={`Meal: ${mealName}. Change meal`}
            className="flex items-center gap-2 rounded-chip glass-light px-3 py-1.5 text-label text-ink"
          >
            {mealName} {Icon.caret}
          </button>
          <button onClick={p.onClose} aria-label="Close" className={`absolute right-2.5 ${ROUND}`}>
            <span>{Icon.close}</span>
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-y-auto">
          {p.error && <p className="mx-6 mt-2 rounded-block border border-status-off p-3 text-label text-status-off">{p.error}</p>}

          {typing ? (
            <div className="px-6 pt-2">{p.results}</div>
          ) : (
            <div className="mt-auto pb-[42px]">
              {/* recommended carousel */}
              {target && (
                <div className="flex snap-x snap-mandatory scroll-px-6 gap-2 overflow-x-auto px-6 pb-2 [scrollbar-width:none]" aria-label="Recommended">
                  {picks.length === 0 ? (
                    <div className="w-full shrink-0 rounded-block border border-accent-on-dark px-6 py-6">
                      <h3 className="text-[28px] leading-8 font-semibold text-ink">We will recommend you a meal here</h3>
                      <p className="mt-2 text-label text-ink-muted">
                        {budget >= 40 ? 'Add a food to your library to start.' : `${mealName} is already at its target.`}
                      </p>
                      <button onClick={p.onNewFood} className="mt-5 flex h-[37px] w-full items-center justify-center gap-1.5 rounded-full bg-lavender text-label text-ink">
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                        Add meal
                      </button>
                    </div>
                  ) : (
                    picks.map(pick => {
                      const m = scalePer100g(pick.food, pick.grams)
                      return (
                        <article key={pick.food.id} className="w-[min(354px,calc(100vw-64px))] shrink-0 snap-start rounded-block bg-ink px-6 py-4 text-white">
                          <div className="flex items-center justify-between gap-2">
                            <span className="tabular text-[12px] leading-4 text-ink-muted-on-dark">{fmt(pick.grams)} g · {int(pick.kcal)} kcal</span>
                            <span className="rounded-chip border border-accent-on-dark px-2.5 py-1 text-[12px] leading-4 tracking-wide text-[#fafaf8] uppercase">Recommended</span>
                          </div>
                          <h3 className="mt-2 line-clamp-2 text-[24px] leading-7 font-medium text-lavender">{pick.food.name}</h3>
                          <p className="mt-1 text-[12px] leading-4 text-[#fafaf8]">
                            Fits the {int(Math.max(0, budget))} kcal left for {mealName.toLowerCase()}
                          </p>
                          <p className="mt-2 text-body text-[#fafaf8]">This portion:</p>
                          <ul className="tabular ml-6 list-disc text-body text-[#fafaf8]">
                            <li>Protein {fmt(m.protein_g)} g</li>
                            <li>Carbs {fmt(m.carbs_g)} g</li>
                            <li>Fat {fmt(m.fat_g)} g</li>
                          </ul>
                          <div className="mt-4 grid grid-cols-2 gap-2">
                            <button onClick={() => p.onPick(pick.food)} className="h-[34px] rounded-button border border-[#fafaf8] text-label text-[#fafaf8]">
                              Change amount
                            </button>
                            <button
                              onClick={() => quick(pick)}
                              disabled={logging != null}
                              className="h-[34px] rounded-button bg-lavender text-label text-ink disabled:opacity-60"
                              aria-label={`Log ${pick.food.name}, ${fmt(pick.grams)} g, to ${mealName}`}
                            >
                              {logging === pick.food.id ? 'Logging…' : 'Yum, I’m ready'}
                            </button>
                          </div>
                        </article>
                      )
                    })
                  )}
                </div>
              )}

              {often.length > 0 && (
                <section className="mt-6" aria-label={`Often tracked for ${mealName.toLowerCase()}`}>
                  <h3 className="px-6 text-[12px] leading-4 font-semibold text-ink">Often tracked for {mealName.toLowerCase()}</h3>
                  <div className="mt-1 flex gap-2 overflow-x-auto px-6 pb-2 [scrollbar-width:none]">
                    {often.map(f => (
                      <button
                        key={f.id}
                        onClick={() => p.onPick(f)}
                        className="h-[72px] w-[172px] shrink-0 rounded-block bg-lavender px-4 text-left text-body leading-5 text-ink"
                      >
                        <span className="line-clamp-2">{f.name}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* composer */}
        <form onSubmit={submit} className="relative shrink-0 px-6 pb-safe">
          {photoMenu && (
            <div ref={menuRef} role="menu" className="absolute bottom-full left-6 mb-2 w-60 overflow-hidden rounded-tile bg-ink py-1 text-white shadow-[0_8px_24px_rgba(8,31,37,0.22)]">
              <button role="menuitem" type="button" onClick={() => { setPhotoMenu(false); p.onScanBarcode() }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-label">
                {Icon.barcode} Scan barcode
              </button>
              {p.onLabelPhoto && (
                <button role="menuitem" type="button" onClick={() => { setPhotoMenu(false); p.onLabelPhoto!() }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-label">
                  {Icon.label} Photo of the label
                </button>
              )}
            </div>
          )}
          <div
            className="mb-4 rounded-block border border-white/70 bg-gradient-to-b from-white/55 to-white/20 px-4 pt-4 pb-4 shadow-[0_8px_32px_rgba(110,100,220,0.14),inset_0_1px_0_rgba(255,255,255,0.9),inset_0_-1px_0_rgba(255,255,255,0.35)] backdrop-blur-xl backdrop-saturate-150"
          >
            <input
              ref={input}
              type="search"
              enterKeyHint="send"
              value={p.query}
              onChange={e => p.onQuery(e.target.value)}
              placeholder={listening ? 'Listening…' : 'Type your meal'}
              aria-label={`What did you have for ${mealName.toLowerCase()}?`}
              className="w-full bg-transparent text-body text-ink outline-none placeholder:text-ink-muted"
            />
            <div className="mt-3 flex items-center gap-2">
              <button
                ref={cameraBtn}
                type="button"
                onClick={() => (label ? setPhotoMenu(o => !o) : p.onScanBarcode())}
                aria-label={label ? 'Scan barcode or label' : 'Scan barcode'}
                aria-expanded={label ? photoMenu : undefined}
                className={`${square} border border-white/80 bg-white/40 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]`}
              >
                {Icon.camera}
              </button>
              <span className="flex-1" />
              {SpeechRec && (
                <button
                  type="button"
                  onClick={voice}
                  aria-label={listening ? 'Stop listening' : 'Say what you ate'}
                  aria-pressed={listening}
                  className={`${square} ${listening ? 'border border-status-off bg-status-off text-white' : 'border border-white/80 bg-white/40 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'}`}
                >
                  {listening ? Icon.stop : Icon.mic}
                </button>
              )}
              <button type="submit" disabled={!typing} aria-label="Find it" className={`${square} bg-ink text-white disabled:opacity-40`}>
                {Icon.send}
              </button>
            </div>
          </div>
        </form>
      </div>

      {picker && <MealPicker meal={p.meal} target={target} onPick={m => { p.onMealChange(m); setPicker(false) }} onClose={() => setPicker(false)} />}
    </div>
  )
}

/** Bottom sheet listing the meals with their calorie target; the current one is checked. */
function MealPicker({ meal, target, onPick, onClose }: { meal: Meal; target: DailyTarget | null; onPick: (m: Meal) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" role="dialog" aria-modal="true" aria-label="Choose meal">
      <button aria-label="Close" onClick={onClose} className="sheet-backdrop absolute inset-0 bg-black/50" />
      <div className="sheet-panel relative w-full max-w-md rounded-t-[32px] bg-bg px-2 pt-4 pb-safe md:max-w-xl">
        <div className="flex justify-end px-2">
          <button onClick={onClose} aria-label="Close" className={`relative ${ROUND} `}>
            <span>{Icon.close}</span>
          </button>
        </div>
        <ul role="radiogroup" aria-label="Meal" className="mt-6 mb-4 divide-y divide-line">
          {MEALS.map(m => {
            const kcal = target?.meals?.[m]?.kcal
            return (
              <li key={m}>
                <button role="radio" aria-checked={m === meal} onClick={() => onPick(m)} className="flex h-[57px] w-full items-center justify-between px-5 text-left">
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-body font-semibold text-ink">{MEAL_LABELS[m]}</span>
                    {kcal != null && <span className="tabular text-label text-ink-muted">{int(kcal)} kcal</span>}
                  </span>
                  <span aria-hidden className="flex size-6 items-center justify-center rounded-full border border-accent-on-dark">
                    <span
                      className={`size-4 rounded-full bg-ink transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${
                        m === meal ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                      }`}
                    />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
