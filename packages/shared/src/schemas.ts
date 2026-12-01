import { z } from "zod";
import type { Category, Entry, Goal, Macros, PresetFood } from "./types";

// Types don't exist at runtime, so these check data that comes from outside the app.
// Each schema is also compared with its type in types.ts during the type-check.

/** Stops very long names from filling the database or using up the LLM limit. */
export const MAX_NAME_LENGTH = 200;

/** Always has milliseconds, so times can be compared as text. */
const time = z.iso.datetime({ precision: 3 });
const amount = z.number().nonnegative();
const name = z.string().min(1).max(MAX_NAME_LENGTH);

const syncFields = {
  id: z.uuid(),
  updatedAt: time,
  deletedAt: time.nullable(),
};

export const macrosSchema = z.object({
  calories: amount,
  protein: amount,
  carbs: amount,
  fat: amount,
}) satisfies z.ZodType<Macros>;

export const categorySchema: z.ZodType<Category> = z.object({
  ...syncFields,
  name,
});

export const presetFoodSchema: z.ZodType<PresetFood> = z.object({
  ...syncFields,
  ...macrosSchema.shape,
  name,
  categoryId: z.uuid().nullable(),
});

export const entrySchema: z.ZodType<Entry> = z.object({
  ...syncFields,
  ...macrosSchema.shape,
  name,
  quantity: z.number().positive(),
  categoryId: z.uuid().nullable(),
  date: z.iso.date(),
  loggedAt: time,
});

export const goalSchema: z.ZodType<Goal> = z.object({
  ...syncFields,
  ...macrosSchema.shape,
  effectiveFrom: z.iso.date(),
});
