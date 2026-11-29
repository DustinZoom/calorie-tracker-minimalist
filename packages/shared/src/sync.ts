import { z } from "zod";
import { categorySchema, entrySchema, goalSchema, presetFoodSchema } from "./schemas";

/** The most items in one upload or download. Larger syncs use several requests. */
export const MAX_SYNC_ITEMS = 500;

/** All the data that syncs. Backups use this too. */
export const syncDataSchema = z.object({
  categories: z.array(categorySchema),
  presetFoods: z.array(presetFoodSchema),
  entries: z.array(entrySchema),
  goals: z.array(goalSchema),
});

export type SyncData = z.infer<typeof syncDataSchema>;

export const uploadSchema = syncDataSchema.refine(
  (data) => Object.values(data).reduce((total, items) => total + items.length, 0) <= MAX_SYNC_ITEMS,
  `An upload can have up to ${MAX_SYNC_ITEMS} items`,
);

export const uploadResultSchema = z.object({
  /** Items the server didn't change because its version was newer or had the same time. */
  kept: syncDataSchema,
});

export type UploadResult = z.infer<typeof uploadResultSchema>;

export const downloadResultSchema = z.object({
  changes: syncDataSchema,
  /** The last version included. Send it as `after` in the next download. */
  cursor: z.number().int().nonnegative(),
  hasMore: z.boolean(),
});

export type DownloadResult = z.infer<typeof downloadResultSchema>;
