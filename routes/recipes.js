const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');
const { fetchAllRecipes } = require('../services/notion');

router.get('/sync-recipes', async (_req, res) => {
  try {
    const recipes = await fetchAllRecipes();
    const db = getDb();
    const now = new Date().toISOString();

    await db.batch(
      recipes.map(item => ({
        sql: `INSERT OR REPLACE INTO recipes
          (id, name, type, calories, protein, carbs, fat, ingredients, tags,
           protein_type, nutritionist_approved, notion_url, description, notion_last_edited, synced_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          item.id, item.name, item.type, item.calories, item.protein,
          item.carbs, item.fat, item.ingredients, item.tags,
          item.protein_type, item.nutritionist_approved ? 1 : 0,
          item.notion_url, item.description ?? null, item.notion_last_edited, now,
        ],
      })),
      'write'
    );

    res.json({ synced: recipes.length, timestamp: now });
  } catch (err) {
    console.error('Sync error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/recipes', async (_req, res) => {
  const db = getDb();
  const { rows } = await db.execute('SELECT * FROM recipes ORDER BY name');
  res.json(rows.map(r => ({
    ...r,
    tags: JSON.parse(r.tags || '[]'),
    nutritionist_approved: Boolean(r.nutritionist_approved),
  })));
});

router.get('/recipes/:id', async (req, res) => {
  const db = getDb();
  const { rows } = await db.execute({ sql: 'SELECT * FROM recipes WHERE id = ?', args: [req.params.id] });
  const r = rows[0];
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json({ ...r, tags: JSON.parse(r.tags || '[]'), nutritionist_approved: Boolean(r.nutritionist_approved) });
});

module.exports = router;
