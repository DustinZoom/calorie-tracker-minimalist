import { nextUpdatedAt, toLocalDate, type Macros, type SyncFields } from "@calorie-tracker/shared";
import type { Table } from "dexie";
import { db } from "./db";
import { addToOutbox } from "./outbox";

interface FoodInput extends Macros {
  name: string;
  quantity: number;
  categoryId: string | null;
}

function newSyncFields(now: Date): SyncFields {
  return { id: crypto.randomUUID(), updatedAt: now.toISOString(), deletedAt: null };
}

// Every change in this file uses addItem or editItems, so it always goes in the outbox.

async function addItem<T extends SyncFields>(table: Table<T, string>, item: T) {
  await db.transaction("rw", table, db.outbox, async () => {
    await table.add(item);
    await addToOutbox(table, [item]);
  });
}

/** Changes items and makes sure each updatedAt moves forward. */
async function editItems<T extends SyncFields>(
  table: Table<T, string>,
  ids: string[],
  changes: Partial<Omit<T, "id" | "updatedAt">>,
) {
  await db.transaction("rw", table, db.outbox, async () => {
    const changed: T[] = [];

    await table
      .where("id")
      .anyOf(ids)
      .modify((item) => {
        Object.assign(item, changes, { updatedAt: nextUpdatedAt(item.updatedAt, new Date()) });
        changed.push(item);
      });

    await addToOutbox(table, changed);
  });
}

/** Marks an item as deleted so the delete can sync. */
async function deleteItem(table: Table<SyncFields, string>, id: string) {
  await editItems(table, [id], { deletedAt: new Date().toISOString() });
}

/**
 * Logs a food today and can also save it as a preset.
 * Both are saved together, so trying again after an error can't log the food twice.
 */
export async function logFood({ quantity, ...food }: FoodInput, saveAsPreset: boolean) {
  const now = new Date();

  await db.transaction("rw", db.entries, db.presetFoods, db.outbox, async () => {
    await addItem(db.entries, {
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
      await editItems(db.presetFoods, [existing.id], food);
    } else {
      await addItem(db.presetFoods, { ...newSyncFields(now), ...food });
    }
  });
}

export async function deleteEntry(id: string) {
  await deleteItem(db.entries, id);
}

export async function deletePreset(id: string) {
  await deleteItem(db.presetFoods, id);
}

export async function setPresetCategory(id: string, categoryId: string | null) {
  await editItems(db.presetFoods, [id], { categoryId });
}

export async function addCategory(name: string) {
  await addItem(db.categories, { ...newSyncFields(new Date()), name });
}

/** Deletes a category and makes its presets uncategorized. */
export async function deleteCategory(id: string) {
  await db.transaction("rw", db.categories, db.presetFoods, db.outbox, async () => {
    await deleteItem(db.categories, id);

    const presetIds = await db.presetFoods
      .filter((preset) => preset.deletedAt === null && preset.categoryId === id)
      .primaryKeys();
    await editItems(db.presetFoods, presetIds, { categoryId: null });
  });
}

/** Sets the goal from today. Changing it again today updates the same goal. */
export async function saveGoal(macros: Macros) {
  const now = new Date();
  const today = toLocalDate(now);

  await db.transaction("rw", db.goals, db.outbox, async () => {
    const existing = await db.goals
      .filter((goal) => goal.deletedAt === null && goal.effectiveFrom === today)
      .first();

    if (existing) {
      await editItems(db.goals, [existing.id], macros);
    } else {
      await addItem(db.goals, { ...newSyncFields(now), ...macros, effectiveFrom: today });
    }
  });
}
