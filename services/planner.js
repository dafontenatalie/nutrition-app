const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'];
const DAILY_CALORIE_TARGET = 1480;
const DAILY_PROTEIN_TARGET = 108;
const MAX_USES_PER_WEEK = 4;
const MAX_PROTEIN_TYPES = 2;

const SLOT_CALORIE_TARGETS = {
  breakfast: 320,
  lunch: 400,
  dinner: 480,
  snack: 150,
  dessert: 130,
};

function generateWeeklyPlan(recipes) {
  const bySlot = {};
  SLOTS.forEach(slot => {
    bySlot[slot] = recipes.filter(r => r.type === slot);
  });

  // Pick top 2 protein types by recipe count
  const proteinCounts = {};
  recipes.forEach(r => {
    if (r.protein_type) proteinCounts[r.protein_type] = (proteinCounts[r.protein_type] || 0) + 1;
  });
  const allowedProteins = new Set(
    Object.entries(proteinCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_PROTEIN_TYPES)
      .map(([type]) => type)
  );

  const usageCount = {};
  const weekPlan = [];

  for (let day = 0; day < 7; day++) {
    const dayPlan = { day_index: day, meals: {} };
    let dailyCal = 0;
    let dailyProt = 0;
    let prevProtein = null;

    for (const slot of SLOTS) {
      const pool = bySlot[slot];
      if (!pool || pool.length === 0) continue;

      const slotsLeft = SLOTS.slice(SLOTS.indexOf(slot)).length;
      const calBudget = (DAILY_CALORIE_TARGET - dailyCal) / slotsLeft;

      // Primary candidates: protein type + consecutive constraints
      let candidates = pool.filter(r => {
        if ((usageCount[r.id] || 0) >= MAX_USES_PER_WEEK) return false;
        if (r.protein_type && !allowedProteins.has(r.protein_type)) return false;
        if (r.protein_type && r.protein_type === prevProtein) return false;
        return true;
      });

      // Fallback 1: relax consecutive constraint
      if (candidates.length === 0) {
        candidates = pool.filter(r => {
          if ((usageCount[r.id] || 0) >= MAX_USES_PER_WEEK) return false;
          if (r.protein_type && !allowedProteins.has(r.protein_type)) return false;
          return true;
        });
      }

      // Fallback 2: use any available recipe for this slot
      if (candidates.length === 0) candidates = [...pool];

      // Score by proximity to calorie budget
      candidates.sort((a, b) => {
        const aCal = a.calories ?? SLOT_CALORIE_TARGETS[slot];
        const bCal = b.calories ?? SLOT_CALORIE_TARGETS[slot];
        return Math.abs(aCal - calBudget) - Math.abs(bCal - calBudget);
      });

      const chosen = candidates[0];
      dayPlan.meals[slot] = chosen.id;
      dailyCal += chosen.calories || 0;
      dailyProt += chosen.protein || 0;
      prevProtein = chosen.protein_type || prevProtein;
      usageCount[chosen.id] = (usageCount[chosen.id] || 0) + 1;
    }

    dayPlan.total_calories = Math.round(dailyCal);
    dayPlan.total_protein = Math.round(dailyProt);
    dayPlan.protein_goal_met = dailyProt >= DAILY_PROTEIN_TARGET;
    weekPlan.push(dayPlan);
  }

  return weekPlan;
}

module.exports = { generateWeeklyPlan };
