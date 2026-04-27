const express = require('express');
const router = express.Router();
const { getDb, runTransaction } = require('../db/database');
const { generateWeeklyPlan } = require('../services/planner');

function currentWeekStart() {
  const d = new Date();
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return d.toISOString().split('T')[0];
}

router.get('/plan/:weekStart', (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT mp.week_start, mp.day_index, mp.meal_slot, mp.recipe_id,
           r.name, r.type, r.calories, r.protein, r.carbs, r.fat, r.protein_type, r.ingredients
    FROM meal_plans mp
    LEFT JOIN recipes r ON mp.recipe_id = r.id
    WHERE mp.week_start = ?
    ORDER BY mp.day_index, mp.meal_slot
  `).all(req.params.weekStart);
  res.json(rows);
});

router.post('/plan/generate', (req, res) => {
  const db = getDb();
  const weekStart = req.body.weekStart || currentWeekStart();

  const recipes = db.prepare('SELECT * FROM recipes').all().map(r => ({
    ...r,
    tags: JSON.parse(r.tags || '[]'),
    nutritionist_approved: Boolean(r.nutritionist_approved),
  }));

  if (recipes.length === 0) {
    return res.status(400).json({ error: 'No recipes found. Sync from Notion first.' });
  }

  const plan = generateWeeklyPlan(recipes);

  const upsert = db.prepare(`
    INSERT OR REPLACE INTO meal_plans (week_start, day_index, meal_slot, recipe_id)
    VALUES (@week_start, @day_index, @meal_slot, @recipe_id)
  `);

  runTransaction(db, () => {
    for (const day of plan) {
      for (const [slot, recipeId] of Object.entries(day.meals)) {
        upsert.run({ week_start: weekStart, day_index: day.day_index, meal_slot: slot, recipe_id: recipeId });
      }
    }
  });

  res.json({ weekStart, days: plan.length });
});

router.put('/plan/:weekStart/:dayIndex/:slot', (req, res) => {
  const db = getDb();
  const { weekStart, dayIndex, slot } = req.params;
  db.prepare(`
    INSERT OR REPLACE INTO meal_plans (week_start, day_index, meal_slot, recipe_id)
    VALUES (?, ?, ?, ?)
  `).run(weekStart, parseInt(dayIndex, 10), slot, req.body.recipeId || null);
  res.json({ ok: true });
});

module.exports = router;
