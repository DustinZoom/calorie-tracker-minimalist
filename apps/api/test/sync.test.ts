import {
  MAX_SYNC_ITEMS,
  type Category,
  type DownloadResult,
  type Entry,
  type Goal,
  type PresetFood,
  type SyncData,
  type UploadResult,
} from "@calorie-tracker/shared";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { createApp } from "../src/app";
import { addLinkedUser, authHeader, verifyToken } from "./helpers/auth";
import { adminPool as pool, closePools } from "./helpers/db";

// These tests use the local database. They only delete the users they create.

const testUsers: string[] = [];
let server: Server;
let baseUrl: string;

before(async () => {
  server = createApp(verifyToken).listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.closeAllConnections();
  server.close();

  // Foods refer to categories, so they're deleted first.
  for (const table of ["goals", "entries", "preset_foods", "categories"]) {
    await pool.query(`DELETE FROM ${table} WHERE user_id = ANY($1::uuid[])`, [testUsers]);
  }
  await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [testUsers]);
  await closePools();
});

async function createUser(): Promise<string> {
  const id = randomUUID();
  testUsers.push(id);
  await addLinkedUser(id);
  return id;
}

async function request(path: string, userId?: string, body?: unknown): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(await authHeader(userId)),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function syncData(data: Partial<SyncData>): SyncData {
  return { categories: [], presetFoods: [], entries: [], goals: [], ...data };
}

async function upload(userId: string, data: Partial<SyncData>): Promise<UploadResult> {
  const response = await request("/sync/upload", userId, syncData(data));
  assert.equal(response.status, 200);
  return (await response.json()) as UploadResult;
}

async function download(userId: string, cursor = 0): Promise<DownloadResult> {
  const response = await request(`/sync/changes?after=${cursor}`, userId);
  assert.equal(response.status, 200);
  return (await response.json()) as DownloadResult;
}

const macros = { calories: 498, protein: 9.8, carbs: 81, fat: 15 };

function category(changes: Partial<Category> = {}): Category {
  return {
    id: randomUUID(),
    name: "noodles",
    updatedAt: "2026-11-20T01:02:03.004Z",
    deletedAt: null,
    ...changes,
  };
}

function preset(changes: Partial<PresetFood> = {}): PresetFood {
  return { ...category(), ...macros, name: "shin ramyun", categoryId: null, ...changes };
}

function entry(changes: Partial<Entry> = {}): Entry {
  return {
    ...preset(),
    quantity: 1.5,
    // 1:28am in Melbourne is still the day before in UTC.
    date: "2026-11-20",
    loggedAt: "2026-11-19T14:28:00.000Z",
    ...changes,
  };
}

function goal(changes: Partial<Goal> = {}): Goal {
  const { name: _name, ...syncFields } = category();
  return { ...syncFields, ...macros, effectiveFrom: "2026-11-20", ...changes };
}

test("downloads exactly what was uploaded", async () => {
  const user = await createUser();
  const noodles = category();
  const data = syncData({
    categories: [noodles],
    presetFoods: [preset({ categoryId: noodles.id })],
    entries: [entry({ categoryId: noodles.id, deletedAt: "2026-11-20T02:00:00.000Z" })],
    goals: [goal()],
  });

  assert.deepEqual((await upload(user, data)).kept, syncData({}));
  assert.deepEqual(await download(user), { changes: data, cursor: 4, hasMore: false });
  assert.deepEqual(await download(user, 4), {
    changes: syncData({}),
    cursor: 4,
    hasMore: false,
  });
});

test("keeps the newest change and returns it to the other device", async () => {
  const user = await createUser();
  const saved = category({ name: "saved", updatedAt: "2026-11-20T00:00:00.000Z" });
  await upload(user, { categories: [saved] });

  const older = { ...saved, name: "older", updatedAt: "2026-11-19T23:59:59.999Z" };
  assert.deepEqual((await upload(user, { categories: [older] })).kept.categories, [saved]);

  const sameTime = { ...saved, name: "same time" };
  assert.deepEqual((await upload(user, { categories: [sameTime] })).kept.categories, [saved]);

  const newer = { ...saved, name: "newer", updatedAt: "2026-11-20T00:00:00.001Z" };
  assert.deepEqual((await upload(user, { categories: [newer] })).kept.categories, []);

  // Only the two saved changes got a version number.
  const { changes, cursor } = await download(user);
  assert.deepEqual(changes.categories, [newer]);
  assert.equal(cursor, 2);
});

test("uses the same conflict rule for every type of data", async () => {
  const user = await createUser();
  const newTime = "2026-11-21T00:00:00.000Z";
  const oldTime = "2026-11-20T00:00:00.000Z";
  const newerTime = "2026-11-22T00:00:00.000Z";

  const saved = syncData({
    categories: [category({ updatedAt: newTime })],
    presetFoods: [preset({ updatedAt: newTime })],
    entries: [entry({ updatedAt: newTime })],
    goals: [goal({ updatedAt: newTime })],
  });
  await upload(user, saved);

  const change = (updatedAt: string): SyncData => ({
    categories: saved.categories.map((item) => ({ ...item, name: "changed", updatedAt })),
    presetFoods: saved.presetFoods.map((item) => ({ ...item, calories: 1, updatedAt })),
    entries: saved.entries.map((item) => ({ ...item, quantity: 3, updatedAt })),
    goals: saved.goals.map((item) => ({ ...item, effectiveFrom: "2026-12-01", updatedAt })),
  });

  assert.deepEqual((await upload(user, change(oldTime))).kept, saved);
  assert.deepEqual((await upload(user, change(newerTime))).kept, syncData({}));
  assert.deepEqual((await download(user)).changes, change(newerTime));
});

test("an older edit can't bring back a deleted item", async () => {
  const user = await createUser();
  const original = entry({ updatedAt: "2026-11-20T00:00:00.000Z" });
  const deleted = {
    ...original,
    updatedAt: "2026-11-22T00:00:00.000Z",
    deletedAt: "2026-11-22T00:00:00.000Z",
  };
  await upload(user, { entries: [deleted] });

  const edit = { ...original, quantity: 2, updatedAt: "2026-11-21T00:00:00.000Z" };
  assert.deepEqual((await upload(user, { entries: [edit] })).kept.entries, [deleted]);
  assert.deepEqual((await download(user)).changes.entries, [deleted]);
});

test("downloads an offline edit that arrives late", async () => {
  const user = await createUser();
  const item = preset({ updatedAt: "2026-11-20T00:00:00.000Z" });
  await upload(user, { presetFoods: [item], goals: [goal({ updatedAt: "2026-11-24T00:00:00.000Z" })] });
  const { cursor } = await download(user);

  const lateEdit = { ...item, name: "late edit", updatedAt: "2026-11-23T00:00:00.000Z" };
  await upload(user, { presetFoods: [lateEdit] });

  assert.deepEqual((await download(user, cursor)).changes, syncData({ presetFoods: [lateEdit] }));
});

test("sending the same upload again doesn't change anything", async () => {
  const user = await createUser();
  const data = syncData({ categories: [category()], goals: [goal()] });

  await upload(user, data);
  const first = await download(user);
  const again = await upload(user, data);

  assert.deepEqual(again.kept, data);
  assert.deepEqual(await download(user), first);
});

test("users can't read or change each other's data", async () => {
  const userA = await createUser();
  const userB = await createUser();
  const itemA = category({ name: "A's category" });
  await upload(userA, { categories: [itemA] });

  assert.deepEqual((await download(userB)).changes, syncData({}));

  // B uses the same ID with a newer time. Each user should keep their own item.
  const itemB = { ...itemA, name: "B's category", updatedAt: "2026-11-25T00:00:00.000Z" };
  assert.deepEqual((await upload(userB, { categories: [itemB] })).kept, syncData({}));

  // B's older upload should return B's item, not A's.
  const olderB = { ...itemB, name: "older", updatedAt: "2026-11-01T00:00:00.000Z" };
  assert.deepEqual((await upload(userB, { categories: [olderB] })).kept.categories, [itemB]);

  assert.deepEqual((await download(userA)).changes.categories, [itemA]);
  assert.deepEqual((await download(userB)).changes.categories, [itemB]);
});

test("users can't use each other's categories or choose the user in the data", async () => {
  const userA = await createUser();
  const userB = await createUser();
  const categoryA = category();
  await upload(userA, { categories: [categoryA] });

  const foods = [
    { presetFoods: [preset({ categoryId: categoryA.id })] },
    { entries: [entry({ categoryId: categoryA.id })] },
  ];
  for (const data of foods) {
    const response = await request("/sync/upload", userB, syncData(data));
    assert.equal(response.status, 400);
  }

  const sentAsB = { ...category(), userId: userA, user_id: userA };
  const response = await request("/sync/upload", userB, {
    ...syncData({ categories: [sentAsB] }),
    userId: userA,
  });
  assert.equal(response.status, 200);
  assert.deepEqual((await download(userA)).changes.categories, [categoryA]);
  assert.equal((await download(userB)).changes.categories[0]?.id, sentAsB.id);
});

test("requires sign-in", async () => {
  assert.equal((await request("/sync/changes?after=0")).status, 401);
  assert.equal((await request("/sync/upload", undefined, syncData({}))).status, 401);
});

test("a failed upload doesn't save anything", async () => {
  const user = await createUser();
  const response = await request(
    "/sync/upload",
    user,
    syncData({
      categories: [category()],
      presetFoods: [preset({ categoryId: randomUUID() })],
    }),
  );
  assert.equal(response.status, 400);

  // The category was saved first, so this checks it was undone along with the version counter.
  assert.deepEqual(await download(user), { changes: syncData({}), cursor: 0, hasMore: false });
  await upload(user, { goals: [goal()] });
  assert.equal((await download(user)).cursor, 1);
});

test("rejects invalid requests", async () => {
  const user = await createUser();
  const invalidUploads: unknown[] = [
    {},
    syncData({ goals: [goal({ protein: -1 })] }),
    syncData({ entries: [entry({ date: "2026-02-30" })] }),
    syncData({ categories: [category({ updatedAt: "yesterday" })] }),
    // Zod allows this character in text, but Postgres can't store it.
    syncData({ categories: [category({ name: "\u0000" })] }),
    syncData({ categories: Array.from({ length: MAX_SYNC_ITEMS + 1 }, () => category()) }),
  ];
  for (const body of invalidUploads) {
    assert.equal((await request("/sync/upload", user, body)).status, 400);
  }

  for (const query of ["", "?after=-1", "?after=1.5", "?after=abc", "?after=2147483648"]) {
    assert.equal((await request(`/sync/changes${query}`, user)).status, 400);
  }

  const tooLarge = syncData({ categories: [category({ name: "x".repeat(1_100_000) })] });
  assert.equal((await request("/sync/upload", user, tooLarge)).status, 413);

  assert.deepEqual((await download(user)).changes, syncData({}));
});

test("splits large downloads without missing or repeating items", async () => {
  const user = await createUser();
  const ids: string[] = [];

  // Use different tables, so the download limit has to work across all of them.
  for (let batch = 0; batch < 3; batch += 1) {
    const categories = Array.from({ length: 100 }, () => category());
    const entries = Array.from({ length: 150 }, () => entry());
    const goals = Array.from({ length: 100 }, () => goal());
    await upload(user, { categories, entries, goals });
    ids.push(...[...categories, ...entries, ...goals].map((item) => item.id));
  }

  const downloaded: string[] = [];
  const pageSizes: number[] = [];
  let cursor = 0;
  let hasMore = true;

  while (hasMore) {
    const page = await download(user, cursor);
    const pageIds = Object.values(page.changes).flatMap((items) => items.map((item) => item.id));
    downloaded.push(...pageIds);
    pageSizes.push(pageIds.length);
    ({ cursor, hasMore } = page);
  }

  assert.deepEqual(pageSizes, [MAX_SYNC_ITEMS, MAX_SYNC_ITEMS, 50]);
  assert.deepEqual(downloaded.sort(), ids.sort());
});

test("downloads don't miss changes while uploads are being saved", async () => {
  const user = await createUser();
  const uploads = Array.from({ length: 20 }, () =>
    syncData({
      categories: Array.from({ length: 5 }, () => category()),
      goals: Array.from({ length: 5 }, () => goal()),
    }),
  );
  const ids = uploads.flatMap((data) => Object.values(data).flat().map((item) => item.id));

  let uploading = true;
  const allUploads = Promise.all(uploads.map((data) => upload(user, data))).finally(() => {
    uploading = false;
  });

  const downloaded: string[] = [];
  let cursor = 0;

  async function downloadNext() {
    const page = await download(user, cursor);
    downloaded.push(...Object.values(page.changes).flat().map((item) => item.id));
    cursor = page.cursor;
  }

  while (uploading) await downloadNext();
  await allUploads;
  await downloadNext();

  assert.equal(cursor, ids.length);
  assert.deepEqual(downloaded.sort(), ids.sort());
});

test("only runs locally and in Vercel previews until it's ready", () => {
  const { NODE_ENV, VERCEL_ENV } = process.env;

  function setEnvironment(nodeEnv: string | undefined, vercelEnv: string | undefined) {
    for (const [name, value] of [["NODE_ENV", nodeEnv], ["VERCEL_ENV", vercelEnv]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }

  try {
    for (const [nodeEnv, vercelEnv] of [
      ["production", undefined],
      ["production", "production"],
      [undefined, "production"],
      ["production", "something-else"],
    ] as const) {
      setEnvironment(nodeEnv, vercelEnv);
      assert.throws(() => createApp(verifyToken), /isn't ready to run in production/);
    }

    setEnvironment("production", "preview");
    assert.doesNotThrow(() => createApp(verifyToken));
  } finally {
    setEnvironment(NODE_ENV, VERCEL_ENV);
  }
});
