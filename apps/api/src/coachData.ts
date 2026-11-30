import type { FoodShare, Macros } from "@calorie-tracker/shared";
import { withTransaction } from "./db";

/** Averages from fewer days than this aren't shown. */
const MIN_DAYS_FOR_AVERAGE = 3;

/** Keeps the prompt short. */
const MAX_DIET_FOODS = 20;

/** Gets the current goal and the average for the 7 days before today. */
export async function getMacroData(userId: string, today: string) {
  // One snapshot, so the goal and food match even if a sync happens partway through.
  return withTransaction("REPEATABLE READ", async (client) => {
    // This is the SQL version of goalForDate.
    const goals = await client.query<Macros>(
      `SELECT calories, protein, carbs, fat
      FROM goals
      WHERE user_id = $1 AND deleted_at IS NULL AND effective_from <= $2::date
      ORDER BY effective_from DESC, updated_at DESC
      LIMIT 1`,
      [userId, today],
    );

    // Today may not be finished. Days with no food aren't in daily, so they don't count as zero.
    const averages = await client.query<Macros & { daysLogged: number }>(
      `WITH daily AS (
        SELECT
          sum(calories * quantity) AS calories,
          sum(protein * quantity) AS protein,
          sum(carbs * quantity) AS carbs,
          sum(fat * quantity) AS fat
        FROM entries
        WHERE user_id = $1 AND deleted_at IS NULL
          AND date >= $2::date - 7 AND date < $2::date
        GROUP BY date
      )
      SELECT
        count(*)::integer AS "daysLogged",
        coalesce(avg(calories), 0) AS calories,
        coalesce(avg(protein), 0) AS protein,
        coalesce(avg(carbs), 0) AS carbs,
        coalesce(avg(fat), 0) AS fat
      FROM daily`,
      [userId, today],
    );

    const { daysLogged, ...average } = averages.rows[0]!;

    return {
      goal: goals.rows[0] ?? null,
      average: daysLogged >= MIN_DAYS_FOR_AVERAGE ? average : null,
      daysLogged,
    };
  });
}

/** Gets each food's share of the last 7 days, including today. */
export async function getDietData(userId: string, today: string) {
  return withTransaction("REPEATABLE READ", async (client) => {
    const period = `user_id = $1 AND deleted_at IS NULL
      AND date >= $2::date - 6 AND date <= $2::date`;

    const days = await client.query<{ daysLogged: number }>(
      `SELECT count(DISTINCT date)::integer AS "daysLogged" FROM entries WHERE ${period}`,
      [userId, today],
    );

    // sum(...) OVER () adds up every food, so each food can be compared with the total.
    // LIMIT runs after that, so the total still includes foods that aren't returned.
    // NULLIF prevents dividing by zero.
    const foods = await client.query<FoodShare>(
      `WITH food_totals AS (
        SELECT
          min(name) AS name,
          sum(quantity) AS servings,
          sum(calories * quantity) AS calories,
          sum(protein * quantity) AS protein,
          sum(carbs * quantity) AS carbs,
          sum(fat * quantity) AS fat
        FROM entries
        WHERE ${period}
        GROUP BY lower(trim(name))
      )
      SELECT
        name,
        servings,
        coalesce(100 * calories / NULLIF(sum(calories) OVER (), 0), 0) AS "caloriePercent",
        coalesce(100 * protein / NULLIF(sum(protein) OVER (), 0), 0) AS "proteinPercent",
        coalesce(100 * carbs / NULLIF(sum(carbs) OVER (), 0), 0) AS "carbPercent",
        coalesce(100 * fat / NULLIF(sum(fat) OVER (), 0), 0) AS "fatPercent"
      FROM food_totals
      ORDER BY calories DESC, name
      LIMIT $3`,
      [userId, today, MAX_DIET_FOODS],
    );

    return { daysLogged: days.rows[0]!.daysLogged, foods: foods.rows };
  });
}

/** Gets the names of all logged and saved foods, with the most recent first. */
export async function getKnownFoods(userId: string): Promise<string[]> {
  return withTransaction("READ COMMITTED", async (client) => {
    const { rows } = await client.query<{ name: string }>(
      `SELECT min(name) AS name
      FROM (
        SELECT name, logged_at AS used_at
        FROM entries
        WHERE user_id = $1 AND deleted_at IS NULL
        UNION ALL
        SELECT name, updated_at AS used_at
        FROM preset_foods
        WHERE user_id = $1 AND deleted_at IS NULL
      ) AS foods
      GROUP BY lower(trim(name))
      ORDER BY max(used_at) DESC, min(name)`,
      [userId],
    );
    return rows.map((row) => row.name);
  });
}
