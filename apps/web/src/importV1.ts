import { macrosSchema, toLocalDate } from "@calorie-tracker/shared";
import { z } from "zod";
import type { BackupData } from "./backup";

const v1Food = {
  ...macrosSchema.shape,
  name: z.string().min(1),
  categoryId: z.string().optional(),
};

export const v1BackupSchema = z.object({
  goals: macrosSchema,
  entries: z.array(
    z.object({
      ...v1Food,
      id: z.number(),
      quantity: z.number().positive().default(1),
      timestamp: z.number(),
    }),
  ),
  presetFoods: z.array(z.object(v1Food)),
  categories: z.array(z.object({ id: z.string(), name: z.string().min(1) })),
  exportDate: z.iso.datetime(),
});

/**
 * Makes a UUID from v1 data, so the same item gets the same ID on every device.
 * Random IDs would create duplicates if two devices imported the same file and then synced.
 */
async function v1Id(type: string, key: string | number): Promise<string> {
  const input = new TextEncoder().encode(`v1:${type}:${key}`);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input)).slice(0, 16);

  // Mark it as a version 8 UUID, the version for custom formats.
  bytes[6] = (bytes[6]! & 0x0f) | 0x80;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

export async function convertV1(v1: z.infer<typeof v1BackupSchema>): Promise<BackupData> {
  const exportedAt = new Date(v1.exportDate);
  const updatedAt = exportedAt.toISOString();
  const effectiveFrom = toLocalDate(exportedAt);

  // v1 used a fake "default" category. v2 uses null for uncategorized.
  const v1Categories = v1.categories.filter((category) => category.id !== "default");
  const v1CategoryIds = new Set(v1Categories.map((category) => category.id));

  async function convertCategoryId(id: string | undefined): Promise<string | null> {
    return id !== undefined && v1CategoryIds.has(id) ? v1Id("category", id) : null;
  }

  return {
    categories: await Promise.all(
      v1Categories.map(async ({ id, name }) => ({
        id: await v1Id("category", id),
        name,
        updatedAt,
        deletedAt: null,
      })),
    ),
    presetFoods: await Promise.all(
      v1.presetFoods.map(async ({ categoryId, ...food }) => ({
        ...food,
        // v1 presets have no ID, but their names are unique.
        id: await v1Id("preset", food.name),
        categoryId: await convertCategoryId(categoryId),
        updatedAt,
        deletedAt: null,
      })),
    ),
    entries: await Promise.all(
      v1.entries.map(async ({ id, categoryId, timestamp, ...food }) => ({
        ...food,
        id: await v1Id("entry", id),
        categoryId: await convertCategoryId(categoryId),
        date: toLocalDate(new Date(timestamp)),
        loggedAt: new Date(timestamp).toISOString(),
        updatedAt,
        deletedAt: null,
      })),
    ),
    // v1 doesn't say when the goal was set, so only use it from the export date.
    goals: [
      {
        ...v1.goals,
        id: await v1Id("goal", effectiveFrom),
        effectiveFrom,
        updatedAt,
        deletedAt: null,
      },
    ],
  };
}
