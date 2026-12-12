import { assertEquals, assertThrows } from 'jsr:@std/assert@1'
import { z } from 'npm:zod@4.6.7'
import { aiConfig, AiError, strictJsonSchema } from './ai.ts'
import { barcodeFromOffUrl, gtinFromHtml } from './off.ts'

Deno.test('aiConfig defaults to Groq and its vision model', () => {
  const env: Record<string, string> = { AI_API_KEY: 'k' }
  const c = aiConfig(k => env[k])
  assertEquals([c.provider, c.model, c.baseUrl], ['groq', 'qwen/qwen3.8-27b', 'https://api.groq.com/openai/v1'])
})

Deno.test('aiConfig is swappable via env vars', () => {
  const env: Record<string, string> = { AI_PROVIDER: 'openai', AI_MODEL: 'm', AI_API_KEY: 'k', AI_BASE_URL: 'https://x.example/v1/' }
  const c = aiConfig(k => env[k])
  assertEquals([c.provider, c.model, c.baseUrl], ['openai', 'm', 'https://x.example/v1'])
  assertEquals(aiConfig(k => ({ AI_PROVIDER: 'anthropic', AI_API_KEY: 'k' } as Record<string, string>)[k]).model, 'claude-sonnet-5-5')
})

Deno.test('aiConfig rejects missing key / unknown provider', () => {
  assertThrows(() => aiConfig(() => undefined), AiError, 'AI_API_KEY')
  assertThrows(() => aiConfig(k => ({ AI_PROVIDER: 'foo', AI_API_KEY: 'k' } as Record<string, string>)[k]), AiError, 'Unknown')
})

Deno.test('strictJsonSchema: all required, no extra props, nullable kept', () => {
  const s = strictJsonSchema(z.object({ a: z.number().nullable(), b: z.object({ c: z.string() }) }))
  assertEquals(s.required, ['a', 'b'])
  assertEquals(s.additionalProperties, false)
  const props = s.properties as Record<string, Record<string, unknown>>
  assertEquals(props.b.additionalProperties, false)
  assertEquals(JSON.stringify(props.a).includes('null'), true)
  assertEquals('$schema' in s, false)
})

Deno.test('Open Food Facts detection for links', () => {
  assertEquals(barcodeFromOffUrl(new URL('https://es.openfoodfacts.org/producto/8480000180551/atun-claro')), '8480000180551')
  assertEquals(barcodeFromOffUrl(new URL('https://world.openfoodfacts.org/product/3017620422003')), '3017620422003')
  assertEquals(barcodeFromOffUrl(new URL('https://example.com/product/3017620422003')), null)
  assertEquals(gtinFromHtml('<script type="application/ld+json">{"@type":"Product","gtin13":"8480000180551"}</script>'), '8480000180551')
  assertEquals(gtinFromHtml('<p>no code</p>'), null)
})

import { generateJson } from './ai.ts'

const cfg = { provider: 'groq' as const, model: 'qwen/qwen3.8-27b', apiKey: 'k', baseUrl: 'https://api.groq.com/openai/v1' }
const Schema = z.object({ kcal: z.number().nullable(), name: z.string() })
const reply = (content: string, status = 200) =>
  new Response(JSON.stringify(status === 200 ? { choices: [{ finish_reason: 'stop', message: { content } }] } : { error: { message: content } }), { status })

async function withFetch<T>(impl: (url: string, init: RequestInit) => Response, fn: () => Promise<T>) {
  const orig = globalThis.fetch
  globalThis.fetch = ((u: string, i: RequestInit) => Promise.resolve(impl(u, i))) as typeof fetch
  try { return await fn() } finally { globalThis.fetch = orig }
}

Deno.test('generateJson sends image as data URL with strict json_schema, validates reply', async () => {
  let sent: Record<string, unknown> = {}
  const out = await withFetch((url, init) => {
    assertEquals(url, 'https://api.groq.com/openai/v1/chat/completions')
    assertEquals((init.headers as Record<string, string>).Authorization, 'Bearer k')
    sent = JSON.parse(init.body as string)
    return reply('{"kcal":186,"name":"Atún"}')
  }, () => generateJson({ name: 't', system: 's', schema: Schema, parts: [{ type: 'image', mediaType: 'image/jpeg', base64: 'AAA' }, { type: 'text', text: 'go' }] }, cfg))
  assertEquals(out, { kcal: 186, name: 'Atún' })
  const rf = sent.response_format as { type: string; json_schema: { strict: boolean } }
  assertEquals([rf.type, rf.json_schema.strict], ['json_schema', true])
  const user = (sent.messages as { content: { type: string; image_url?: { url: string } }[] }[])[1]
  assertEquals(user.content[0].image_url?.url, 'data:image/jpeg;base64,AAA')
})

Deno.test('generateJson falls back to JSON mode when the model rejects json_schema', async () => {
  const formats: string[] = []
  const out = await withFetch((_u, init) => {
    const b = JSON.parse(init.body as string)
    formats.push(b.response_format.type)
    return b.response_format.type === 'json_schema' ? reply('response_format json_schema is not supported for this model', 400) : reply('```json\n{"kcal":null,"name":"x"}\n```')
  }, () => generateJson({ name: 't', system: 's', schema: Schema, parts: [{ type: 'text', text: 'go' }] }, cfg))
  assertEquals(formats, ['json_schema', 'json_object'])
  assertEquals(out, { kcal: null, name: 'x' })
})

Deno.test('generateJson maps errors', async () => {
  const run = (r: Response) => withFetch(() => r, () => generateJson({ name: 't', system: 's', schema: Schema, parts: [] }, cfg))
  for (const [res, kind] of [[reply('slow down', 429), 'rate_limit'], [reply('bad key', 401), 'config'], [reply('{"kcal":"lots"}'), 'invalid_output'], [reply('not json'), 'invalid_output']] as const) {
    try { await run(res); throw new Error('expected failure') } catch (e) { assertEquals((e as AiError).kind, kind) }
  }
})
