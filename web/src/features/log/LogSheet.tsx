import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { Segmented } from '../../components/ui/Segmented'
import { RecipeFields, useRecipeDraft } from '../library/RecipeFields'
import { FIELD_BOX, FIELD_INPUT, FIELD_LABEL, NumberField } from '../../components/ui/NumberField'
import { createLog, deleteLog, errorMessage, saveRecipe, sameName, updateLog, type FoodOrigin } from '../../lib/data'
import { extractFromPhoto, extractFromUrl, resizeImage, uploadLabelPhoto } from '../../lib/extract'
import { detectInImage } from '../../lib/barcode'
import { lookupBarcode, offBrand, offName, offToExtraction, searchProducts, type OffProduct } from '../../lib/off'
import { BarcodeScanner } from './BarcodeScanner'
import { LabelCamera } from './LabelCamera'
import { AddFoodScreen } from './AddFoodScreen'
import { searchGeneric, type GenericFood } from '../../lib/generic'
import type { FoodPick } from '../../lib/headline'
import { fmt, kcalFromMacros, kcalOf, parseNumber, per100FromExtraction, scalePer100g } from '../../lib/nutrition'
import { MEALS, MEAL_LABELS, type Extraction, type Food, type FoodLog, type Meal, type Per100g } from '../../lib/types'

type Props =
  | { mode: 'add'; date: string; meal: Meal; foods: Food[]; onClose: () => void; onSaved: () => void; /** Open straight on this food's form (e.g. the Today suggestion). */ food?: Food }
  | { mode: 'edit'; log: FoodLog; foods: Food[]; onClose: () => void; onSaved: () => void }

type Step = 'search' | 'scan' | 'label' | 'reading' | 'form'

/** Label-photo and link reading use the paid Claude API, so they are off unless explicitly enabled. */
const AI_IMPORT = import.meta.env.VITE_ENABLE_AI_IMPORT === 'true'

/** Accent- and case-insensitive, so "salmon" finds "Salmón". */
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

/** A pasted product/recipe page: starts with http(s):// or www. and has no spaces. */
const asUrl = (q: string): string | null => {
  const t = q.trim()
  if (/^https?:\/\/\S+$/i.test(t)) return t
  return /^www\.\S+\.\S+$/i.test(t) ? `https://${t}` : null
}

/** Closest names first (exact, starts with, contains), then Open Food Facts' own order; at most 10. */
function rankHits(products: OffProduct[], query: string): OffProduct[] {
  const q = norm(query)
  const score = (p: OffProduct) => {
    const n = norm(offName(p))
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3
  }
  const seen = new Set<string>()
  return products
    .map((p, i) => ({ p, i, s: score(p) }))
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .map(x => x.p)
    .filter(p => {
      // the same product is often listed several times: keep one per name + brand + calories
      const key = `${norm(offName(p))}|${norm(offBrand(p) ?? '')}|${Math.round(per100FromExtraction(offToExtraction(p)).per100?.kcal_100g ?? -1)}`
      return seen.has(key) ? false : (seen.add(key), true)
    })
    .slice(0, 10)
}

const str = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n))

interface Imported {
  extraction: Extraction
  origin: FoodOrigin
  truncated: boolean
}

export function LogSheet(props: Props) {
  const editing = props.mode === 'edit' ? props.log : null
  const [step, setStep] = useState<Step>(editing ? 'form' : 'search')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Food | null>(null)
  const [imported, setImported] = useState<Imported | null>(null)
  const [servingGrams, setServingGrams] = useState('')
  const [meal, setMeal] = useState<Meal>(editing ? editing.meal : props.mode === 'add' ? props.meal : 'breakfast')
  const [form, setForm] = useState({
    name: editing?.label ?? '',
    kcal: str(editing?.kcal_100g),
    protein: str(editing?.protein_100g),
    carbs: str(editing?.carbs_100g),
    fat: str(editing?.fat_100g),
    grams: str(editing?.grams),
  })
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [readingText, setReadingText] = useState('Reading the nutrition info…')
  const [offResults, setOffResults] = useState<{ query: string; products: OffProduct[] } | null>(null)
  const [offLoading, setOffLoading] = useState(false)
  const [generic, setGeneric] = useState<{ query: string; items: GenericFood[] } | null>(null)
  const [genericError, setGenericError] = useState<{ query: string; message: string } | null>(null)
  const [prefilled, setPrefilled] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkText, setLinkText] = useState('')
  // New food can also be a recipe: ingredients from the saved products, then logged in one go.
  const [kind, setKind] = useState<'product' | 'recipe'>('product')
  const [recipeGrams, setRecipeGrams] = useState('')
  const products = useMemo(() => props.foods.filter(f => f.kind === 'product'), [props.foods])
  const draft = useRecipeDraft(products)
  const [offFailed, setOffFailed] = useState<{ query: string; message: string } | null>(null)

  // Search Open Food Facts automatically while typing (debounced, cached, never for pasted links).
  const searchCache = useRef(new Map<string, OffProduct[]>())
  const genericCache = useRef(new Map<string, GenericFood[]>())
  useEffect(() => {
    const q = query.trim()
    if (step !== 'search' || q.length < 3 || asUrl(q)) return
    const cached = searchCache.current.get(q)
    const cachedGeneric = genericCache.current.get(q)
    if (cachedGeneric) setGeneric({ query: q, items: cachedGeneric })
    if (cached) setOffResults({ query: q, products: cached })
    if (cached && cachedGeneric) return
    let cancelled = false
    // Plain foods (USDA, fast) don't wait for Open Food Facts (slow); a failure here is silent.
    if (!cachedGeneric) {
      searchGeneric(q)
        .then(items => {
          genericCache.current.set(q, items)
          if (!cancelled) setGeneric({ query: q, items })
        })
        .catch(e => !cancelled && setGenericError({ query: q, message: errorMessage(e) }))
    }
    if (cached) return
    const t = window.setTimeout(async () => {
      setOffLoading(true)
      setOffFailed(null)
      try {
        // Open Food Facts is a free public service and is sometimes slow: try twice before giving up.
        const products = rankHits(await searchProducts(q).catch(() => searchProducts(q)), q)
        searchCache.current.set(q, products)
        if (!cancelled) setOffResults({ query: q, products })
      } catch (e) {
        if (!cancelled) setOffFailed({ query: q, message: errorMessage(e) })
      } finally {
        if (!cancelled) setOffLoading(false)
      }
    }, 600)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [query, step])

  const results = useMemo(() => {
    const q = norm(query)
    const list = q ? props.foods.filter(f => norm(`${f.name} ${f.brand ?? ''}`).includes(q)) : props.foods
    return list.slice(0, 30)
  }, [query, props.foods])

  function pick(f: Food) {
    setPrefilled(false)
    setPicked(f)
    setImported(null)
    setNotice(null)
    setForm({
      name: f.name,
      kcal: str(f.kcal_100g),
      protein: str(f.protein_100g),
      carbs: str(f.carbs_100g),
      fat: str(f.fat_100g),
      grams: str(f.default_grams ?? 100),
    })
    setStep('form')
  }

  const preset = props.mode === 'add' ? props.food : undefined
  useEffect(() => {
    if (preset) pick(preset)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** A plain food from the USDA list: fill in the per-100 g values; you only add how much you ate. */
  function pickGeneric(g: GenericFood) {
    setPicked(null)
    setImported(null)
    setPrefilled(true)
    setNotice('Typical values from the USDA food database. Check them, then enter how much you ate.')
    setForm({ name: g.name, kcal: str(g.kcal_100g), protein: str(g.protein_100g), carbs: str(g.carbs_100g), fat: str(g.fat_100g), grams: '' })
    setStep('form')
  }

  function startNew() {
    setPrefilled(false)
    setPicked(null)
    setImported(null)
    setNotice(null)
    setForm({ name: query.trim(), kcal: '', protein: '', carbs: '', fat: '', grams: '' })
    setStep('form')
  }

  /** Fill the form from what Claude read; the per-100 g maths happens in code (per100FromExtraction). */
  function applyImport(ex: Extraction, origin: Omit<FoodOrigin, 'brand' | 'extras'>, truncated = false) {
    const converted = per100FromExtraction(ex)
    setPicked(null)
    setNotice(null)
    setImported({ extraction: ex, origin: { ...origin, brand: ex.brand, extras: converted.extras }, truncated })
    setServingGrams('')
    setForm({
      name: ex.name ?? '',
      kcal: str(converted.per100?.kcal_100g),
      protein: str(converted.per100?.protein_100g),
      carbs: str(converted.per100?.carbs_100g),
      fat: str(converted.per100?.fat_100g),
      grams: str(ex.serving_size_g),
    })
    setStep('form')
  }

  function onServingGrams(v: string) {
    setServingGrams(v)
    if (!imported) return
    const g = parseNumber(v)
    if (!Number.isFinite(g) || g <= 0) return
    const converted = per100FromExtraction(imported.extraction, g)
    setImported(i => (i ? { ...i, origin: { ...i.origin, extras: converted.extras } } : i))
    setForm(f => ({
      ...f,
      kcal: str(converted.per100?.kcal_100g),
      protein: str(converted.per100?.protein_100g),
      carbs: str(converted.per100?.carbs_100g),
      fat: str(converted.per100?.fat_100g),
      grams: f.grams || v,
    }))
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return
    setError(null)
    setReadingText('Checking for a barcode…')
    setStep('reading')
    try {
      // Open Food Facts first: if the photo shows a barcode we know, no AI call is needed.
      const code = await detectInImage(file).catch(() => null)
      if (code) {
        const saved = props.foods.find(f => f.barcode === code)
        if (saved) return pick(saved)
        const product = await lookupBarcode(code).catch(() => null)
        const ex = product ? offToExtraction(product) : null
        if (ex?.found) return applyImport(ex, { kind: 'open_food_facts', via: 'barcode', barcode: code })
      }
      setReadingText('Reading the label…')
      const path = await uploadLabelPhoto(await resizeImage(file))
      const result = await extractFromPhoto(path)
      if (result.source === 'open_food_facts') return applyImport(offToExtraction(result.product), { kind: 'open_food_facts', barcode: result.barcode })
      if (!result.extraction.found) throw new Error('No nutrition table found in that photo. Try a closer, straight-on shot.')
      applyImport(result.extraction, { kind: 'label_photo', labelImagePath: path, barcode: code }, result.truncated)
    } catch (e) {
      setError(errorMessage(e))
      setStep('search')
    }
  }

  /** A link typed or pasted into the composer: read its nutrition info (the values are checked before saving). */
  async function readLink(url: string) {
    setError(null)
    setReadingText('Reading the nutrition info…')
    setStep('reading')
    try {
      const result = await extractFromUrl(url)
      if (result.source === 'open_food_facts') {
        const saved = props.foods.find(f => f.barcode === result.barcode)
        if (saved) return pick(saved)
        return applyImport(offToExtraction(result.product), { kind: 'open_food_facts', barcode: result.barcode, sourceUrl: url })
      }
      if (!result.extraction.found) throw new Error('No nutrition information found on that page.')
      applyImport(result.extraction, { kind: 'url', sourceUrl: result.sourceUrl ?? url }, result.truncated)
    } catch (e) {
      setError(errorMessage(e))
      setStep('search')
    }
  }

  /** Barcode: your saved foods first (no network), then Open Food Facts, else enter it by hand. */
  async function onBarcode(code: string) {
    setError(null)
    const saved = props.foods.find(f => f.barcode === code)
    if (saved) return pick(saved)
    setReadingText('Looking up the barcode…')
    setStep('reading')
    try {
      const product = await lookupBarcode(code)
      const ex = product ? offToExtraction(product) : null
      if (product && ex?.found) {
        applyImport(ex, { kind: 'open_food_facts', via: 'barcode', barcode: code })
        return
      }
      // Unknown or no nutrition data: enter it from the pack; the barcode is saved so the next scan finds it.
      setPicked(null)
      setImported({ extraction: { ...(ex ?? offToExtraction({ code })), found: false }, origin: { kind: 'manual', via: 'barcode', barcode: code, brand: ex?.brand ?? null }, truncated: false })
      setForm({ name: ex?.name ?? '', kcal: '', protein: '', carbs: '', fat: '', grams: '' })
      setNotice(
        product
          ? 'Open Food Facts knows this product but has no nutrition values for it. Enter them from the pack; next time this barcode will find it.'
          : 'This barcode isn’t in Open Food Facts. Enter the values from the pack; next time this barcode will find it.',
      )
      setStep('form')
    } catch (e) {
      setError(errorMessage(e))
      setStep('search')
    }
  }

  async function onSearchOff() {
    const q = query.trim()
    if (q.length < 2) return
    setError(null)
    setOffFailed(null)
    setOffLoading(true)
    try {
      const products = rankHits(await searchProducts(q), q)
      searchCache.current.set(q, products)
      setOffResults({ query: q, products })
    } catch (e) {
      setOffFailed({ query: q, message: errorMessage(e) })
    } finally {
      setOffLoading(false)
    }
  }

  function pickOff(p: OffProduct) {
    const saved = props.foods.find(f => f.barcode === p.code)
    if (saved) return pick(saved)
    applyImport(offToExtraction(p), { kind: 'open_food_facts', via: 'search', barcode: /^[0-9]{6,14}$/.test(p.code) ? p.code : null })
  }

  const per100: Per100g = {
    kcal_100g: parseNumber(form.kcal),
    protein_100g: parseNumber(form.protein),
    carbs_100g: parseNumber(form.carbs),
    fat_100g: parseNumber(form.fat),
  }
  const grams = parseNumber(form.grams)
  const per100Valid =
    Object.values(per100).every(n => Number.isFinite(n) && n >= 0) &&
    per100.kcal_100g <= 1000 &&
    per100.protein_100g <= 100 &&
    per100.carbs_100g <= 100 &&
    per100.fat_100g <= 100
  const valid = form.name.trim().length > 0 && per100Valid && Number.isFinite(grams) && grams > 0
  const preview = valid ? scalePer100g(per100, grams) : null
  const labelMismatch =
    per100Valid && per100.kcal_100g > 0 && Math.abs(kcalFromMacros(per100) - per100.kcal_100g) > Math.max(25, per100.kcal_100g * 0.2)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) {
      setError(
        !form.name.trim()
          ? 'Give the food a name.'
          : !Object.values(per100).every(n => Number.isFinite(n))
            ? 'Fill in calories, protein, carbs and fat per 100 g.'
            : !per100Valid
              ? 'Check the per 100 g values: they look too high.'
              : 'Enter how much you ate, in grams.',
      )
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        await updateLog(editing.id, { meal, name: form.name, grams, per100 })
      } else if (props.mode === 'add') {
        // A picked food whose name was edited becomes a new food.
        const food = picked && sameName(picked.name, form.name) ? picked : null
        await createLog({ date: props.date, meal, name: form.name, grams, per100, food, origin: imported?.origin }, props.foods)
      }
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  async function submitRecipe(e: FormEvent) {
    e.preventDefault()
    if (props.mode !== 'add') return
    const problem = draft.problem()
    if (problem) return setError(problem)
    const grams = parseNumber(recipeGrams)
    if (!(grams > 0)) return setError('Enter how much you ate, in grams.')
    setBusy(true)
    setError(null)
    try {
      const input = draft.input()
      const food = await saveRecipe(null, input)
      await createLog({ date: props.date, meal, name: input.name.trim(), grams, per100: input.per100, food }, props.foods)
      props.onSaved()
    } catch (e) {
      setError((e as { code?: string })?.code === '23505' ? 'You already have a food with this name.' : errorMessage(e))
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing) return
    setBusy(true)
    try {
      await deleteLog(editing.id)
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  const addTitle = `Add to ${MEAL_LABELS[meal].toLowerCase()}`
  /** Closing a step of adding a food goes back to the Add food screen; closing that (or an edit) leaves. */
  const closeStep = props.mode === 'add' && !props.food ? () => { setError(null); setStep('search') } : props.onClose

  if (step === 'reading') {
    return (
      <Sheet title={addTitle} onClose={closeStep}>
        <div className="flex flex-col items-center py-12 text-center" role="status">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" />
          <p className="mt-4 text-sm font-medium">{readingText}</p>
        </div>
      </Sheet>
    )
  }

  if (step === 'scan') {
    return (
      <Sheet title="Scan barcode" onClose={closeStep}>
        <BarcodeScanner onDetected={onBarcode} onBack={() => setStep('search')} />
      </Sheet>
    )
  }

  if (step === 'label') {
    return (
      <Sheet title="Photo of the label" onClose={closeStep}>
        <LabelCamera onPhoto={onPhoto} onBack={() => setStep('search')} />
      </Sheet>
    )
  }

  /** "Yum, I'm ready": log a suggestion straight away at its usual portion. */
  async function quickLog(pick: FoodPick) {
    if (props.mode !== 'add') return
    setError(null)
    try {
      await createLog({ date: props.date, meal, name: pick.food.name, grams: pick.grams, per100: pick.food, food: pick.food }, props.foods)
      props.onSaved()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  /** Send in the composer: an exact saved match opens it; otherwise look it up in Open Food Facts. */
  function onSubmitText() {
    const url = AI_IMPORT ? asUrl(query) : null
    if (url) return readLink(url)
    const q = norm(query)
    const exact = props.foods.find(f => norm(f.name) === q)
    if (exact) return pick(exact)
    if (results.length === 1) return pick(results[0])
    onSearchOff()
  }

  if (step === 'search') {
    const q = query.trim()
    const url = AI_IMPORT ? asUrl(query) : null
    const list = url ? (
      <div className="rounded-block border border-accent-on-dark p-5">
        <p className="text-label text-ink-muted">Link detected</p>
        <p className="mt-1 truncate text-body text-ink">{url.replace(/^https?:\/\//, '')}</p>
        <button onClick={() => readLink(url)} className="mt-4 h-[37px] w-full rounded-full bg-lavender text-label text-ink">
          Read nutrition info
        </button>
        <p className="mt-2 text-[11px] text-ink-muted">You’ll check the values before anything is saved.</p>
      </div>
    ) : (
      <>
        {results.length > 0 && (
          <>
            <h3 className="mb-1 text-[12px] leading-4 font-semibold text-ink">Your foods</h3>
            <ul className="divide-y divide-line">
              {results.map(f => (
                <li key={f.id}>
                  <button onClick={() => pick(f)} className="flex w-full items-center justify-between py-3 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-body text-ink">{f.name}</span>
                      {f.brand && <span className="block text-label text-ink-muted">{f.brand}</span>}
                    </span>
                    <span className="tabular shrink-0 pl-3 text-label text-ink-muted">{fmt(f.kcal_100g)} kcal/100 g</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {genericError?.query === q && generic?.query !== q && (
          <p className="mt-4 text-label text-ink-muted">Common foods unavailable: {genericError.message}</p>
        )}
        {generic?.query === q && generic.items.length > 0 && (
          <>
            <h3 className="mt-6 mb-1 text-[12px] leading-4 font-semibold text-ink">Common foods</h3>
            <ul className="divide-y divide-line">
              {generic.items.slice(0, 6).map(g => (
                <li key={g.id}>
                  <button onClick={() => pickGeneric(g)} className="flex w-full items-center justify-between py-3 text-left">
                    <span className="min-w-0 truncate pr-3 text-body text-ink">{g.name}</span>
                    <span className="tabular shrink-0 text-label text-ink-muted">{fmt(g.kcal_100g)} kcal/100 g</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11px] text-ink-muted">Typical values from USDA FoodData Central.</p>
          </>
        )}
        {q.length >= 2 && offResults?.query !== q && (
          offFailed?.query === q && !offLoading ? (
            <div className="mt-4 rounded-block border border-status-off p-4">
              <p className="text-label text-status-off">{offFailed.message}</p>
              <button onClick={onSearchOff} className="mt-3 h-[37px] w-full rounded-full bg-lavender text-label text-ink">
                Try again
              </button>
            </div>
          ) : offLoading || q.length >= 3 ? (
            <p role="status" className="mt-4 flex items-center gap-2 text-label text-ink-muted">
              <span className="size-3.5 animate-spin rounded-full border-2 border-line border-t-ink" />
              Looking up “{q}” in Open Food Facts…
            </p>
          ) : (
            <button onClick={onSearchOff} className="mt-4 w-full rounded-button border border-ink px-4 py-2.5 text-label text-ink">
              Search Open Food Facts for “{q}”
            </button>
          )
        )}
        {offResults && offResults.query === q && (
          <>
            <h3 className="mt-6 mb-1 text-[12px] leading-4 font-semibold text-ink">Packaged products</h3>
            {offResults.products.length === 0 ? (
              <p className="py-3 text-label text-ink-muted">No products with nutrition values found. Try other words, or scan the barcode.</p>
            ) : (
              <ul className="divide-y divide-line">
                {offResults.products.map(p => {
                  const ex = offToExtraction(p)
                  const kcal = per100FromExtraction(ex).per100?.kcal_100g
                  return (
                    <li key={p.code}>
                      <button onClick={() => pickOff(p)} className="flex w-full items-center justify-between py-3 text-left">
                        <span className="min-w-0">
                          <span className="block truncate text-body text-ink">{offName(p) || 'Unnamed product'}</span>
                          {offBrand(p) && <span className="block text-label text-ink-muted">{offBrand(p)}</span>}
                        </span>
                        <span className="tabular shrink-0 pl-3 text-label text-ink-muted">{kcal != null ? `${fmt(kcal)} kcal/100 g` : 'per serving'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mt-2 text-[11px] text-ink-muted">Community data from Open Food Facts (ODbL).</p>
          </>
        )}
        <button onClick={startNew} className="mt-4 w-full rounded-button border border-dashed border-ink-muted px-4 py-2.5 text-left text-label text-ink">
          + New food: “{q}”
        </button>
      </>
    )
    return (
      <>
        <AddFoodScreen
          date={props.mode === 'add' ? props.date : ''}
          meal={meal}
          onMealChange={setMeal}
          foods={props.foods}
          query={query}
          onQuery={setQuery}
          onSubmit={onSubmitText}
          results={list}
          onPick={pick}
          onQuickLog={quickLog}
          onScanBarcode={() => { setError(null); setStep('scan') }}
          onNewFood={startNew}
          onLabelPhoto={AI_IMPORT ? () => { setError(null); setStep('label') } : undefined}
          error={error}
          onClose={props.onClose}
        />
      </>
    )
  }

  const set = (k: keyof typeof form) => (v: string) => {
    setError(null)
    setForm(f => ({ ...f, [k]: v }))
  }
  const ex = imported?.extraction
  const needsServing = !!ex?.found && ex.basis === 'per_serving' && !ex.serving_size_g

  return (
    <Sheet
      title={editing ? 'Edit entry' : imported?.extraction.found ? 'Check the values' : picked ? picked.name : kind === 'recipe' ? draft.name.trim() || 'New recipe' : form.name.trim() || 'New food'}
      onClose={closeStep}
      footer={
        <div className="space-y-2">
          {error && <p className="text-label text-status-off">{error}</p>}
          <button form="log-form" disabled={busy} className="h-12 w-full rounded-full bg-accent text-label font-medium text-white transition-opacity disabled:opacity-40">
            {busy ? 'Saving…' : editing ? 'Save changes' : kind === 'product' && preview ? `Log ${fmt(preview.kcal)} kcal` : 'Log'}
          </button>
          {editing &&
            (confirmDelete ? (
              <div className="flex gap-2">
                <button onClick={() => setConfirmDelete(false)} className="h-11 flex-1 rounded-full border border-ink text-label text-ink">
                  Keep
                </button>
                <button onClick={remove} disabled={busy} className="h-11 flex-1 rounded-full bg-status-off text-label text-white">
                  Delete entry
                </button>
              </div>
            ) : (
              <button onClick={() => setConfirmDelete(true)} className="w-full py-2 text-label text-status-off">
                Delete entry
              </button>
            ))}
        </div>
      }
    >
      <form id="log-form" onSubmit={kind === 'recipe' ? submitRecipe : submit} className="space-y-5">
        {!editing && !picked && !imported?.extraction.found && (
          <Segmented
            label="What are you adding"
            value={kind}
            onChange={k => {
              setError(null)
              setKind(k)
              if (k === 'recipe' && !draft.name.trim()) draft.setName(form.name)
            }}
            options={[{ key: 'product', label: 'Product' }, { key: 'recipe', label: 'Recipe' }]}
          />
        )}
        {kind === 'recipe' ? (
          <>
            <label className="block">
              <span className={FIELD_LABEL}>Name</span>
              <div className={FIELD_BOX}>
                <input value={draft.name} onChange={e => { setError(null); draft.setName(e.target.value) }} className={FIELD_INPUT} />
              </div>
            </label>
            <RecipeFields draft={draft} products={products} onChange={() => setError(null)} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField id="f-recipe-grams" label="Amount eaten" suffix="g" value={recipeGrams} onChange={v => { setError(null); setRecipeGrams(v) }} />
          <label className="block">
            <span className={FIELD_LABEL}>Meal</span>
            <div className={`relative ${FIELD_BOX}`}>
              <select value={meal} onChange={e => setMeal(e.target.value as Meal)} className={`${FIELD_INPUT} appearance-none pr-10`}>
                {MEALS.map(m => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
              <svg viewBox="0 0 6.292 8.8" width="9" height="7" aria-hidden className="pointer-events-none absolute right-4 -rotate-90 text-ink">
                <path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" />
              </svg>
            </div>
          </label>
            </div>
            <p className="text-label text-ink-muted">The recipe is also saved in your Library.</p>
          </>
        ) : (
        <>
        {!editing && !picked && !imported?.extraction.found && (
          <section aria-label="Get the values automatically">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <button type="button" onClick={() => { setError(null); setStep('scan') }} className="flex h-10 items-center gap-2 pr-3 text-label text-ink">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8V6.5A2.5 2.5 0 0 1 6.5 4H8M16 4h1.5A2.5 2.5 0 0 1 20 6.5V8M20 16v1.5a2.5 2.5 0 0 1-2.5 2.5H16M8 20H6.5A2.5 2.5 0 0 1 4 17.5V16" /><path d="M8 9v6M11 9v6M14 9v6M17 9v6" strokeWidth="1.5" /></svg>
                Barcode
              </button>
              {AI_IMPORT && (
                <>
                  <button type="button" onClick={() => { setError(null); setStep('label') }} className="flex h-10 items-center gap-2 pr-3 text-label text-ink">
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3.5h10A1.5 1.5 0 0 1 18.5 5v14A1.5 1.5 0 0 1 17 20.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z" /><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" /></svg>
                    Label
                  </button>
                  <button type="button" onClick={() => setLinkOpen(o => !o)} aria-expanded={linkOpen} className="flex h-10 items-center gap-2 pr-3 text-label text-ink">
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" /><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" /></svg>
                    Link
                  </button>
                </>
              )}
            </div>
            {AI_IMPORT && linkOpen && (
              <div className="mt-3 flex gap-2">
                <div className={`min-w-0 flex-1 ${FIELD_BOX}`}>
                  <input
                    autoFocus
                    type="url"
                    inputMode="url"
                    placeholder="Paste a product link"
                    aria-label="Product page address"
                    value={linkText}
                    onChange={e => setLinkText(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        const u = asUrl(linkText)
                        if (u) readLink(u)
                      }
                    }}
                    className={FIELD_INPUT}
                  />
                </div>
                <button
                  type="button"
                  disabled={!asUrl(linkText)}
                  onClick={() => { const u = asUrl(linkText); if (u) readLink(u) }}
                  className="h-[50px] shrink-0 rounded-full bg-accent px-5 text-label text-white disabled:opacity-40"
                >
                  Read
                </button>
              </div>
            )}
          </section>
        )}

        {notice && <p className="rounded-block bg-lavender/60 p-4 text-label text-ink">{notice}</p>}

        {ex?.found && imported && (
          <div className="rounded-block bg-lavender/60 p-4 text-label text-ink">
            <p className="font-semibold">
              {imported.origin.kind === 'open_food_facts'
                ? 'From Open Food Facts'
                : imported.origin.kind === 'label_photo'
                  ? 'Read from your photo'
                  : 'Read from the page'}
              {ex.brand ? ` · ${ex.brand}` : ''}
              {imported.origin.kind !== 'open_food_facts' && ` · ${ex.confidence} confidence`}
            </p>
            <p className="mt-1">
              {imported.origin.kind === 'open_food_facts'
                ? 'Community data: check it against the pack before logging.'
                : `Check these against the ${imported.origin.kind === 'label_photo' ? 'label' : 'page'} before logging.`}
              {ex.basis === 'per_100ml' && ' Values are per 100 ml, used as per 100 g.'}
              {ex.basis === 'per_serving' && ex.serving_size_g && ` Converted from per serving (${fmt(ex.serving_size_g)} g).`}
              {ex.energy_kcal == null && ex.energy_kj != null && ' Calories converted from kJ.'}
              {imported.truncated && ' The page was long, so only the parts about nutrition were read.'}
            </p>
            {ex.notes && <p className="mt-1 italic text-ink-muted">{ex.notes}</p>}
          </div>
        )}

        {needsServing && ex && (
          <div className="rounded-block border border-accent-on-dark p-4">
            <p className="text-label">
              Values are per serving{ex.serving_label ? ` (${ex.serving_label})` : ''}:{' '}
              <span className="tabular">
                {fmt(kcalOf(ex) ?? 0)} kcal · P {fmt(ex.protein_g ?? 0)} · C {fmt(ex.carbs_g ?? 0)} · F {fmt(ex.fat_g ?? 0)}
              </span>
              . How much does one serving weigh?
            </p>
            <div className="mt-2">
              <NumberField id="f-serving" label="One serving" suffix="g" value={servingGrams} onChange={onServingGrams} autoFocus />
            </div>
          </div>
        )}

        {(editing || !!imported || !form.name.trim()) && (
        <label className="block">
          <span className={FIELD_LABEL}>Name</span>
          <div className={FIELD_BOX}>
            <input
              value={form.name}
              onChange={e => set('name')(e.target.value)}
              autoFocus={!picked && !editing && !imported?.extraction.found && !prefilled}
              className={FIELD_INPUT}
            />
          </div>
        </label>
        )}

        <fieldset>
          <legend className="mb-3 text-[12px] leading-4 font-semibold text-ink">Per 100 g</legend>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="f-kcal" label="Calories" suffix="kcal" value={form.kcal} onChange={set('kcal')} />
            <NumberField id="f-protein" label="Protein" suffix="g" value={form.protein} onChange={set('protein')} />
            <NumberField id="f-carbs" label="Carbs" suffix="g" value={form.carbs} onChange={set('carbs')} />
            <NumberField id="f-fat" label="Fat" suffix="g" value={form.fat} onChange={set('fat')} />
          </div>
          {labelMismatch && (
            <p className="mt-2 text-label text-ink-muted">
              Check the values: the macros suggest about {Math.round(kcalFromMacros(per100))} kcal per 100 g.
            </p>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <NumberField id="f-grams" label="Amount eaten" suffix="g" value={form.grams} onChange={set('grams')} autoFocus={!!picked || prefilled || (!!imported && !needsServing)} />
          <label className="block">
            <span className={FIELD_LABEL}>Meal</span>
            <div className={`relative ${FIELD_BOX}`}>
              <select value={meal} onChange={e => setMeal(e.target.value as Meal)} className={`${FIELD_INPUT} appearance-none pr-10`}>
                {MEALS.map(m => (
                  <option key={m} value={m}>
                    {MEAL_LABELS[m]}
                  </option>
                ))}
              </select>
              <svg viewBox="0 0 6.292 8.8" width="9" height="7" aria-hidden className="pointer-events-none absolute right-4 -rotate-90 text-ink">
                <path d="M6.292 8.8H3.08L0 5.214V3.586L3.08 0H6.292L2.53 4.4L6.292 8.8Z" fill="currentColor" />
              </svg>
            </div>
          </label>
        </div>

        {preview && (
          <div className="rounded-block bg-ink p-4 text-white">
            <p className="text-[12px] leading-4 text-ink-muted-on-dark">This portion</p>
            <p className="tabular mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-label">
              <span className="text-[24px] leading-7 font-semibold text-lavender">{fmt(preview.kcal)} kcal</span>
              <span>P {fmt(preview.protein_g)} g</span>
              <span>C {fmt(preview.carbs_g)} g</span>
              <span>F {fmt(preview.fat_g)} g</span>
            </p>
          </div>
        )}
        {editing && <p className="text-label text-ink-muted">Editing changes this entry only, not the saved food.</p>}
        {!editing && picked && <p className="text-label text-ink-muted">Changing the per-100 g values also updates the saved food.</p>}
        </>
        )}
      </form>
    </Sheet>
  )
}
