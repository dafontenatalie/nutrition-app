const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

router.get('/unplanned/:weekStart/:dayIndex', async (req, res) => {
  const db = getDb();
  const { rows } = await db.execute({
    sql: 'SELECT * FROM unplanned_meals WHERE week_start = ? AND day_index = ? ORDER BY created_at',
    args: [req.params.weekStart, parseInt(req.params.dayIndex, 10)],
  });
  res.json(rows);
});

router.post('/unplanned', async (req, res) => {
  const db = getDb();
  const { weekStart, dayIndex, name, calories, protein = 0, carbs = 0, fat = 0, notes } = req.body;
  if (!weekStart || dayIndex == null || !name || calories == null) {
    return res.status(400).json({ error: 'weekStart, dayIndex, name, calories required' });
  }
  const result = await db.execute({
    sql: `INSERT INTO unplanned_meals (week_start, day_index, name, calories, protein, carbs, fat, notes, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [weekStart, parseInt(dayIndex, 10), name, calories, protein, carbs, fat, notes || null, new Date().toISOString()],
  });
  res.json({ id: Number(result.lastInsertRowid), ok: true });
});

module.exports = router;
