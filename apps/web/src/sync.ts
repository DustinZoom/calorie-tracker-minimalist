import {
  downloadResultSchema,
  MAX_SYNC_ITEMS,
  uploadResultSchema,
  type SyncData,
  type SyncFields,
} from "@calorie-tracker/shared";
import { Dexie, type Table } from "dexie";
import { db, syncedTables, type OutboxRecord, type SyncedTable } from "./db";

const REQUEST_TIMEOUT_MS = 30_000;

async function request(path: string, userId: string, body?: SyncData): Promise<unknown> {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Dev-User-Id": userId },
    body: body && JSON.stringify(body),
    // Stops a stalled request from holding up later syncs.
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`Sync failed with status ${response.status}`);
  return response.json();
}

/** Makes sure this browser's data belongs to this user before anything is sent. */
async function checkUser(userId: string) {
  await db.transaction("rw", db.syncState, async () => {
    const state = await db.syncState.get("sync");

    if (!state) {
      await db.syncState.add({ key: "sync", userId, cursor: 0 });
    } else if (state.userId !== userId) {
      throw new Error("This browser has another user's data");
    }
  });
}

/** Reads the outbox and its items together, so they always match. */
async function getNextUpload() {
  return db.transaction("r", db.tables, async () => {
    const records: OutboxRecord[] = [];

    // Categories always go first, even when there are too many changes for one upload.
    for (const table of syncedTables) {
      const found = await db.outbox
        .where("[table+id]")
        .between([table, Dexie.minKey], [table, Dexie.maxKey])
        .limit(MAX_SYNC_ITEMS - records.length)
        .toArray();
      records.push(...found);
    }

    async function getItems<T>(table: Table<T, string>): Promise<T[]> {
      const ids = records.filter((record) => record.table === table.name).map(({ id }) => id);
      const items = await table.bulkGet(ids);
      return items.filter((item) => item !== undefined);
    }

    const data: SyncData = {
      categories: await getItems(db.categories),
      presetFoods: await getItems(db.presetFoods),
      entries: await getItems(db.entries),
      goals: await getItems(db.goals),
    };

    return { records, data };
  });
}

/** Removes changes the server has handled. Anything edited during the upload stays. */
async function removeFromOutbox(sent: OutboxRecord[]) {
  const keys = sent.map(({ table, id }): [SyncedTable, string] => [table, id]);
  const current = await db.outbox.bulkGet(keys);
  const handled = keys.filter((_, index) => current[index]?.updatedAt === sent[index]?.updatedAt);
  await db.outbox.bulkDelete(handled);
}

/** Saves the server's items, except any with a change that still needs to be uploaded. */
async function saveFromServer(data: SyncData) {
  async function saveItems<T extends SyncFields>(table: Table<T, string>, items: T[]) {
    const name = table.name as SyncedTable;
    const unsent = await db.outbox.bulkGet(
      items.map(({ id }): [SyncedTable, string] => [name, id]),
    );
    // This doesn't use data.ts, because changes from the server don't need to be uploaded again.
    await table.bulkPut(items.filter((_, index) => unsent[index] === undefined));
  }

  await saveItems(db.categories, data.categories);
  await saveItems(db.presetFoods, data.presetFoods);
  await saveItems(db.entries, data.entries);
  await saveItems(db.goals, data.goals);
}

async function uploadChanges(userId: string) {
  while (true) {
    const { records, data } = await getNextUpload();
    if (records.length === 0) return;

    const { kept } = uploadResultSchema.parse(await request("/sync/upload", userId, data));

    await db.transaction("rw", db.tables, async () => {
      await removeFromOutbox(records);
      await saveFromServer(kept);
    });
  }
}

async function downloadChanges(userId: string) {
  let hasMore = true;

  while (hasMore) {
    const after = (await db.syncState.get("sync"))?.cursor ?? 0;
    const result = downloadResultSchema.parse(
      await request(`/sync/changes?after=${after}`, userId),
    );

    // Saved together, so the cursor can't move past changes that weren't saved.
    await db.transaction("rw", db.tables, async () => {
      await saveFromServer(result.changes);
      await db.syncState.update("sync", { cursor: result.cursor });
    });

    hasMore = result.hasMore;
  }
}

/** Uploads changes, then downloads new ones. The lock stops open tabs from syncing at once. */
export async function sync(userId: string) {
  await navigator.locks.request("calorie-tracker-sync", async () => {
    await checkUser(userId);
    await uploadChanges(userId);
    await downloadChanges(userId);
  });
}
