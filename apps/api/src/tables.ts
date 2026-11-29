import type { Category, Entry, Goal, PresetFood } from "@calorie-tracker/shared";

/** The SQL for one synced table. */
export interface SyncTable<T> {
  /**
   * Adds an item, or updates it if this version is newer. Otherwise, it changes nothing.
   * $1 is the user ID and $2 is the new version number. The rest come from `values`.
   */
  save: string;
  values: (item: T) => unknown[];
  /** Must always be followed by a filter for the user. */
  select: string;
}

export const categoriesTable: SyncTable<Category> = {
  save: `
    INSERT INTO categories (user_id, version, id, name, updated_at, deleted_at)
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (user_id, id) DO UPDATE SET
      version = EXCLUDED.version,
      name = EXCLUDED.name,
      updated_at = EXCLUDED.updated_at,
      deleted_at = EXCLUDED.deleted_at
    WHERE categories.updated_at < EXCLUDED.updated_at`,
  values: (item) => [item.id, item.name, item.updatedAt, item.deletedAt],
  select: `
    SELECT version, id, name, updated_at AS "updatedAt", deleted_at AS "deletedAt"
    FROM categories`,
};

export const presetFoodsTable: SyncTable<PresetFood> = {
  save: `
    INSERT INTO preset_foods (
      user_id, version, id, name, calories, protein, carbs, fat,
      category_id, updated_at, deleted_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (user_id, id) DO UPDATE SET
      version = EXCLUDED.version,
      name = EXCLUDED.name,
      calories = EXCLUDED.calories,
      protein = EXCLUDED.protein,
      carbs = EXCLUDED.carbs,
      fat = EXCLUDED.fat,
      category_id = EXCLUDED.category_id,
      updated_at = EXCLUDED.updated_at,
      deleted_at = EXCLUDED.deleted_at
    WHERE preset_foods.updated_at < EXCLUDED.updated_at`,
  values: (item) => [
    item.id,
    item.name,
    item.calories,
    item.protein,
    item.carbs,
    item.fat,
    item.categoryId,
    item.updatedAt,
    item.deletedAt,
  ],
  select: `
    SELECT version, id, name, calories, protein, carbs, fat,
      category_id AS "categoryId", updated_at AS "updatedAt", deleted_at AS "deletedAt"
    FROM preset_foods`,
};

export const entriesTable: SyncTable<Entry> = {
  save: `
    INSERT INTO entries (
      user_id, version, id, name, calories, protein, carbs, fat,
      quantity, category_id, date, logged_at, updated_at, deleted_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
    ON CONFLICT (user_id, id) DO UPDATE SET
      version = EXCLUDED.version,
      name = EXCLUDED.name,
      calories = EXCLUDED.calories,
      protein = EXCLUDED.protein,
      carbs = EXCLUDED.carbs,
      fat = EXCLUDED.fat,
      quantity = EXCLUDED.quantity,
      category_id = EXCLUDED.category_id,
      date = EXCLUDED.date,
      logged_at = EXCLUDED.logged_at,
      updated_at = EXCLUDED.updated_at,
      deleted_at = EXCLUDED.deleted_at
    WHERE entries.updated_at < EXCLUDED.updated_at`,
  values: (item) => [
    item.id,
    item.name,
    item.calories,
    item.protein,
    item.carbs,
    item.fat,
    item.quantity,
    item.categoryId,
    item.date,
    item.loggedAt,
    item.updatedAt,
    item.deletedAt,
  ],
  select: `
    SELECT version, id, name, calories, protein, carbs, fat, quantity,
      category_id AS "categoryId", date, logged_at AS "loggedAt",
      updated_at AS "updatedAt", deleted_at AS "deletedAt"
    FROM entries`,
};

export const goalsTable: SyncTable<Goal> = {
  save: `
    INSERT INTO goals (
      user_id, version, id, calories, protein, carbs, fat,
      effective_from, updated_at, deleted_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (user_id, id) DO UPDATE SET
      version = EXCLUDED.version,
      calories = EXCLUDED.calories,
      protein = EXCLUDED.protein,
      carbs = EXCLUDED.carbs,
      fat = EXCLUDED.fat,
      effective_from = EXCLUDED.effective_from,
      updated_at = EXCLUDED.updated_at,
      deleted_at = EXCLUDED.deleted_at
    WHERE goals.updated_at < EXCLUDED.updated_at`,
  values: (item) => [
    item.id,
    item.calories,
    item.protein,
    item.carbs,
    item.fat,
    item.effectiveFrom,
    item.updatedAt,
    item.deletedAt,
  ],
  select: `
    SELECT version, id, calories, protein, carbs, fat,
      effective_from AS "effectiveFrom", updated_at AS "updatedAt", deleted_at AS "deletedAt"
    FROM goals`,
};
