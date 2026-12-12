import { todayISO } from './dates'
import { callFunction, FunctionError } from './functions'

const LAST_SYNC_KEY = 'garmin:lastSync'
const AUTO_SYNC_EVERY_MS = 15 * 60 * 1000

export const shouldAutoSync = () => Date.now() - Number(localStorage.getItem(LAST_SYNC_KEY) ?? 0) > AUTO_SYNC_EVERY_MS

/** Pull the last 7 days from Garmin into the database (server-side; the key never reaches the browser). */
export async function syncGarmin(days = 7): Promise<{ ok: true } | { ok: false; error: string; notConfigured: boolean }> {
  try {
    await callFunction('garmin-sync', { days, today: todayISO() })
    localStorage.setItem(LAST_SYNC_KEY, String(Date.now()))
    return { ok: true }
  } catch (e) {
    const fe = e instanceof FunctionError ? e : null
    const notConfigured = fe?.code === 'not_configured' || fe?.code === 'not_owner' || fe?.status === 404
    return { ok: false, error: e instanceof Error ? e.message : 'Could not sync with Garmin.', notConfigured }
  }
}
