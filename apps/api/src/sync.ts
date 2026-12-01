import {
  MAX_SYNC_ITEMS,
  type DownloadResult,
  type SyncData,
  type SyncFields,
  type UploadResult,
} from "@calorie-tracker/shared";
import type { PoolClient } from "pg";
import { withUser } from "./db";
import { LimitError, MAX_DEMO_CHANGES } from "./limits";
import {
  categoriesTable,
  entriesTable,
  goalsTable,
  presetFoodsTable,
  type SyncTable,
} from "./tables";

interface VersionedItem<T> {
  version: number;
  item: T;
}

/** Runs a table's select query and separates each version from its item. */
async function find<T>(
  client: PoolClient,
  table: SyncTable<T>,
  filter: string,
  values: unknown[],
): Promise<VersionedItem<T>[]> {
  const { rows } = await client.query(`${table.select} ${filter}`, values);
  return rows.map(({ version, ...item }) => ({ version, item }));
}

/**
 * Saves newer changes and returns the server's version of any item it didn't change.
 * Must run in a transaction for this user, because of row-level security.
 */
export async function saveChanges(
  client: PoolClient,
  userId: string,
  data: SyncData,
): Promise<UploadResult> {
  // Locks the user's row until the transaction ends, so their uploads are saved one at a time.
  const { rows } = await client.query<{ last_version: number; is_demo: boolean }>(
    "SELECT last_version, is_demo FROM users WHERE id = $1 FOR UPDATE",
    [userId],
  );
  if (!rows[0]) throw new Error("User not found");
  let version = rows[0].last_version;

  async function saveItems<T extends SyncFields>(table: SyncTable<T>, items: T[]): Promise<T[]> {
    const kept: T[] = [];

    for (const item of items) {
      const result = await client.query(table.save, [userId, version + 1, ...table.values(item)]);

      if (result.rowCount === 1) {
        version += 1;
      } else {
        const current = await find(client, table, "WHERE user_id = $1 AND id = $2", [
          userId,
          item.id,
        ]);
        kept.push(...current.map((row) => row.item));
      }
    }

    return kept;
  }

  // Categories go first, because foods can refer to them.
  const kept: SyncData = {
    categories: await saveItems(categoriesTable, data.categories),
    presetFoods: await saveItems(presetFoodsTable, data.presetFoods),
    entries: await saveItems(entriesTable, data.entries),
    goals: await saveItems(goalsTable, data.goals),
  };

  // Every saved change adds one to the version. This error cancels the whole upload.
  if (rows[0].is_demo && version > MAX_DEMO_CHANGES) {
    throw new LimitError("This demo has reached its limit. Please start a new one.");
  }

  await client.query("UPDATE users SET last_version = $2 WHERE id = $1", [userId, version]);

  return { kept };
}

export async function upload(userId: string, data: SyncData): Promise<UploadResult> {
  return withUser(userId, "READ COMMITTED", (client) => saveChanges(client, userId, data));
}

/** Returns the next changes after the cursor, in version order. */
export async function download(userId: string, after: number): Promise<DownloadResult> {
  // REPEATABLE READ makes all four queries use the same snapshot. Otherwise, an upload could
  // finish between them, and the cursor could move past a change we haven't read.
  return withUser(userId, "REPEATABLE READ", async (client) => {
    function findChanges<T>(table: SyncTable<T>) {
      // One more than the limit shows whether there are more changes.
      return find(
        client,
        table,
        "WHERE user_id = $1 AND version > $2 ORDER BY version LIMIT $3",
        [userId, after, MAX_SYNC_ITEMS + 1],
      );
    }

    const categories = await findChanges(categoriesTable);
    const presetFoods = await findChanges(presetFoodsTable);
    const entries = await findChanges(entriesTable);
    const goals = await findChanges(goalsTable);

    // Versions are shared across the tables, so the limit applies to all of them together.
    const versions = [...categories, ...presetFoods, ...entries, ...goals]
      .map((row) => row.version)
      .sort((a, b) => a - b);
    const cursor = versions.slice(0, MAX_SYNC_ITEMS).at(-1) ?? after;

    function upToCursor<T>(rows: VersionedItem<T>[]): T[] {
      return rows.filter((row) => row.version <= cursor).map((row) => row.item);
    }

    return {
      changes: {
        categories: upToCursor(categories),
        presetFoods: upToCursor(presetFoods),
        entries: upToCursor(entries),
        goals: upToCursor(goals),
      },
      cursor,
      hasMore: versions.length > MAX_SYNC_ITEMS,
    };
  });
}
