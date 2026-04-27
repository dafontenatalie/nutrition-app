const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

const CATEGORY_KEYWORDS = {
  produce: ['vegetable','fruit','herb','greens','spinach','kale','broccoli','tomato','onion',
            'garlic','pepper','cucumber','lettuce','avocado','lemon','lime','banana','apple',
            'berry','berries','mushroom','zucchini','squash','sweet potato','carrot','celery',
            'asparagus','edamame','corn','peas'],
  protein: ['chicken','beef','pork','salmon','tuna','shrimp','fish','tofu','tempeh','egg',
            'turkey','lamb','steak','ground beef','ground turkey','cod','halibut','sardine'],
  dairy: ['milk','cheese','yogurt','cream','butter','ghee','cottage cheese','mozzarella',
          'parmesan','feta','greek yogurt','ricotta','cheddar','brie'],
  grains: ['rice','pasta','bread','oat','quinoa','flour','wrap','tortilla','noodle',
           'couscous','barley','cracker','cereal','bagel','pita','sourdough'],
  pantry: ['oil','sauce','vinegar','soy sauce','spice','seasoning','salt','sugar','honey',
           'maple','cocoa','vanilla','baking','broth','stock','coconut milk','tomato paste',
           'can','canned','bean','lentil','chickpea','nut','seed','almond','walnut','tahini',
           'peanut','cashew','protein powder','collagen'],
};

function categorize(item) {
  const lower = item.toLowerCase();
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some(kw => lower.includes(kw))) return cat;
  }
  return 'other';
}

function parseIngredients(text) {
  if (!text) return [];
  return text
    .split(/[\n,;]+/)
    .map(s => s.trim().replace(/^\d+[\s./]*\w*\s+/, '').trim()) // strip quantities
    .filter(s => s.length > 1 && s.length < 80);
}

router.get('/grocery/:weekStart', (req, res) => {
  const db = getDb();
  const meals = db.prepare(`
    SELECT r.ingredients, r.name AS recipe_name
    FROM meal_plans mp
    JOIN recipes r ON mp.recipe_id = r.id
    WHERE mp.week_start = ?
  `).all(req.params.weekStart);

  const seen = new Set();
  const items = [];

  meals.forEach(meal => {
    parseIngredients(meal.ingredients).forEach(item => {
      const key = item.toLowerCase().replace(/[^a-z0-9]/g, '_').substring(0, 60);
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ item, key, category: categorize(item), recipe: meal.recipe_name });
      }
    });
  });

  const checks = db.prepare(
    'SELECT item_key, checked FROM grocery_checks WHERE week_start = ?'
  ).all(req.params.weekStart);
  const checkMap = Object.fromEntries(checks.map(c => [c.item_key, Boolean(c.checked)]));

  const grouped = {};
  items.forEach(i => {
    if (!grouped[i.category]) grouped[i.category] = [];
    grouped[i.category].push({ ...i, checked: checkMap[i.key] || false });
  });

  const ORDER = ['produce', 'protein', 'dairy', 'grains', 'pantry', 'other'];
  const result = ORDER
    .filter(cat => grouped[cat])
    .map(cat => ({
      category: cat,
      items: grouped[cat].sort((a, b) => a.item.localeCompare(b.item)),
    }));

  res.json(result);
});

router.post('/grocery/:weekStart/check', (req, res) => {
  const db = getDb();
  const { itemKey, checked } = req.body;
  db.prepare(`
    INSERT OR REPLACE INTO grocery_checks (week_start, item_key, checked)
    VALUES (?, ?, ?)
  `).run(req.params.weekStart, itemKey, checked ? 1 : 0);
  res.json({ ok: true });
});

module.exports = router;
