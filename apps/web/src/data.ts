import { toLocalDate, type Macros, type SyncFields } from "@calorie-tracker/shared";
import { db } from "./db";

interface FoodInput extends Macros {
  name: string;
  quantity: number;
  categoryId: string | null;
}

function newSyncFields(now: Date): SyncFields {
  return { id: crypto.randomUUID(), updatedAt: now.toISOString(), deletedAt: null };
}

/** Marks an item as deleted so the delete can sync later. */
function deletedNow() {
  const now = new Date().toISOString();
  return { deletedAt: now, updatedAt: now };
}

/**
 * Logs a food today and can also save it as a preset.
 * Both are saved together, so trying again after an error can't log the food twice.
 */
export async function logFood({ quantity, ...food }: FoodInput, saveAsPreset: boolean) {
  const now = new Date();

  await db.transaction("rw", db.entries, db.presetFoods, async () => {
    await db.entries.add({
      ...newSyncFields(now),
      ...food,
      quantity,
      date: toLocalDate(now),
      loggedAt: now.toISOString(),
    });

    if (!saveAsPreset) return;

    // Same as v1: saving a preset with the same name updates it.
    const existing = await db.presetFoods
      .filter((preset) => preset.deletedAt === null && preset.name === food.name)
      .first();

    if (existing) {
      await db.presetFoods.update(existing.id, { ...food, updatedAt: now.toISOString() });
    } else {
      await db.presetFoods.add({ ...newSyncFields(now), ...food });
    }
  });
}

export async function deleteEntry(id: string) {
  await db.entries.update(id, deletedNow());
}

export async function deletePreset(id: string) {
  await db.presetFoods.update(id, deletedNow());
}

export async function setPresetCategory(id: string, categoryId: string | null) {
  await db.presetFoods.update(id, { categoryId, updatedAt: new Date().toISOString() });
}

export async function addCategory(name: string) {
  await db.categories.add({ ...newSyncFields(new Date()), name });
}

/** Deletes a category and makes its presets uncategorized. */
export async function deleteCategory(id: string) {
  const changes = deletedNow();

  await db.transaction("rw", db.categories, db.presetFoods, async () => {
    await db.categories.update(id, changes);
    await db.presetFoods
      .filter((preset) => preset.deletedAt === null && preset.categoryId === id)
      .modify({ categoryId: null, updatedAt: changes.updatedAt });
  });
}

/** Sets the goal from today. Changing it again today updates the same goal. */
export async function saveGoal(macros: Macros) {
  const now = new Date();
  const today = toLocalDate(now);

  await db.transaction("rw", db.goals, async () => {
    const existing = await db.goals
      .filter((goal) => goal.deletedAt === null && goal.effectiveFrom === today)
      .first();

    if (existing) {
      await db.goals.update(existing.id, { ...macros, updatedAt: now.toISOString() });
    } else {
      await db.goals.add({ ...newSyncFields(now), ...macros, effectiveFrom: today });
    }
  });
}
