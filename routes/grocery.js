const express = require('express');
const router = express.Router();
const { getDb } = require('../db/database');

// Ordered list: first match wins per recipe
const INGREDIENT_RULES = [
  // Proteins
  { re: /\bsalmon\b/i,                       item: 'Salmon',              cat: 'protein' },
  { re: /\btrout\b/i,                        item: 'Trout',               cat: 'protein' },
  { re: /\btuna\b/i,                         item: 'Tuna',                cat: 'protein' },
  { re: /\bdorada|dourada|sea.?bass|seabass/i,item: 'Sea bass',           cat: 'protein' },
  { re: /\bhake|merluza|cod\b/i,             item: 'White fish',          cat: 'protein' },
  { re: /\bshrimp|prawn|gamba/i,             item: 'Shrimp',              cat: 'protein' },
  { re: /\bchicken\b/i,                      item: 'Chicken',             cat: 'protein' },
  { re: /\bturkey\b/i,                       item: 'Turkey',              cat: 'protein' },
  { re: /\bbeef|steak|ternera/i,             item: 'Beef',                cat: 'protein' },
  { re: /\bpork|cerdo|bacon\b/i,             item: 'Pork',                cat: 'protein' },
  { re: /\blamb\b/i,                         item: 'Lamb',                cat: 'protein' },
  { re: /\btofu\b/i,                         item: 'Tofu',                cat: 'protein' },
  { re: /\btempeh\b/i,                       item: 'Tempeh',              cat: 'protein' },
  { re: /\begg|omelette|omelet|frittata|quiche/i, item: 'Eggs',          cat: 'dairy'   },
  // Dairy / Alternatives
  { re: /\bgr(ee)?k? yogh?urt|yogh?urt\b/i, item: 'Greek yogurt',        cat: 'dairy'   },
  { re: /\bkefir\b/i,                        item: 'Kefir',               cat: 'dairy'   },
  { re: /\bmilk\b/i,                         item: 'Milk',                cat: 'dairy'   },
  { re: /\bcheese|mozzarella|parmesan|feta|ricotta/i, item: 'Cheese',    cat: 'dairy'   },
  { re: /\bcottage cheese/i,                 item: 'Cottage cheese',      cat: 'dairy'   },
  { re: /\boat.?milk\b/i,                    item: 'Oat milk',            cat: 'dairy'   },
  { re: /\balmond.?milk\b/i,                 item: 'Almond milk',         cat: 'dairy'   },
  // Grains
  { re: /\bquinoa\b/i,                       item: 'Quinoa',              cat: 'grains'  },
  { re: /\brown rice|white rice|\brice\b/i,  item: 'Rice',                cat: 'grains'  },
  { re: /\bpasta|noodle|spaghetti|penne/i,   item: 'Pasta',               cat: 'grains'  },
  { re: /\boatmeal|\boats?\b|granola/i,       item: 'Oats',                cat: 'grains'  },
  { re: /\bsourdough|bread\b/i,              item: 'Bread',               cat: 'grains'  },
  { re: /\bwrap|tortilla\b/i,                item: 'Wraps',               cat: 'grains'  },
  { re: /\bcouscous\b/i,                     item: 'Couscous',            cat: 'grains'  },
  { re: /\bbarley\b/i,                       item: 'Barley',              cat: 'grains'  },
  { re: /\bpita\b/i,                         item: 'Pita bread',          cat: 'grains'  },
  // Vegetables
  { re: /\bbroccoli\b/i,                     item: 'Broccoli',            cat: 'produce' },
  { re: /\bspinach\b/i,                      item: 'Spinach',             cat: 'produce' },
  { re: /\bkale\b/i,                         item: 'Kale',                cat: 'produce' },
  { re: /\basparagus\b/i,                    item: 'Asparagus',           cat: 'produce' },
  { re: /\bzucchini\b/i,                     item: 'Zucchini',            cat: 'produce' },
  { re: /\bsweet potato/i,                   item: 'Sweet potatoes',      cat: 'produce' },
  { re: /\btomato\b/i,                       item: 'Tomatoes',            cat: 'produce' },
  { re: /\bbell pepper|capsicum\b/i,         item: 'Bell peppers',        cat: 'produce' },
  { re: /\bonion\b/i,                        item: 'Onions',              cat: 'produce' },
  { re: /\bgarlic\b/i,                       item: 'Garlic',              cat: 'produce' },
  { re: /\bmushroom\b/i,                     item: 'Mushrooms',           cat: 'produce' },
  { re: /\bcucumber\b/i,                     item: 'Cucumber',            cat: 'produce' },
  { re: /\bcarrot\b/i,                       item: 'Carrots',             cat: 'produce' },
  { re: /\bcelery\b/i,                       item: 'Celery',              cat: 'produce' },
  { re: /\bstir.?fry\b/i,                    item: 'Stir-fry vegetables', cat: 'produce' },
  { re: /\bvegetable|veggie|roasted veg/i,   item: 'Mixed vegetables',    cat: 'produce' },
  { re: /\bsalad\b/i,                        item: 'Salad leaves',        cat: 'produce' },
  // Fruit
  { re: /\bberr(y|ies)|blueberr|strawberr|raspberry/i, item: 'Mixed berries', cat: 'fruit' },
  { re: /\bbanana\b/i,                       item: 'Bananas',             cat: 'fruit'   },
  { re: /\bavocado\b/i,                      item: 'Avocado',             cat: 'fruit'   },
  { re: /\bapple\b/i,                        item: 'Apples',              cat: 'fruit'   },
  { re: /\blemon\b/i,                        item: 'Lemon',               cat: 'fruit'   },
  { re: /\bmango\b/i,                        item: 'Mango',               cat: 'fruit'   },
  { re: /\bfig\b/i,                          item: 'Figs',                cat: 'fruit'   },
  // Pantry
  { re: /\blentil\b/i,                       item: 'Lentils',             cat: 'pantry'  },
  { re: /\bchickpea\b/i,                     item: 'Chickpeas',           cat: 'pantry'  },
  { re: /\bblack bean|kidney bean|\bbean\b/i,item: 'Beans',               cat: 'pantry'  },
  { re: /\bhummus\b/i,                       item: 'Hummus',              cat: 'pantry'  },
  { re: /\btahini\b/i,                       item: 'Tahini',              cat: 'pantry'  },
  { re: /\bpeanut butter\b/i,                item: 'Peanut butter',       cat: 'pantry'  },
  { re: /\balmond\b/i,                       item: 'Almonds',             cat: 'pantry'  },
  { re: /\bwalnut\b/i,                       item: 'Walnuts',             cat: 'pantry'  },
  { re: /\bcoconut\b/i,                      item: 'Coconut milk',        cat: 'pantry'  },
  { re: /\bolive oil\b/i,                    item: 'Olive oil',           cat: 'pantry'  },
  { re: /\bpesto\b/i,                        item: 'Pesto',               cat: 'pantry'  },
  { re: /\btomato sauce|marinara\b/i,        item: 'Tomato sauce',        cat: 'pantry'  },
  { re: /\bsoy sauce|tamari\b/i,             item: 'Soy sauce',           cat: 'pantry'  },
  { re: /\bprotein powder\b/i,               item: 'Protein powder',      cat: 'pantry'  },
  { re: /\bcollagen\b/i,                     item: 'Collagen powder',     cat: 'pantry'  },
];

const PROTEIN_TYPE_FALLBACK = {
  fish: { item: 'Fish', cat: 'protein' },
  chicken: { item: 'Chicken', cat: 'protein' },
  beef: { item: 'Beef', cat: 'protein' },
  pork: { item: 'Pork', cat: 'protein' },
  turkey: { item: 'Turkey', cat: 'protein' },
  shrimp: { item: 'Shrimp', cat: 'protein' },
  eggs: { item: 'Eggs', cat: 'dairy' },
  tofu: { item: 'Tofu', cat: 'protein' },
  legumes: { item: 'Legumes', cat: 'pantry' },
};

function extractIngredients(recipeName, proteinType) {
  const found = new Map();
  for (const { re, item, cat } of INGREDIENT_RULES) {
    if (re.test(recipeName) && !found.has(item)) {
      found.set(item, cat);
    }
  }
  const hasProtein = [...found.values()].some(c => c === 'protein') || found.has('Eggs');
  if (!hasProtein && proteinType) {
    const fb = PROTEIN_TYPE_FALLBACK[proteinType.toLowerCase()];
    if (fb && !found.has(fb.item)) found.set(fb.item, fb.cat);
  }
  if (found.size === 0) found.set(recipeName, 'pantry');
  return [...found.entries()].map(([item, cat]) => ({ item, cat }));
}

const CAT_ORDER = ['protein', 'produce', 'grains', 'dairy', 'fruit', 'pantry'];

router.get('/grocery/:weekStart', async (req, res) => {
  try {
    const db = getDb();
    const { weekStart } = req.params;

    const { rows: meals } = await db.execute({
      sql: `SELECT mp.day_index, mp.meal_slot, r.name, r.protein_type
            FROM meal_plans mp
            JOIN recipes r ON mp.recipe_id = r.id
            WHERE mp.week_start = ?`,
      args: [weekStart],
    });

    if (!meals.length) {
      return res.json({ noPlan: true, groups: [] });
    }

    const ingredientMap = {};
    const ingredientDays = {}; // tracks unique days per ingredient to avoid slot inflation
    meals.forEach(meal => {
      const ingredients = extractIngredients(meal.name, meal.protein_type);
      ingredients.forEach(({ item, cat }) => {
        const key = item.toLowerCase().replace(/[^a-z0-9]/g, '_');
        if (!ingredientMap[key]) {
          ingredientMap[key] = { key, item, category: cat, count: 0, recipes: [] };
          ingredientDays[key] = new Set();
        }
        // Count once per day, not once per slot — avoids double-counting lunch+dinner same day
        if (!ingredientDays[key].has(meal.day_index)) {
          ingredientDays[key].add(meal.day_index);
          ingredientMap[key].count++;
        }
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
