const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack', 'dessert'];

const SLOT_TARGETS = {
  breakfast: { calories: 280, protein: 28 },
  lunch:     { calories: 350, protein: 28 },
  dinner:    { calories: 390, protein: 28 },
  snack:     { calories: 280, protein: 22 },
  dessert:   { calories: 100, protein: 0  },
};

const DAILY_CAL_TARGET  = 1480;
const DAILY_CAL_TOL     = 100;
const DAILY_PROT_MIN    = 108;
const MAX_USES_PER_WEEK = 1;
const MAX_PROTEIN_TYPES = 3;

function pickAllowedProteins(recipes, preferred = []) {
  if (preferred.length > 0) return new Set(preferred.slice(0, MAX_PROTEIN_TYPES));
  const counts = {};
  recipes.filter(r => r.nutritionist_approved).forEach(r => {
    if (r.protein_type) counts[r.protein_type] = (counts[r.protein_type] || 0) + 1;
  });
  return new Set(
    Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_PROTEIN_TYPES)
      .map(([t]) => t)
  );
}

function generateWeeklyPlan(recipes, preferredProteins = []) {
  const approved = recipes.filter(r => r.nutritionist_approved);
  const allowedProteins = pickAllowedProteins(recipes, preferredProteins);

  // Lunch and dinner share a pool so limited recipe counts don't cause repeats every day
  const lunchDinnerPool = approved.filter(r => r.type === 'lunch' || r.type === 'dinner');
  const bySlot = {};
  SLOTS.forEach(slot => {
    bySlot[slot] = (slot === 'lunch' || slot === 'dinner')
      ? lunchDinnerPool
      : approved.filter(r => r.type === slot);
  });

  const usageCount = {};
  const weekPlan = [];

  for (let day = 0; day < 7; day++) {
    let dailyCal = 0;
    let dailyProt = 0;
    let prevProtein = null;
    const dayMeals = {};

    for (const slot of SLOTS) {
      const pool = bySlot[slot];
      if (!pool || pool.length === 0) continue;

      // Calorie compensation: scale slot target to remaining daily budget
      const remainingSlots = SLOTS.slice(SLOTS.indexOf(slot));
      const defaultRemaining = remainingSlots.reduce((s, sl) => s + SLOT_TARGETS[sl].calories, 0);
      const actualRemaining  = DAILY_CAL_TARGET - dailyCal;
      const factor = defaultRemaining > 0 ? actualRemaining / defaultRemaining : 1;
      const adjustedTarget = Math.round(SLOT_TARGETS[slot].calories * factor);

      // Prefer recipes not yet used this week; fall back to least-used if pool is small
      const underLimit = pool.filter(r => (usageCount[r.id] || 0) < MAX_USES_PER_WEEK);
      const fallbackPool = underLimit.length ? underLimit : [...pool].sort(
        (a, b) => (usageCount[a.id] || 0) - (usageCount[b.id] || 0)
      );

      let candidates = fallbackPool.filter(r =>
        (!r.protein_type || allowedProteins.has(r.protein_type)) &&
        (!r.protein_type || r.protein_type !== prevProtein)
      );
      if (!candidates.length) candidates = fallbackPool.filter(r =>
        !r.protein_type || allowedProteins.has(r.protein_type)
      );
      if (!candidates.length) candidates = fallbackPool;

      candidates.sort((a, b) =>
        Math.abs((a.calories ?? adjustedTarget) - adjustedTarget) -
        Math.abs((b.calories ?? adjustedTarget) - adjustedTarget)
      );

      const chosen = candidates[0];
      dayMeals[slot] = {
        id: chosen.id,
        name: chosen.name,
        calories: chosen.calories ?? null,
        protein:  chosen.protein  ?? null,
        carbs:    chosen.carbs    ?? null,
        fat:      chosen.fat      ?? null,
        protein_type: chosen.protein_type ?? null,
      };

      dailyCal  += chosen.calories || 0;
      dailyProt += chosen.protein  || 0;
      prevProtein = chosen.protein_type || prevProtein;
      usageCount[chosen.id] = (usageCount[chosen.id] || 0) + 1;
    }

    weekPlan.push({
      day_index: day,
      meals: dayMeals,
      totals: {
        calories:    Math.round(dailyCal),
        protein:     Math.round(dailyProt),
        calories_ok: Math.abs(dailyCal - DAILY_CAL_TARGET) <= DAILY_CAL_TOL,
        protein_ok:  dailyProt >= DAILY_PROT_MIN,
      },
    });
  }

  return weekPlan;
}

function findSwapOptions(recipes, slot, dayIndex, currentRecipeId, currentWeekPlan) {
  const approved = recipes.filter(r => r.nutritionist_approved && r.type === slot);

  const usageCount = {};
  currentWeekPlan.forEach(e => {
    if (e.recipe_id) usageCount[e.recipe_id] = (usageCount[e.recipe_id] || 0) + 1;
  });

  const weekProteins = new Set(currentWeekPlan.map(e => e.protein_type).filter(Boolean));

  const prevSlotIdx = SLOTS.indexOf(slot) - 1;
  let prevProtein = null;
  if (prevSlotIdx >= 0) {
    const prev = currentWeekPlan.find(
      e => e.day_index === dayIndex && e.meal_slot === SLOTS[prevSlotIdx]
    );
    if (prev) prevProtein = prev.protein_type;
  }

  return approved
    .filter(r => {
      if (r.id === currentRecipeId) return false;
      if ((usageCount[r.id] || 0) >= MAX_USES_PER_WEEK) return false;
      if (r.protein_type && r.protein_type === prevProtein) return false;
      if (r.protein_type && weekProteins.size >= MAX_PROTEIN_TYPES && !weekProteins.has(r.protein_type)) return false;
      return true;
    })
    .sort((a, b) =>
      Math.abs((a.calories ?? SLOT_TARGETS[slot].calories) - SLOT_TARGETS[slot].calories) -
      Math.abs((b.calories ?? SLOT_TARGETS[slot].calories) - SLOT_TARGETS[slot].calories)
    )
    .slice(0, 6)
    .map(r => ({ id: r.id, name: r.name, calories: r.calories, protein: r.protein, protein_type: r.protein_type }));
}

module.exports = { generateWeeklyPlan, findSwapOptions, SLOT_TARGETS, SLOTS };
