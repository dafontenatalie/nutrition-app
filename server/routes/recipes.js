const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');
const { fetchAllRecipes } = require('../services/notion');

router.get('/sync-recipes', async (_req, res) => {
  try {
    const recipes = await fetchAllRecipes();
    const db = getDb();
    const now = new Date().toISOString();

    const upsert = db.prepare(`
      INSERT OR REPLACE INTO recipes
        (id, name, type, calories, protein, carbs, fat, ingredients, tags,
         protein_type, nutritionist_approved, notion_last_edited, synced_at)
      VALUES
        (@id, @name, @type, @calories, @protein, @carbs, @fat, @ingredients, @tags,
         @protein_type, @nutritionist_approved, @notion_last_edited, @synced_at)
    `);

    db.transaction(items => {
      for (const item of items) upsert.run({ ...item, synced_at: now });
    })(recipes);

    res.json({ synced: recipes.length, timestamp: now });
  } catch (err) {
    console.error('Sync error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.get('/recipes', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM recipes ORDER BY name').all();
  res.json(rows.map(r => ({
    ...r,
    tags: JSON.parse(r.tags || '[]'),
    nutritionist_approved: Boolean(r.nutritionist_approved),
  })));
});

router.get('/recipes/:id', (req, res) => {
  const db = getDb();
  const r = db.prepare('SELECT * FROM recipes WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json({ ...r, tags: JSON.parse(r.tags || '[]'), nutritionist_approved: Boolean(r.nutritionist_approved) });
});

module.exports = router;
