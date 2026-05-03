const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');
const { generateWeeklyPlan, findSwapOptions } = require('../services/planner');

function currentWeekStart() {
  const d = new Date();
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return d.toISOString().split('T')[0];
}

async function loadRecipes(db) {
  const { rows } = await db.execute('SELECT * FROM recipes');
  return rows.map(r => ({
    ...r,
    nutritionist_approved: Boolean(r.nutritionist_approved),
    tags: JSON.parse(r.tags || '[]'),
  }));
}

router.post('/plan/generate', async (req, res) => {
  const db = getDb();
  const { weekStart, preferredProteins = [] } = req.body;

  const recipes = await loadRecipes(db);
  const approved = recipes.filter(r => r.nutritionist_approved);
  if (approved.length === 0) {
    return res.status(400).json({ error: 'No nutritionist-approved recipes. Sync from Notion first.' });
  }

  const plan = generateWeeklyPlan(recipes, preferredProteins);
  const allProteinTypes = [...new Set(approved.map(r => r.protein_type).filter(Boolean))].sort();

  res.json({ weekStart: weekStart || currentWeekStart(), plan, allProteinTypes });
});

router.post('/plan/save', async (req, res) => {
  const db = getDb();
  const { weekStart, plan } = req.body;
  if (!weekStart || !Array.isArray(plan)) {
    return res.status(400).json({ error: 'weekStart and plan[] required' });
  }

  const statements = [];
  for (const day of plan) {
    for (const [slot, meal] of Object.entries(day.meals || {})) {
      if (meal?.id) {
        statements.push({
          sql: `INSERT OR REPLACE INTO meal_plans (week_start, day_index, meal_slot, recipe_id)
                VALUES (?, ?, ?, ?)`,
          args: [weekStart, day.day_index, slot, meal.id],
        });
      }
    }
  }

  if (statements.length) await db.batch(statements, 'write');
  res.json({ ok: true });
});

router.get('/plan/:weekStart', async (req, res) => {
  const db = getDb();
  const { rows } = await db.execute({
    sql: `SELECT mp.week_start, mp.day_index, mp.meal_slot, mp.recipe_id,
                 r.name, r.type, r.calories, r.protein, r.carbs, r.fat, r.protein_type, r.notion_url
          FROM meal_plans mp
          LEFT JOIN recipes r ON mp.recipe_id = r.id
          WHERE mp.week_start = ?
          ORDER BY mp.day_index, mp.meal_slot`,
    args: [req.params.weekStart],
  });
  res.json(rows);
});

router.post('/plan/swap', async (req, res) => {
  const db = getDb();
  const { weekStart, dayIndex, slot, currentRecipeId } = req.body;

  const recipes = await loadRecipes(db);
  const { rows: currentPlan } = await db.execute({
    sql: `SELECT mp.day_index, mp.meal_slot, mp.recipe_id, r.protein_type
          FROM meal_plans mp
          LEFT JOIN recipes r ON mp.recipe_id = r.id
          WHERE mp.week_start = ?`,
    args: [weekStart],
  });

  const alternatives = findSwapOptions(recipes, slot, dayIndex, currentRecipeId, currentPlan);
  res.json({ alternatives });
});

router.put('/plan/:weekStart/:dayIndex/:slot', async (req, res) => {
  const db = getDb();
  const { weekStart, dayIndex, slot } = req.params;
  await db.execute({
    sql: `INSERT OR REPLACE INTO meal_plans (week_start, day_index, meal_slot, recipe_id)
          VALUES (?, ?, ?, ?)`,
    args: [weekStart, parseInt(dayIndex, 10), slot, req.body.recipeId || null],
  });
  res.json({ ok: true });
});

module.exports = router;
