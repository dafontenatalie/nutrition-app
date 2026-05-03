const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

router.get('/confirm/:weekStart/:dayIndex', async (req, res) => {
  const db = getDb();
  const { rows } = await db.execute({
    sql: 'SELECT meal_slot FROM meal_confirmations WHERE week_start = ? AND day_index = ? AND confirmed = 1',
    args: [req.params.weekStart, parseInt(req.params.dayIndex, 10)],
  });
  res.json(rows.map(r => r.meal_slot));
});

router.post('/confirm/:weekStart/:dayIndex/:slot', async (req, res) => {
  const db = getDb();
  const { weekStart, dayIndex, slot } = req.params;
  const { confirmed } = req.body;
  await db.execute({
    sql: `INSERT OR REPLACE INTO meal_confirmations (week_start, day_index, meal_slot, confirmed, confirmed_at)
          VALUES (?, ?, ?, ?, ?)`,
    args: [weekStart, parseInt(dayIndex, 10), slot, confirmed ? 1 : 0, confirmed ? new Date().toISOString() : null],
  });
  res.json({ ok: true });
});

module.exports = router;
