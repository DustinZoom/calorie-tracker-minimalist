import type { Entry, Macros } from "./types";

/** Protein and carbs have 4 kcal per gram, and fat has 9. */
export function caloriesFromMacros({ protein, carbs, fat }: Omit<Macros, "calories">): number {
  return Math.round(protein * 4 + carbs * 4 + fat * 9);
}

/** Adds up entries, multiplying each one by its quantity. */
export function sumEntries(entries: Entry[]): Macros {
  const total: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 };

  for (const entry of entries) {
    total.calories += entry.calories * entry.quantity;
    total.protein += entry.protein * entry.quantity;
    total.carbs += entry.carbs * entry.quantity;
    total.fat += entry.fat * entry.quantity;
  }

  return total;
}
