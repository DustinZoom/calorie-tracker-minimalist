import type { SyncFields } from "@calorie-tracker/shared";
import type { Table } from "dexie";
import { db, type SyncedTable } from "./db";

/**
 * Adds changed items to the outbox. If an item is already there, its record is updated.
 * Call this in the same transaction as the change, so both are saved or neither is.
 */
export async function addToOutbox<T extends SyncFields>(table: Table<T, string>, items: T[]) {
  await db.outbox.bulkPut(
    items.map(({ id, updatedAt }) => ({ table: table.name as SyncedTable, id, updatedAt })),
  );
}
