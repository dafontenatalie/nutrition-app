// Fetch a user-supplied web page safely and reduce it to text Claude can read.

const MAX_BYTES = 3 * 1024 * 1024
const MAX_REDIRECTS = 4
/** Default cap on page text sent to the AI (~2.5k tokens): fits Groq's free-tier input limit. Override with AI_MAX_INPUT_CHARS. */
export const MAX_TEXT_CHARS = 8_000

const NUTRITION_WORDS =
  /kcal|kj\b|calor[ií]as|energ[ée]tico|energ[ií]a|prote[ií]nas?|protein|hidratos|carbohidratos|carbohydrate|grasas?|\bfat\b|az[uú]cares|sugars?|fibra|fiber|fibre|\bsal\b|salt|nutrici|nutrition|por 100|per 100|raci[oó]n|serving/gi

/** Keep the parts of a long text around nutrition words (±window chars), merged, up to max chars. */
export function focusOnNutrition(text: string, max: number, window = 600): { text: string; truncated: boolean } {
  if (text.length <= max) return { text, truncated: false }
  const spans: [number, number][] = []
  for (const m of text.matchAll(NUTRITION_WORDS)) {
    const start = Math.max(0, m.index! - window)
    const end = Math.min(text.length, m.index! + m[0].length + window)
    const last = spans[spans.length - 1]
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else spans.push([start, end])
  }
  if (spans.length === 0) return { text: text.slice(0, max), truncated: true }
  let out = ''
  for (const [a, b] of spans) {
    const piece = (out ? '\n…\n' : '') + text.slice(a, b)
    if (out.length + piece.length > max) {
      out += piece.slice(0, max - out.length)
      break
    }
    out += piece
  }
  return { text: out, truncated: true }
}

export class UrlError extends Error {}

function isPrivateIPv4(host: string): boolean {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  )
}

/** Only public http(s) URLs on default ports; no credentials, localhost or private IP literals. */
export function assertSafeUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new UrlError('That doesn’t look like a valid link.')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new UrlError('Only http and https links are supported.')
  if (url.username || url.password) throw new UrlError('Links with credentials are not supported.')
  if (url.port && url.port !== '80' && url.port !== '443') throw new UrlError('Links with custom ports are not supported.')
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') ||
    !host.includes('.') || isPrivateIPv4(host) || host.includes(':') // any IPv6 literal
  ) {
    throw new UrlError('That link points to a private address.')
  }
  return url
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      break
    }
    chunks.push(value)
  }
  const all = new Uint8Array(Math.min(size, MAX_BYTES))
  let off = 0
  for (const c of chunks) {
    all.set(c.subarray(0, all.length - off), off)
    off += c.byteLength
    if (off >= all.length) break
  }
  return new TextDecoder().decode(all)
}

export async function fetchPage(raw: string): Promise<{ html: string; finalUrl: string }> {
  let url = assertSafeUrl(raw)
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; NutriBot/1.0)',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      },
    })
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location')
      await res.body?.cancel()
      if (!loc) throw new UrlError('The page redirected without a destination.')
      url = assertSafeUrl(new URL(loc, url).toString())
      continue
    }
    if (!res.ok) {
      await res.body?.cancel()
      throw new UrlError(`The page returned an error (${res.status}).`)
    }
    const type = res.headers.get('content-type') ?? ''
    if (!type.includes('html') && !type.includes('text')) {
      await res.body?.cancel()
      throw new UrlError('That link is not a web page.')
    }
    return { html: await readCapped(res), finalUrl: url.toString() }
  }
  throw new UrlError('Too many redirects.')
}

const decodeEntities = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))

/**
 * Title, JSON-LD (where shops and recipe sites put nutrition) and visible text,
 * reduced to the nutrition-relevant parts when the page is longer than `max` chars.
 */
export function pageToText(html: string, max = MAX_TEXT_CHARS): { text: string; truncated: boolean } {
  const jsonLd = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m => m[1].trim())
    .filter(b => b && /nutrition|Recipe|Product/i.test(b))
    .map(b => (b.length > max / 3 ? focusOnNutrition(b, Math.floor(max / 3), 300).text : b))
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? '')
  const body = decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/td|\/th)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()

  const head = [title && `Title: ${title}`, jsonLd.length > 0 && `Structured data (JSON-LD):\n${jsonLd.join('\n')}`]
    .filter(Boolean)
    .join('\n\n')
  const room = Math.max(1000, max - head.length - 20)
  const focused = focusOnNutrition(body, room)
  const text = [head, `Page text:\n${focused.text}`].filter(Boolean).join('\n\n')
  return { text: text.slice(0, max), truncated: focused.truncated || text.length > max }
}
