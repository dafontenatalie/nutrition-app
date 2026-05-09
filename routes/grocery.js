const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

// amount = per-serving quantity; unit = display unit (g, ml, or plural label)
const INGREDIENT_RULES = [
  // Proteins
  { re: /\bsalmon\b/i,                        item: 'Salmon',              cat: 'protein', amount: 150, unit: 'g' },
  { re: /\btrucha|trout\b/i,                  item: 'Trout',               cat: 'protein', amount: 150, unit: 'g' },
  { re: /\btuna\b/i,                          item: 'Tuna',                cat: 'protein', amount: 120, unit: 'g' },
  { re: /\bdorada|dourada|sea.?bass|seabass/i,item: 'Sea bass',            cat: 'protein', amount: 150, unit: 'g' },
  { re: /\bhake|merluza|cod\b/i,              item: 'White fish',          cat: 'protein', amount: 150, unit: 'g' },
  { re: /\bshrimp|prawn|gamba/i,              item: 'Shrimp',              cat: 'protein', amount: 150, unit: 'g' },
  { re: /\bchicken\b/i,                       item: 'Chicken',             cat: 'protein', amount: 150, unit: 'g' },
  { re: /\bturkey\b/i,                        item: 'Turkey',              cat: 'protein', amount: 150, unit: 'g' },
  { re: /\bbeef|steak|ternera/i,              item: 'Beef',                cat: 'protein', amount: 150, unit: 'g' },
  { re: /\bpork|cerdo|bacon\b/i,              item: 'Pork',                cat: 'protein', amount: 150, unit: 'g' },
  { re: /\blamb\b/i,                          item: 'Lamb',                cat: 'protein', amount: 150, unit: 'g' },
  { re: /\btofu\b/i,                          item: 'Tofu',                cat: 'protein', amount: 200, unit: 'g' },
  { re: /\btempeh\b/i,                        item: 'Tempeh',              cat: 'protein', amount: 150, unit: 'g' },
  { re: /\begg|omelette|omelet|frittata|quiche/i, item: 'Eggs',           cat: 'dairy',   amount: 2,   unit: 'eggs' },
  // Dairy / Alternatives
  { re: /\bgr(ee)?k? yogh?urt|yogh?urt\b/i,  item: 'Greek yogurt',        cat: 'dairy',   amount: 200, unit: 'g' },
  { re: /\bkefir\b/i,                         item: 'Kefir',               cat: 'dairy',   amount: 250, unit: 'ml' },
  { re: /\bmilk\b/i,                          item: 'Milk',                cat: 'dairy',   amount: 250, unit: 'ml' },
  { re: /\bcottage cheese/i,                  item: 'Cottage cheese',      cat: 'dairy',   amount: 150, unit: 'g' },
  { re: /\bcheese|mozzarella|parmesan|feta|ricotta/i, item: 'Cheese',     cat: 'dairy',   amount: 40,  unit: 'g' },
  { re: /\boat.?milk\b/i,                     item: 'Oat milk',            cat: 'dairy',   amount: 250, unit: 'ml' },
  { re: /\balmond.?milk\b/i,                  item: 'Almond milk',         cat: 'dairy',   amount: 250, unit: 'ml' },
  // Grains
  { re: /\bquinoa\b/i,                        item: 'Quinoa',              cat: 'grains',  amount: 80,  unit: 'g' },
  { re: /\brown rice|white rice|\brice\b/i,   item: 'Rice',                cat: 'grains',  amount: 80,  unit: 'g' },
  { re: /\bpasta|noodle|spaghetti|penne/i,    item: 'Pasta',               cat: 'grains',  amount: 80,  unit: 'g' },
  { re: /\boatmeal|\boats?\b|granola/i,        item: 'Oats',                cat: 'grains',  amount: 80,  unit: 'g' },
  { re: /\bsourdough|bread\b/i,               item: 'Bread',               cat: 'grains',  amount: 2,   unit: 'slices' },
  { re: /\bwrap|tortilla\b/i,                 item: 'Wraps',               cat: 'grains',  amount: 1,   unit: 'wraps' },
  { re: /\bcouscous\b/i,                      item: 'Couscous',            cat: 'grains',  amount: 80,  unit: 'g' },
  { re: /\bbarley\b/i,                        item: 'Barley',              cat: 'grains',  amount: 80,  unit: 'g' },
  { re: /\bpita\b/i,                          item: 'Pita bread',          cat: 'grains',  amount: 1,   unit: 'pitas' },
  // Vegetables
  { re: /\bbroccoli\b/i,                      item: 'Broccoli',            cat: 'produce', amount: 150, unit: 'g' },
  { re: /\bspinach\b/i,                       item: 'Spinach',             cat: 'produce', amount: 100, unit: 'g' },
  { re: /\bkale\b/i,                          item: 'Kale',                cat: 'produce', amount: 100, unit: 'g' },
  { re: /\basparagus\b/i,                     item: 'Asparagus',           cat: 'produce', amount: 150, unit: 'g' },
  { re: /\bzucchini\b/i,                      item: 'Zucchini',            cat: 'produce', amount: 150, unit: 'g' },
  { re: /\bsweet potato/i,                    item: 'Sweet potatoes',      cat: 'produce', amount: 200, unit: 'g' },
  { re: /\btomato\b/i,                        item: 'Tomatoes',            cat: 'produce', amount: 150, unit: 'g' },
  { re: /\bbell pepper|capsicum\b/i,          item: 'Bell peppers',        cat: 'produce', amount: 1,   unit: 'peppers' },
  { re: /\bonion\b/i,                         item: 'Onions',              cat: 'produce', amount: 1,   unit: 'onions' },
  { re: /\bgarlic\b/i,                        item: 'Garlic',              cat: 'produce', amount: 1,   unit: 'bulbs' },
  { re: /\bmushroom\b/i,                      item: 'Mushrooms',           cat: 'produce', amount: 100, unit: 'g' },
  { re: /\bcucumber\b/i,                      item: 'Cucumber',            cat: 'produce', amount: 1,   unit: 'cucumbers' },
  { re: /\bcarrot\b/i,                        item: 'Carrots',             cat: 'produce', amount: 2,   unit: 'carrots' },
  { re: /\bcelery\b/i,                        item: 'Celery',              cat: 'produce', amount: 2,   unit: 'stalks' },
  { re: /\bcabbage\b/i,                       item: 'Cabbage',             cat: 'produce', amount: 150, unit: 'g' },
  { re: /\bedamame\b/i,                       item: 'Edamame',             cat: 'produce', amount: 100, unit: 'g' },
  { re: /\bpumpkin|butternut|squash\b/i,      item: 'Pumpkin',             cat: 'produce', amount: 150, unit: 'g' },
  { re: /\bpotato|potatoes\b/i,               item: 'Potatoes',            cat: 'produce', amount: 200, unit: 'g' },
  { re: /\bleek\b/i,                          item: 'Leeks',               cat: 'produce', amount: 100, unit: 'g' },
  { re: /\bstir.?fry\b/i,                     item: 'Stir-fry vegetables', cat: 'produce', amount: 200, unit: 'g' },
  { re: /\bvegetable|veggie|roasted veg/i,    item: 'Mixed vegetables',    cat: 'produce', amount: 200, unit: 'g' },
  { re: /\bsalad\b/i,                         item: 'Salad leaves',        cat: 'produce', amount: 80,  unit: 'g' },
  // Fruit
  { re: /\bberr(y|ies)|blueberr|strawberr|raspberry/i, item: 'Mixed berries', cat: 'fruit', amount: 150, unit: 'g' },
  { re: /\bbanana\b/i,                        item: 'Bananas',             cat: 'fruit',   amount: 1,   unit: 'bananas' },
  { re: /\bavocado\b/i,                       item: 'Avocado',             cat: 'fruit',   amount: 1,   unit: 'avocados' },
  { re: /\bapple\b/i,                         item: 'Apples',              cat: 'fruit',   amount: 1,   unit: 'apples' },
  { re: /\blemon\b/i,                         item: 'Lemon',               cat: 'fruit',   amount: 1,   unit: 'lemons' },
  { re: /\bmango\b/i,                         item: 'Mango',               cat: 'fruit',   amount: 1,   unit: 'mangos' },
  { re: /\bfig\b/i,                           item: 'Figs',                cat: 'fruit',   amount: 3,   unit: 'figs' },
  // Pantry
  { re: /\blentil\b/i,                        item: 'Lentils',             cat: 'pantry',  amount: 80,  unit: 'g' },
  { re: /\bchickpea\b/i,                      item: 'Chickpeas',           cat: 'pantry',  amount: 100, unit: 'g' },
  { re: /\bblack bean|kidney bean|\bbean\b/i, item: 'Beans',               cat: 'pantry',  amount: 100, unit: 'g' },
  { re: /\bhummus\b/i,                        item: 'Hummus',              cat: 'pantry',  amount: 100, unit: 'g' },
  { re: /\btahini\b/i,                        item: 'Tahini',              cat: 'pantry',  amount: 30,  unit: 'g' },
  { re: /\bpeanut butter\b/i,                 item: 'Peanut butter',       cat: 'pantry',  amount: 30,  unit: 'g' },
  { re: /\balmond\b/i,                        item: 'Almonds',             cat: 'pantry',  amount: 30,  unit: 'g' },
  { re: /\bwalnut\b/i,                        item: 'Walnuts',             cat: 'pantry',  amount: 30,  unit: 'g' },
  { re: /\bcoconut\b/i,                       item: 'Coconut milk',        cat: 'pantry',  amount: 200, unit: 'ml' },
  { re: /\bolive oil\b/i,                     item: 'Olive oil',           cat: 'pantry',  amount: 15,  unit: 'ml' },
  { re: /\bpesto\b/i,                         item: 'Pesto',               cat: 'pantry',  amount: 30,  unit: 'g' },
  { re: /\btomato sauce|marinara\b/i,         item: 'Tomato sauce',        cat: 'pantry',  amount: 100, unit: 'g' },
  { re: /\bsoy sauce|tamari\b/i,              item: 'Soy sauce',           cat: 'pantry',  amount: 15,  unit: 'ml' },
  { re: /\bprotein powder\b/i,                item: 'Protein powder',      cat: 'pantry',  amount: 30,  unit: 'g' },
  { re: /\bcollagen\b/i,                      item: 'Collagen powder',     cat: 'pantry',  amount: 10,  unit: 'g' },
];

const PROTEIN_TYPE_FALLBACK = {
  fish:     { item: 'Fish',    cat: 'protein', amount: 150, unit: 'g' },
  chicken:  { item: 'Chicken', cat: 'protein', amount: 150, unit: 'g' },
  beef:     { item: 'Beef',    cat: 'protein', amount: 150, unit: 'g' },
  pork:     { item: 'Pork',    cat: 'protein', amount: 150, unit: 'g' },
  turkey:   { item: 'Turkey',  cat: 'protein', amount: 150, unit: 'g' },
  shrimp:   { item: 'Shrimp',  cat: 'protein', amount: 150, unit: 'g' },
  eggs:     { item: 'Eggs',    cat: 'dairy',   amount: 2,   unit: 'eggs' },
  tofu:     { item: 'Tofu',    cat: 'protein', amount: 200, unit: 'g' },
  legumes:  { item: 'Legumes', cat: 'pantry',  amount: 100, unit: 'g' },
};

function extractIngredients(recipeName, proteinType) {
  const found = new Map(); // item → { cat, amount, unit }
  for (const { re, item, cat, amount, unit } of INGREDIENT_RULES) {
    if (re.test(recipeName) && !found.has(item)) {
      found.set(item, { cat, amount, unit });
    }
  }
  const hasProtein = [...found.values()].some(v => v.cat === 'protein') || found.has('Eggs');
  if (!hasProtein && proteinType) {
    const fb = PROTEIN_TYPE_FALLBACK[proteinType.toLowerCase()];
    if (fb && !found.has(fb.item)) found.set(fb.item, { cat: fb.cat, amount: fb.amount, unit: fb.unit });
  }
  if (found.size === 0) found.set(recipeName, { cat: 'pantry', amount: null, unit: null });
  return [...found.entries()].map(([item, { cat, amount, unit }]) => ({ item, cat, amount, unit }));
}

// Converts common kitchen units to g or ml for totalling
const UNIT_NORMALIZE = {
  g:    v => ({ amount: v,              unit: 'g'  }),
  kg:   v => ({ amount: v * 1000,       unit: 'g'  }),
  ml:   v => ({ amount: v,              unit: 'ml' }),
  l:    v => ({ amount: v * 1000,       unit: 'ml' }),
  tsp:  v => ({ amount: Math.round(v * 5),  unit: 'ml' }),
  tbsp: v => ({ amount: Math.round(v * 15), unit: 'ml' }),
  tbs:  v => ({ amount: Math.round(v * 15), unit: 'ml' }),
  cup:  v => ({ amount: Math.round(v * 240), unit: 'ml' }),
  cups: v => ({ amount: Math.round(v * 240), unit: 'ml' }),
};

// Parses Notion ingredient lines. Handles two formats:
//   "Ingredient name — 150g"  (name-first, Dourada style)
//   "2 whole eggs"            (quantity-first, inline style)
function parseIngredients(text) {
  if (!text) return null;
  const results = [];

  for (const raw of text.split('\n').map(s => s.trim()).filter(Boolean)) {
    if (/to taste|pinch|as needed|a few|splash|spray|handful/i.test(raw)) continue;

    let name, amount, unit;
    const dashParts = raw.split(/\s*[—–]\s*/);
    const firstIsNumber = /^\d/.test(dashParts[0]);

    if (dashParts.length >= 2 && !firstIsNumber) {
      // "Ingredient name — 150g" format
      name = dashParts[0].trim();
      const qtyStr = dashParts[1].trim();
      if (/to taste|pinch|as needed|a few|splash|spray/i.test(qtyStr)) continue;
      const m = qtyStr.match(/^(\d+(?:\.\d+)?)\s*(g|kg|ml|l|tsp|tbsp?|cups?)?/i);
      if (!m) continue;
      const rawUnit = m[2]?.toLowerCase();
      const rawQty = parseFloat(m[1]);
      if (rawUnit && UNIT_NORMALIZE[rawUnit]) {
        ({ amount, unit } = UNIT_NORMALIZE[rawUnit](rawQty));
      } else {
        amount = rawQty; unit = null;
      }
    } else {
      // "2 whole eggs" / "75g tuna in water ..." format — parse from start of line or first segment
      const segment = firstIsNumber ? dashParts[0].trim() : raw;
      const m = segment.match(/^(\d+(?:\.\d+)?)\s*(g|kg|ml|l|tsp|tbsp?|cups?)?\s+(.+)$/i);
      if (!m) continue;
      const rawQty = parseFloat(m[1]);
      const rawUnit = m[2]?.toLowerCase();
      name = m[3].trim();
      if (rawUnit && UNIT_NORMALIZE[rawUnit]) {
        ({ amount, unit } = UNIT_NORMALIZE[rawUnit](rawQty));
      } else {
        amount = rawQty; unit = null;
      }
    }

    let matched = false;
    for (const rule of INGREDIENT_RULES) {
      if (rule.re.test(name)) {
        results.push({ item: rule.item, cat: rule.cat, amount, unit: unit ?? rule.unit });
        matched = true;
        break;
      }
    }
    if (!matched) {
      const displayName = name.charAt(0).toUpperCase() + name.slice(1);
      results.push({ item: displayName, cat: 'produce', amount, unit: unit || null });
    }
  }

  return results.length > 0 ? results : null;
}

const CAT_ORDER = ['protein', 'produce', 'grains', 'dairy', 'fruit', 'pantry'];

router.get('/grocery/:weekStart', async (req, res) => {
  try {
    const db = getDb();
    const { weekStart } = req.params;

    const { rows: meals } = await db.execute({
      sql: `SELECT mp.day_index, mp.meal_slot, r.name, r.protein_type, r.ingredients
            FROM meal_plans mp
            JOIN recipes r ON mp.recipe_id = r.id
            WHERE mp.week_start = ?`,
      args: [weekStart],
    });

    if (!meals.length) {
      return res.json({ noPlan: true, groups: [] });
    }

    const ingredientMap = {};
    meals.forEach(meal => {
      const ingredients = parseIngredients(meal.ingredients)
        || extractIngredients(meal.name, meal.protein_type);
      ingredients.forEach(({ item, cat, amount, unit }) => {
        const key = item.toLowerCase().replace(/[^a-z0-9]/g, '_');
        if (!ingredientMap[key]) {
          ingredientMap[key] = { key, item, category: cat, count: 0, totalAmount: 0, unit: unit || null, recipes: [] };
        }
        ingredientMap[key].count++;
        if (amount) ingredientMap[key].totalAmount += amount;
        if (!ingredientMap[key].recipes.includes(meal.name)) {
          ingredientMap[key].recipes.push(meal.name);
        }
      });
    });

    const { rows: checks } = await db.execute({
      sql: 'SELECT item_key, checked FROM grocery_checks WHERE week_start = ?',
      args: [weekStart],
    });
    const checkMap = Object.fromEntries(checks.map(c => [c.item_key, Boolean(c.checked)]));

    const grouped = {};
    Object.values(ingredientMap).forEach(ing => {
      const cat = ing.category;
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push({ ...ing, checked: checkMap[ing.key] || false });
    });

    const result = CAT_ORDER
      .filter(cat => grouped[cat])
      .map(cat => ({
        category: cat,
        items: grouped[cat].sort((a, b) => a.item.localeCompare(b.item)),
      }));

    res.json({ noPlan: false, groups: result });
  } catch (err) {
    console.error('Grocery error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

router.post('/grocery/:weekStart/check', async (req, res) => {
  const db = getDb();
  const { itemKey, checked } = req.body;
  await db.execute({
    sql: `INSERT OR REPLACE INTO grocery_checks (week_start, item_key, checked) VALUES (?, ?, ?)`,
    args: [req.params.weekStart, itemKey, checked ? 1 : 0],
  });
  res.json({ ok: true });
});

module.exports = router;
