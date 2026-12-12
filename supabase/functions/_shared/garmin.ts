// Garmin Connect Personal API (official, read-only). Endpoints as in Garmin's own client:
// github.com/garmin/connect-personal-api-python
//   POST /personalapitoken-service/personal-api/personal-api-key/token  (Authorization: ApiKey <key>) → JWT, ~24 h
//   GET  /usersummary-service/v2/dailysummaries?startDate&endDate     → { data: [...] }
//   GET  /activitylist-service/activities/search/activities?start&limit&startDate&endDate → [...]

const BASE = 'https://personal.connectapi.garmin.com'
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token'

export class GarminError extends Error {
  constructor(public kind: 'config' | 'auth' | 'rate_limit' | 'upstream', message: string) {
    super(message)
  }
}

// Bearer token cached in memory for the life of the function instance (refreshed 1 h before expiry).
let cached: { key: string; token: string; exp: number } | null = null

function jwtExp(token: string): number {
  try {
    const p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return Number(JSON.parse(atob(p + '='.repeat((4 - (p.length % 4)) % 4))).exp) * 1000
  } catch {
    return Date.now() + 60 * 60 * 1000
  }
}

async function bearer(apiKey: string, force = false): Promise<string> {
  if (!force && cached && cached.key === apiKey && cached.exp - Date.now() > 60 * 60 * 1000) return cached.token
  const res = await fetch(BASE + TOKEN_PATH, {
    method: 'POST',
    headers: { Accept: '*/*', Authorization: `ApiKey ${apiKey}` },
    signal: AbortSignal.timeout(20_000),
  })
  if (res.status === 401 || res.status === 403) {
    throw new GarminError('auth', 'Garmin rejected the API key. It may have expired: create a new one in Garmin Connect.')
  }
  if (res.status === 429) throw new GarminError('rate_limit', 'Garmin rate limit reached')
  if (!res.ok) throw new GarminError('upstream', `Garmin token error ${res.status}`)
  const token = (await res.text()).trim()
  cached = { key: apiKey, token, exp: jwtExp(token) }
  return token
}

async function get<T>(apiKey: string, path: string, params: Record<string, string | number>): Promise<T> {
  const url = `${BASE}${path}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`
  for (const force of [false, true]) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${await bearer(apiKey, force)}` },
      signal: AbortSignal.timeout(20_000),
    })
    if (res.status === 401 && !force) continue // token revoked early: get a fresh one once
    if (res.status === 401 || res.status === 403) throw new GarminError('auth', 'Garmin refused the request')
    if (res.status === 429) throw new GarminError('rate_limit', 'Garmin rate limit reached')
    if (!res.ok) throw new GarminError('upstream', `Garmin error ${res.status} on ${path}`)
    return (await res.json()) as T
  }
  throw new GarminError('auth', 'Garmin refused the request')
}

// ---------- mapping (pure, tested) ----------

type Obj = Record<string, unknown>
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})

export interface DayRow {
  activity_date: string
  resting_kcal: number | null
  active_kcal: number | null
  total_kcal: number | null
  steps: number | null
  intensity_minutes_moderate: number | null
  intensity_minutes_vigorous: number | null
}

export function mapDailySummaries(body: unknown): DayRow[] {
  const rows = Array.isArray(body) ? body : (obj(body).data as unknown[]) ?? []
  return rows
    .map(obj)
    .filter(r => typeof r.calendarDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.calendarDate as string))
    .map(r => {
      const cal = obj(r.calories)
      const im = obj(r.intensityMinutes)
      return {
        activity_date: r.calendarDate as string,
        resting_kcal: int(cal.burnedResting),
        active_kcal: int(cal.burnedActive),
        total_kcal: int(cal.burnedTotal),
        steps: int(obj(obj(r.movement).steps).value),
        intensity_minutes_moderate: int(im.moderate),
        intensity_minutes_vigorous: int(im.vigorous),
      }
    })
}

export interface ActivityRow {
  external_id: string
  activity_date: string
  started_at: string | null
  name: string
  activity_type: string | null
  duration_s: number | null
  kcal: number | null
}

export function mapActivities(body: unknown): ActivityRow[] {
  if (!Array.isArray(body)) return []
  return body.map(obj).flatMap(a => {
    const id = a.activityId
    const local = typeof a.startTimeLocal === 'string' ? a.startTimeLocal : ''
    if ((typeof id !== 'number' && typeof id !== 'string') || !/^\d{4}-\d{2}-\d{2}/.test(local)) return []
    const gmt = typeof a.startTimeGMT === 'string' ? a.startTimeGMT : null
    return [{
      external_id: String(id),
      activity_date: local.slice(0, 10),
      started_at: gmt ? new Date(gmt.replace(' ', 'T') + 'Z').toISOString() : null,
      name: (typeof a.activityName === 'string' && a.activityName.trim()) || 'Activity',
      activity_type: typeof obj(a.activityType).typeKey === 'string' ? (obj(a.activityType).typeKey as string) : null,
      duration_s: int(a.duration),
      kcal: int(a.calories),
    }]
  })
}

export async function fetchGarmin(apiKey: string, startDate: string, endDate: string) {
  const [summaries, activities] = await Promise.all([
    get<unknown>(apiKey, '/usersummary-service/v2/dailysummaries', { startDate, endDate }),
    get<unknown>(apiKey, '/activitylist-service/activities/search/activities', { start: 0, limit: 100, startDate, endDate }),
  ])
  return { days: mapDailySummaries(summaries), activities: mapActivities(activities) }
}
