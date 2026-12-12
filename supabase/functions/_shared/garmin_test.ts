import { assertEquals } from 'jsr:@std/assert@1'
import { mapActivities, mapDailySummaries } from './garmin.ts'

// Shapes as returned by the Personal API (values from a real response, identifiers removed).
Deno.test('daily summaries → rows', () => {
  const rows = mapDailySummaries({
    data: [
      { calendarDate: '2026-12-11', calories: { burnedResting: 1561, burnedActive: 346, burnedTotal: 1907 }, movement: { steps: { goal: 10760, value: 5344 } }, intensityMinutes: { moderate: 40, vigorous: 6 } },
      { calendarDate: '2026-12-12', calories: {}, movement: {} },
      { nope: true },
    ],
  })
  assertEquals(rows, [
    { activity_date: '2026-12-11', resting_kcal: 1561, active_kcal: 346, total_kcal: 1907, steps: 5344, intensity_minutes_moderate: 40, intensity_minutes_vigorous: 6 },
    { activity_date: '2026-12-12', resting_kcal: null, active_kcal: null, total_kcal: null, steps: null, intensity_minutes_moderate: null, intensity_minutes_vigorous: null },
  ])
})

Deno.test('activities → rows (local date, UTC start, rounded)', () => {
  const rows = mapActivities([
    { activityId: 25368835693, activityName: 'Strength', startTimeLocal: '2026-12-11 18:46:12', startTimeGMT: '2026-12-11 17:46:12', activityType: { typeKey: 'strength_training' }, duration: 5340.4, calories: 317.0 },
    { activityId: 1, activityName: '  ', startTimeLocal: '2026-12-09 00:30:00', startTimeGMT: '2026-12-08 23:30:00', calories: -1 },
    { activityName: 'no id', startTimeLocal: '2026-12-09 10:00:00' },
  ])
  assertEquals(rows, [
    { external_id: '25368835693', activity_date: '2026-12-11', started_at: '2026-12-11T17:46:12.000Z', name: 'Strength', activity_type: 'strength_training', duration_s: 5340, kcal: 317 },
    { external_id: '1', activity_date: '2026-12-09', started_at: '2026-12-08T23:30:00.000Z', name: 'Activity', activity_type: null, duration_s: null, kcal: null },
  ])
  assertEquals(mapActivities({ error: 'x' }), [])
})
