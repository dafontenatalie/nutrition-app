const express = require('express');
const router = express.Router();
const { getDb, runTransaction } = require('../db/database');
const { generateWeeklyPlan, findSwapOptions } = require('../services/planner');

function currentWeekStart() {
  const d = new Date();
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return d.toISOString().split('T')[0];
}

function loadRecipes(db) {
  return db.prepare('SELECT * FROM recipes').all().map(r => ({
    ...r,
    nutritionist_approved: Boolean(r.nutritionist_approved),
    tags: JSON.parse(r.tags || '[]'),
  }));
}

// Generate plan (preview — does NOT save)
router.post('/plan/generate', (req, res) => {
  const db = getDb();
  const { weekStart, preferredProteins = [] } = req.body;

  const recipes = loadRecipes(db);
  const approved = recipes.filter(r => r.nutritionist_approved);
  if (approved.length === 0) {
    return res.status(400).json({ error: 'No nutritionist-approved recipes. Sync from Notion first.' });
  }

  const plan = generateWeeklyPlan(recipes, preferredProteins);
  const allProteinTypes = [...new Set(approved.map(r => r.protein_type).filter(Boolean))].sort();

  res.json({ weekStart: weekStart || currentWeekStart(), plan, allProteinTypes });
});

// Save a generated plan
router.post('/plan/save', (req, res) => {
  const db = getDb();
  const { weekStart, plan } = req.body;
  if (!weekStart || !Array.isArray(plan)) {
    return res.status(400).json({ error: 'weekStart and plan[] required' });
  }

  const upsert = db.prepare(`
    INSERT OR REPLACE INTO meal_plans (week_start, day_index, meal_slot, recipe_id)
    VALUES (@week_start, @day_index, @meal_slot, @recipe_id)
  `);

  runTransaction(db, () => {
    for (const day of plan) {
      for (const [slot, meal] of Object.entries(day.meals || {})) {
        if (meal?.id) {
          upsert.run({ week_start: weekStart, day_index: day.day_index, meal_slot: slot, recipe_id: meal.id });
        }
      }
    }
  });

  res.json({ ok: true });
});

// Fetch saved plan for a week
router.get('/plan/:weekStart', (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT mp.week_start, mp.day_index, mp.meal_slot, mp.recipe_id,
           r.name, r.type, r.calories, r.protein, r.carbs, r.fat, r.protein_type, r.notion_url
    FROM meal_plans mp
    LEFT JOIN recipes r ON mp.recipe_id = r.id
    WHERE mp.week_start = ?
    ORDER BY mp.day_index, mp.meal_slot
  `).all(req.params.weekStart);
  res.json(rows);
});

// Find swap alternatives for a slot
router.post('/plan/swap', (req, res) => {
  const db = getDb();
  const { weekStart, dayIndex, slot, currentRecipeId } = req.body;

  const recipes = loadRecipes(db);
  const currentPlan = db.prepare(`
    SELECT mp.day_index, mp.meal_slot, mp.recipe_id, r.protein_type
    FROM meal_plans mp
    LEFT JOIN recipes r ON mp.recipe_id = r.id
    WHERE mp.week_start = ?
  `).all(weekStart);

  const alternatives = findSwapOptions(recipes, slot, dayIndex, currentRecipeId, currentPlan);
  res.json({ alternatives });
});

// Apply a manual slot change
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
