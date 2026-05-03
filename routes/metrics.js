const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

function weekStartFor(dateStr) {
  const d = new Date((dateStr || new Date().toISOString().split('T')[0]) + 'T00:00:00');
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return d.toISOString().split('T')[0];
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TOTAL_SLOTS = 4 * 7;

async function fetchWeekData(db, weekStart) {
  const [{ rows: planned }, { rows: unplanned }, { rows: confirmed }] = await Promise.all([
    db.execute({
      sql: `SELECT mp.day_index, mp.meal_slot, r.calories, r.protein
            FROM meal_plans mp
            LEFT JOIN recipes r ON mp.recipe_id = r.id
            WHERE mp.week_start = ? AND r.id IS NOT NULL`,
      args: [weekStart],
    }),
    db.execute({
      sql: 'SELECT * FROM unplanned_meals WHERE week_start = ?',
      args: [weekStart],
    }),
    db.execute({
      sql: 'SELECT day_index, meal_slot FROM meal_confirmations WHERE week_start = ? AND confirmed = 1',
      args: [weekStart],
    }),
  ]);
  return { planned, unplanned, confirmed };
}

function buildDays(weekStart, planned, unplanned) {
  return Array.from({ length: 7 }, (_, i) => {
    const dayPlanned   = planned.filter(p => p.day_index === i);
    const dayUnplanned = unplanned.filter(u => u.day_index === i);

    const plannedCalories   = Math.round(dayPlanned.reduce((s, p) => s + (p.calories || 0), 0));
    const plannedProtein    = Math.round(dayPlanned.reduce((s, p) => s + (p.protein || 0), 0));
    const unplannedCalories = Math.round(dayUnplanned.reduce((s, u) => s + (u.calories || 0), 0));
    const unplannedProtein  = Math.round(dayUnplanned.reduce((s, u) => s + (u.protein || 0), 0));

    return {
      dayLabel:         DAY_LABELS[i],
      dayIndex:         i,
      plannedCalories,
      unplannedCalories,
      actualCalories:   plannedCalories + unplannedCalories,
      plannedProtein,
      actualProtein:    plannedProtein + unplannedProtein,
      mealsPlanned:     dayPlanned.length,
      unplannedCount:   dayUnplanned.length,
    };
  });
}

router.get('/metrics/weekly', async (req, res) => {
  const db = getDb();
  const weekStart = weekStartFor(req.query.date);

  const prevDate = new Date(weekStart + 'T00:00:00');
  prevDate.setDate(prevDate.getDate() - 7);
  const prevWeekStart = prevDate.toISOString().split('T')[0];

  const [{ planned, unplanned, confirmed }, { planned: prevPlanned }] = await Promise.all([
    fetchWeekData(db, weekStart),
    fetchWeekData(db, prevWeekStart),
  ]);

  const days = buildDays(weekStart, planned, unplanned);

  const adherencePercent     = Math.min(100, Math.round((planned.length / TOTAL_SLOTS) * 100));
  const prevAdherencePercent = Math.min(100, Math.round((prevPlanned.length / TOTAL_SLOTS) * 100));

  const totalUnplannedCalories = Math.round(unplanned.reduce((s, u) => s + (u.calories || 0), 0));
  const totalActualCalories    = days.reduce((s, d) => s + d.actualCalories, 0);

  const nameMap = {};
  unplanned.forEach(u => {
    const key = u.name.trim().toLowerCase();
    if (!nameMap[key]) nameMap[key] = { name: u.name.trim(), count: 0 };
    nameMap[key].count++;
  });
  const topUnplannedMeals = Object.values(nameMap)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  res.json({
    weekStart,
    days,
    weekSummary: {
      adherencePercent,
      mealsOnPlan:           planned.length,
      totalMeals:            TOTAL_SLOTS,
      unplannedCount:        unplanned.length,
      unplannedCalories:     totalUnplannedCalories,
      totalActualCalories,
      topUnplannedMeals,
      confirmedCount:        confirmed.length,
      confirmationPercent:   planned.length > 0 ? Math.round((confirmed.length / planned.length) * 100) : 0,
      previousWeekAdherence: prevAdherencePercent,
    },
  });
});

module.exports = router;
