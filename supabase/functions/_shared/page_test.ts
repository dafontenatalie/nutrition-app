import { assertEquals, assertThrows } from 'jsr:@std/assert@1'
import { assertSafeUrl, MAX_TEXT_CHARS, pageToText, UrlError } from './page.ts'

Deno.test('accepts public https links', () => {
  assertEquals(assertSafeUrl(' https://www.mercadona.es/product/123 ').hostname, 'www.mercadona.es')
})

Deno.test('rejects unsafe links', () => {
  for (const u of [
    'ftp://example.com', 'http://localhost/x', 'http://127.0.0.1', 'http://10.0.0.5', 'http://192.168.1.1',
    'http://172.20.0.1', 'http://169.254.169.254/latest', 'http://[::1]/', 'http://user:pw@example.com',
    'http://example.com:8080', 'http://intranet', 'http://db.internal', 'not a url',
  ]) assertThrows(() => assertSafeUrl(u), UrlError, undefined, u)
})

Deno.test('extracts title, JSON-LD and visible text, drops scripts', () => {
  const html = `<html><head><title>Atún claro &amp; aceite</title>
    <script type="application/ld+json">{"@type":"Product","nutrition":{"calories":"186 kcal"}}</script>
    <script>var tracking = 1</script><style>.x{}</style></head>
    <body><h1>Atún</h1><table><tr><td>Proteínas</td><td>25 g</td></tr></table></body></html>`
  const { text, truncated } = pageToText(html)
  assertEquals(truncated, false)
  assertEquals(text.includes('Title: Atún claro & aceite'), true)
  assertEquals(text.includes('"calories":"186 kcal"'), true)
  assertEquals(text.includes('Proteínas'), true)
  assertEquals(text.includes('tracking'), false)
})

Deno.test('long pages are cut down to the parts around nutrition words', () => {
  const filler = 'Historia del cultivo en la región. '.repeat(2000)
  const html = `<p>${filler}</p><table><tr><td>Valor energético</td><td>364 kcal</td></tr><tr><td>Proteínas</td><td>19 g</td></tr></table><p>${filler}</p>`
  const { text, truncated } = pageToText(html)
  assertEquals(truncated, true)
  assertEquals(text.length <= MAX_TEXT_CHARS, true)
  assertEquals(text.includes('364 kcal'), true)
  assertEquals(text.includes('Proteínas'), true)
})

Deno.test('cap is configurable', () => {
  const { text } = pageToText(`<p>${'kcal '.repeat(5000)}</p>`, 3000)
  assertEquals(text.length <= 3000, true)
})
