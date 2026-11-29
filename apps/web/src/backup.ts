import {
  categorySchema,
  entrySchema,
  goalSchema,
  presetFoodSchema,
  type SyncFields,
} from "@calorie-tracker/shared";
import type { Table } from "dexie";
import { z } from "zod";
import { db } from "./db";
import { convertV1, v1BackupSchema } from "./importV1";
import { addToOutbox } from "./outbox";

const dataShape = {
  categories: z.array(categorySchema),
  presetFoods: z.array(presetFoodSchema),
  entries: z.array(entrySchema),
  goals: z.array(goalSchema),
};

const dataSchema = z.object(dataShape);
const v2BackupSchema = z.object({ version: z.literal(2), ...dataShape });

export type BackupData = z.infer<typeof dataSchema>;

/** How many items of each type were added. */
export type ImportCounts = Record<keyof BackupData, number>;

/** Includes deleted items, so restoring a backup doesn't bring them back. */
export async function createBackup(): Promise<string> {
  // One transaction, so nothing changes while the backup is being made.
  const data = await db.transaction("r", db.tables, async (): Promise<BackupData> => ({
    categories: await db.categories.toArray(),
    presetFoods: await db.presetFoods.toArray(),
    entries: await db.entries.toArray(),
    goals: await db.goals.toArray(),
  }));

  return JSON.stringify({ version: 2, ...data }, null, 2);
}

/** Reads a v1 or v2 backup. Throws an error if the file isn't valid. */
async function parseBackup(text: string): Promise<BackupData> {
  const json: unknown = JSON.parse(text);

  const v2 = v2BackupSchema.safeParse(json);
  if (v2.success) return v2.data;

  // Check the result too, because v1 allowed some values that v2 doesn't.
  return dataSchema.parse(await convertV1(v1BackupSchema.parse(json)));
}

/** Adds items that aren't in the table yet. Existing items, even deleted ones, don't change. */
async function addMissing<T extends SyncFields>(
  table: Table<T, string>,
  items: T[],
): Promise<number> {
  const existing = await table.bulkGet(items.map((item) => item.id));
  const missing = items.filter((_, index) => existing[index] === undefined);
  await table.bulkAdd(missing);
  await addToOutbox(table, missing);
  return missing.length;
}

export async function importBackup(text: string): Promise<ImportCounts> {
  // Check the whole file before saving anything.
  const data = await parseBackup(text);

  // If one part fails, nothing is saved.
  return db.transaction("rw", db.tables, async () => ({
    categories: await addMissing(db.categories, data.categories),
    presetFoods: await addMissing(db.presetFoods, data.presetFoods),
    entries: await addMissing(db.entries, data.entries),
    goals: await addMissing(db.goals, data.goals),
  }));
}
