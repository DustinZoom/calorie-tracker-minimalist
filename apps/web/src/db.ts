import type { Category, Entry, Goal, PresetFood, SyncFields } from "@calorie-tracker/shared";
import { Dexie, type Table } from "dexie";
import { currentAccount } from "./account";

/** Categories come first, because foods can refer to them. */
export const syncedTables = ["categories", "presetFoods", "entries", "goals"] as const;

export type SyncedTable = (typeof syncedTables)[number];

/** Shows that this version of an item still needs to be uploaded. */
export interface OutboxRecord {
  table: SyncedTable;
  id: string;
  updatedAt: string;
}

/** Where this browser is up to with sync. There's only one record. */
export interface SyncState {
  key: "sync";
  /** The user this browser's data belongs to. */
  userId: string;
  /** The last server version this browser has downloaded. */
  cursor: number;
}

// Each demo has its own database, so its data can't mix with the owner's data.
const databaseName = currentAccount?.isDemo
  ? `calorie-tracker-demo-${currentAccount.userId}`
  : "calorie-tracker";

export const db = new Dexie(databaseName) as Dexie & {
  categories: Table<Category, string>;
  presetFoods: Table<PresetFood, string>;
  entries: Table<Entry, string>;
  goals: Table<Goal, string>;
  outbox: Table<OutboxRecord, [SyncedTable, string]>;
  syncState: Table<SyncState, string>;
};

// The first field is the primary key and the rest are indexes.
// Fields that aren't listed are still saved.
db.version(1).stores({
  categories: "id",
  presetFoods: "id",
  entries: "id, date",
  goals: "id",
});

// Each item can only be in the outbox once, so its key uses both the table and ID.
db.version(2)
  .stores({ outbox: "[table+id]" })
  .upgrade(async (transaction) => {
    // Items saved before the outbox was added haven't been uploaded.
    for (const table of syncedTables) {
      const items: SyncFields[] = await transaction.table(table).toArray();
      await transaction
        .table<OutboxRecord>("outbox")
        .bulkAdd(items.map(({ id, updatedAt }) => ({ table, id, updatedAt })));
    }
  });

db.version(3).stores({ syncState: "key" });
