// Swappable AI provider, configured only through env vars:
//   AI_PROVIDER  groq (default) | openai | anthropic
//   AI_MODEL     model id (defaults per provider below)
//   AI_API_KEY   the provider's API key
//   AI_BASE_URL  optional: any other OpenAI-compatible endpoint (with AI_PROVIDER=openai)
//
// The AI only extracts/interprets. It returns JSON that is validated against a zod schema;
// all calculations happen in app code.

import { z } from 'npm:zod@4.6.7'

export type AiPart = { type: 'text'; text: string } | { type: 'image'; mediaType: string; base64: string }

type Provider = 'groq' | 'openai' | 'anthropic'

const DEFAULTS: Record<Provider, { model: string; baseUrl: string }> = {
  // Groq preview vision model (free tier). Preview models can be withdrawn at short notice: swap via AI_MODEL.
  groq: { model: 'qwen/qwen3.8-27b', baseUrl: 'https://api.groq.com/openai/v1' },
  openai: { model: '', baseUrl: 'https://api.openai.com/v1' },
  anthropic: { model: 'claude-sonnet-5-5', baseUrl: '' },
}

export class AiError extends Error {
  constructor(
    public kind: 'config' | 'rate_limit' | 'upstream' | 'invalid_output' | 'refused',
    message: string,
  ) {
    super(message)
  }
}

export interface AiConfig {
  provider: Provider
  model: string
  apiKey: string
  baseUrl: string
}

export function aiConfig(env: (k: string) => string | undefined = k => Deno.env.get(k)): AiConfig {
  const provider = (env('AI_PROVIDER') || 'groq').toLowerCase() as Provider
  if (!(provider in DEFAULTS)) throw new AiError('config', `Unknown AI_PROVIDER "${provider}"`)
  const apiKey = env('AI_API_KEY') || ''
  if (!apiKey) throw new AiError('config', 'AI_API_KEY is not set')
  const model = env('AI_MODEL') || DEFAULTS[provider].model
  if (!model) throw new AiError('config', `AI_MODEL is required for provider "${provider}"`)
  return { provider, model, apiKey, baseUrl: (env('AI_BASE_URL') || DEFAULTS[provider].baseUrl).replace(/\/$/, '') }
}

/**
 * JSON Schema for strict structured output: every property required, no extra properties
 * (what Groq/OpenAI strict mode demand). Nullable fields stay required but accept null.
 */
export function strictJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema) as Record<string, unknown>
  delete js.$schema
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    const n = node as Record<string, unknown>
    if (n.type === 'object' && n.properties && typeof n.properties === 'object') {
      n.required = Object.keys(n.properties)
      n.additionalProperties = false
    }
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk)
      else walk(v)
    }
  }
  walk(js)
  return js
}

interface JsonRequest<T> {
  name: string
  system: string
  parts: AiPart[]
  schema: z.ZodType<T>
}

/** Ask the configured model for JSON matching `schema`. Throws AiError. */
export async function generateJson<T>(req: JsonRequest<T>, config: AiConfig = aiConfig()): Promise<T> {
  return config.provider === 'anthropic' ? anthropicJson(req, config) : openAiCompatibleJson(req, config)
}

// ---------------------------------------------------------------------------
// OpenAI-compatible (Groq, OpenAI, others)
// ---------------------------------------------------------------------------

async function openAiCompatibleJson<T>(req: JsonRequest<T>, c: AiConfig): Promise<T> {
  const content = req.parts.map(p =>
    p.type === 'text'
      ? { type: 'text', text: p.text }
      : { type: 'image_url', image_url: { url: `data:${p.mediaType};base64,${p.base64}` } },
  )
  const messages = [
    { role: 'system', content: req.system },
    { role: 'user', content },
  ]
  const strict = { type: 'json_schema', json_schema: { name: req.name, strict: true, schema: strictJsonSchema(req.schema) } }

  const call = async (responseFormat: unknown, extraSystem = '') => {
    const res = await fetch(`${c.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(60_000),
      headers: { Authorization: `Bearer ${c.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: c.model,
        temperature: 0,
        response_format: responseFormat,
        messages: extraSystem ? [{ role: 'system', content: req.system + extraSystem }, messages[1]] : messages,
      }),
    })
    const body = await res.json().catch(() => ({}))
    return { res, body }
  }

  let { res, body } = await call(strict)
  // Models without strict schema support: fall back to plain JSON mode with the schema in the prompt.
  if (res.status === 400 && /response_format|json_schema|structured/i.test(JSON.stringify(body))) {
    ;({ res, body } = await call(
      { type: 'json_object' },
      `\n\nReply with only a JSON object matching this JSON Schema:\n${JSON.stringify(strictJsonSchema(req.schema))}`,
    ))
  }
  if (res.status === 401 || res.status === 403) throw new AiError('config', `AI provider rejected the API key (${res.status})`)
  // 413 on Groq = request over the per-minute token allowance of the plan
  if (res.status === 429 || res.status === 413) throw new AiError('rate_limit', `AI provider limit reached (${res.status})`)
  if (!res.ok) throw new AiError('upstream', `AI provider error ${res.status}: ${JSON.stringify(body).slice(0, 300)}`)

  const choice = body?.choices?.[0]
  if (choice?.finish_reason === 'length') throw new AiError('invalid_output', 'AI reply was cut off')
  const text: string = choice?.message?.content ?? ''
  return validate(req.schema, text)
}

function validate<T>(schema: z.ZodType<T>, text: string): T {
  let data: unknown
  try {
    data = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    throw new AiError('invalid_output', 'AI reply was not valid JSON')
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw new AiError('invalid_output', `AI reply did not match the schema: ${parsed.error.message.slice(0, 300)}`)
  return parsed.data
}

// ---------------------------------------------------------------------------
// Anthropic (official SDK, loaded only when this provider is selected)
// ---------------------------------------------------------------------------

// Models that accept the server-side refusal fallback ("default" routing).
const FALLBACK_MODELS = new Set(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-opus-5', 'claude-fable-5-1', 'claude-fable-5-2'])

async function anthropicJson<T>(req: JsonRequest<T>, c: AiConfig): Promise<T> {
  const { default: Anthropic } = await import('npm:@anthropic-ai/sdk@1.20.0')
  const { betaZodOutputFormat } = await import('npm:@anthropic-ai/sdk@1.20.0/helpers/beta/zod')
  const client = new Anthropic({ apiKey: c.apiKey })
  const content = req.parts.map(p =>
    p.type === 'text'
      ? { type: 'text' as const, text: p.text }
      : {
          type: 'image' as const,
          source: { type: 'base64' as const, media_type: p.mediaType as 'image/jpeg' | 'image/png' | 'image/webp', data: p.base64 },
        },
  )
  try {
    const response = await client.beta.messages.parse({
      model: c.model,
      max_tokens: 16000,
      ...(FALLBACK_MODELS.has(c.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
      output_config: { effort: 'medium', format: betaZodOutputFormat(req.schema) },
      system: req.system,
      messages: [{ role: 'user', content }],
    })
    if (response.stop_reason === 'refusal') throw new AiError('refused', 'AI declined the request')
    if (response.stop_reason === 'max_tokens' || !response.parsed_output) throw new AiError('invalid_output', 'AI reply was incomplete')
    return response.parsed_output as T
  } catch (e) {
    if (e instanceof AiError) throw e
    if (e instanceof Anthropic.AuthenticationError) throw new AiError('config', 'AI provider rejected the API key')
    if (e instanceof Anthropic.RateLimitError) throw new AiError('rate_limit', 'AI provider rate limit reached')
    if (e instanceof Anthropic.APIError) throw new AiError('upstream', `AI provider error ${e.status}: ${e.message}`)
    throw e
  }
}
