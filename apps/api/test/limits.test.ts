import { MAX_NAME_LENGTH, type SyncData } from "@calorie-tracker/shared";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import type { PoolClient } from "pg";
import { createApp } from "../src/app";
import { withTransaction } from "../src/db";
import { addCoachUse, addUse, DAILY_LIMITS, LimitError, MAX_DEMO_CHANGES } from "../src/limits";
import { createToken, verifyToken } from "./helpers/auth";
import { adminPool as pool, closePools } from "./helpers/db";

// These tests use the local database. They only delete their own users and counts.

const users: string[] = [];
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
  await pool.query("DELETE FROM categories WHERE user_id = ANY($1::uuid[])", [users]);
  await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [users]);
  await pool.query("DELETE FROM usage_counts WHERE name = ANY($1::text[])", [
    users.map((id) => `coach:${id}`),
  ]);
  await closePools();
});

/** Runs a test in a transaction that's always cancelled, so it can't affect other tests. */
async function inCancelledTransaction(work: (client: PoolClient) => Promise<void>) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await work(client);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}

async function addUser(isDemo: boolean, lastVersion = 0) {
  const userId = randomUUID();
  const authUserId = randomUUID();
  users.push(userId);
  await pool.query(
    "INSERT INTO users (id, auth_user_id, is_demo, last_version) VALUES ($1, $2, $3, $4)",
    [userId, authUserId, isDemo, lastVersion],
  );
  const token = await createToken(authUserId, { claims: { is_anonymous: isDemo } });
  return { userId, token };
}

async function getCount(name: string): Promise<number> {
  const { rows } = await pool.query(
    "SELECT coalesce(sum(count), 0)::int AS count FROM usage_counts WHERE name = $1",
    [name],
  );
  return rows[0].count;
}

function uploadCategories(token: string, names: string[]): Promise<Response> {
  const data: SyncData = {
    categories: names.map((name) => ({
      id: randomUUID(),
      name,
      updatedAt: "2026-12-01T00:00:00.000Z",
      deletedAt: null,
    })),
    presetFoods: [],
    entries: [],
    goals: [],
  };
  return fetch(`${baseUrl}/sync/upload`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(data),
  });
}

test("requests that arrive together can't go over a limit", async () => {
  const name = `test:${randomUUID()}`;
  try {
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        withTransaction("READ COMMITTED", (client) => addUse(client, name, 5)),
      ),
    );
    assert.equal(results.filter(Boolean).length, 5);
    assert.equal(await getCount(name), 5);
  } finally {
    await pool.query("DELETE FROM usage_counts WHERE name = $1", [name]);
  }
});

test("limits reset each day", async () => {
  await inCancelledTransaction(async (client) => {
    const name = `test:${randomUUID()}`;
    await client.query(
      `INSERT INTO usage_counts (name, day, count)
      VALUES ($1, (now() AT TIME ZONE 'UTC')::date - 1, 5)`,
      [name],
    );
    assert.equal(await addUse(client, name, 1), true);
    assert.equal(await addUse(client, name, 1), false);
  });
});

test("the owner and demos have different coach limits", async () => {
  for (const isDemo of [false, true]) {
    const { userId } = await addUser(isDemo);
    const limit = isDemo ? DAILY_LIMITS.demoCoach : DAILY_LIMITS.ownerCoach;
    // Start one below the limit, so this only adds one to the limit shared by all demos.
    await pool.query(
      `INSERT INTO usage_counts (name, day, count)
      VALUES ($1, (now() AT TIME ZONE 'UTC')::date, $2)`,
      [`coach:${userId}`, limit - 1],
    );

    const before = await getCount("coach:demos");
    await addCoachUse({ userId, isDemo });
    await assert.rejects(addCoachUse({ userId, isDemo }), LimitError);
    assert.equal(await getCount(`coach:${userId}`), limit);
    assert.equal(await getCount("coach:demos"), before + (isDemo ? 1 : 0));

    if (isDemo) {
      await pool.query(
        `UPDATE usage_counts SET count = count - 1
        WHERE name = 'coach:demos' AND day = (now() AT TIME ZONE 'UTC')::date AND count > 1`,
      );
    }
  }
});

test("all demos share a coach limit, but the owner doesn't", async () => {
  const demo = await addUser(true);
  const owner = await addUser(false);
  const today = "(now() AT TIME ZONE 'UTC')::date";
  const { rows } = await pool.query(
    `SELECT count FROM usage_counts WHERE name = 'coach:demos' AND day = ${today}`,
  );

  try {
    await pool.query(
      `INSERT INTO usage_counts (name, day, count) VALUES ('coach:demos', ${today}, $1)
      ON CONFLICT (name, day) DO UPDATE SET count = $1`,
      [DAILY_LIMITS.allDemosCoach],
    );
    await assert.rejects(addCoachUse({ userId: demo.userId, isDemo: true }), LimitError);
    // The demo's own use was cancelled too.
    assert.equal(await getCount(`coach:${demo.userId}`), 0);
    await addCoachUse({ userId: owner.userId, isDemo: false });
  } finally {
    await pool.query(`DELETE FROM usage_counts WHERE name = 'coach:demos' AND day = ${today}`);
    if (rows[0]) {
      await pool.query(
        `INSERT INTO usage_counts (name, day, count) VALUES ('coach:demos', ${today}, $1)`,
        [rows[0].count],
      );
    }
  }
});

test("a full demo can't save more, but the owner can", async () => {
  const demo = await addUser(true, MAX_DEMO_CHANGES - 1);
  // None of these are saved, even though there's room for one.
  const response = await uploadCategories(demo.token, ["one", "two"]);
  assert.equal(response.status, 429);
  const { rows } = await pool.query(
    `SELECT last_version, (SELECT count(*)::int FROM categories WHERE user_id = $1) AS saved
    FROM users WHERE id = $1`,
    [demo.userId],
  );
  assert.deepEqual(rows[0], { last_version: MAX_DEMO_CHANGES - 1, saved: 0 });
  assert.equal((await uploadCategories(demo.token, ["one"])).status, 200);

  const owner = await addUser(false, MAX_DEMO_CHANGES);
  assert.equal((await uploadCategories(owner.token, ["one"])).status, 200);
});

test("names can't be too long", async () => {
  const { token } = await addUser(false);
  assert.equal((await uploadCategories(token, ["a".repeat(MAX_NAME_LENGTH)])).status, 200);
  assert.equal((await uploadCategories(token, ["a".repeat(MAX_NAME_LENGTH + 1)])).status, 400);
});

test("each account has its own request limit", async () => {
  const busy = await addUser(false);
  const other = await addUser(false);
  const getAccount = (token: string) =>
    fetch(`${baseUrl}/account`, { headers: { Authorization: `Bearer ${token}` } });

  // More than double the limit, in case a new minute starts during the test.
  const responses: Response[] = [];
  for (let i = 0; i < 250; i++) responses.push(await getAccount(busy.token));

  const limited = responses.find((response) => response.status === 429);
  assert.ok(limited);
  assert.ok(Number(limited.headers.get("Retry-After")) > 0);
  assert.equal((await getAccount(other.token)).status, 200);
});

test("only deletes old demos and their data", async () => {
  await inCancelledTransaction(async (client) => {
    async function add(isDemo: boolean, age: string): Promise<string> {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO users (auth_user_id, is_demo, created_at)
        VALUES (gen_random_uuid(), $1, now() - $2::interval)
        RETURNING id`,
        [isDemo, age],
      );
      const id = rows[0]!.id;
      // Uses every table, to check that everything is deleted in the right order.
      await client.query(
        `WITH category AS (
          INSERT INTO categories (user_id, id, name, updated_at, version)
          VALUES ($1, $2, 'noodles', now(), 1)
        ), preset AS (
          INSERT INTO preset_foods
            (user_id, id, name, calories, protein, carbs, fat, category_id, updated_at, version)
          VALUES ($1, gen_random_uuid(), 'shin', 1, 1, 1, 1, NULL, now(), 1)
        ), goal AS (
          INSERT INTO goals
            (user_id, id, calories, protein, carbs, fat, effective_from, updated_at, version)
          VALUES ($1, gen_random_uuid(), 1, 1, 1, 1, '2026-12-01', now(), 1)
        )
        SELECT 1`,
        [id, randomUUID()],
      );
      await client.query(
        `INSERT INTO entries (user_id, id, name, calories, protein, carbs, fat, quantity,
          category_id, date, logged_at, updated_at, version)
        SELECT $1, gen_random_uuid(), 'shin', 1, 1, 1, 1, 1, id, '2026-12-01', now(), now(), 1
        FROM categories WHERE user_id = $1`,
        [id],
      );
      return id;
    }

    const oldDemo = await add(true, "25 hours");
    const newDemo = await add(true, "23 hours");
    const owner = await add(false, "1 year");

    // A small copy of Supabase's table, which is removed when the transaction is cancelled.
    await client.query(`
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid, is_anonymous boolean, created_at timestamptz)`);
    await client.query(
      `INSERT INTO auth.users
      SELECT auth_user_id, is_demo, now() - interval '2 days' FROM users
      WHERE id = ANY($1::uuid[])`,
      [[oldDemo, newDemo, owner]],
    );
    const unusedOld = randomUUID();
    const unusedNew = randomUUID();
    const otherAccount = randomUUID();
    await client.query(
      `INSERT INTO auth.users VALUES
        ($1, true, now() - interval '25 hours'),
        ($2, true, now() - interval '1 hour'),
        ($3, false, now() - interval '1 year')`,
      [unusedOld, unusedNew, otherAccount],
    );

    await client.query(
      `INSERT INTO usage_counts (name, day, count) VALUES
        ('test:old', (now() AT TIME ZONE 'UTC')::date - 8, 1),
        ('test:' || $1, (now() AT TIME ZONE 'UTC')::date, 6)`,
      [oldDemo],
    );

    await client.query("SELECT delete_old_demos()");

    const ids = [oldDemo, newDemo, owner];
    for (const [table, column] of [
      ["users", "id"],
      ["categories", "user_id"],
      ["preset_foods", "user_id"],
      ["entries", "user_id"],
      ["goals", "user_id"],
    ]) {
      const { rows } = await client.query(
        `SELECT ${column} AS id FROM ${table} WHERE ${column} = ANY($1::uuid[])`,
        [ids],
      );
      assert.deepEqual(rows.map((row) => row.id).sort(), [newDemo, owner].sort(), table);
    }

    const accounts = await client.query("SELECT id FROM auth.users");
    const kept = await client.query(
      "SELECT auth_user_id AS id FROM users WHERE id = ANY($1::uuid[])",
      [[newDemo, owner]],
    );
    // The new demo keeps its account, even though the account is more than a day old.
    assert.deepEqual(
      accounts.rows.map((row) => row.id).sort(),
      [...kept.rows.map((row) => row.id), unusedNew, otherAccount].sort(),
    );

    const counts = await client.query(
      "SELECT name FROM usage_counts WHERE name = 'test:old' OR name = 'test:' || $1",
      [oldDemo],
    );
    // Today's count is kept, even though its demo was deleted.
    assert.deepEqual(counts.rows, [{ name: `test:${oldDemo}` }]);
  });
});

test("skips old demos that are being used", async () => {
  const { userId } = await addUser(true);
  await pool.query("UPDATE users SET created_at = now() - interval '2 days' WHERE id = $1", [
    userId,
  ]);

  await inCancelledTransaction(async (upload) => {
    await upload.query("SELECT 1 FROM users WHERE id = $1 FOR UPDATE", [userId]);
    await inCancelledTransaction(async (cleanup) => {
      // Fails instead of waiting forever if the demo isn't skipped.
      await cleanup.query("SET LOCAL lock_timeout = '2s'");
      await cleanup.query("SELECT delete_old_demos()");
      const { rowCount } = await cleanup.query("SELECT 1 FROM users WHERE id = $1", [userId]);
      assert.equal(rowCount, 1);
    });
  });
});

test("other roles can't run the cleanup", async () => {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS count
    FROM pg_proc, aclexplode(proacl)
    WHERE oid = 'delete_old_demos()'::regprocedure AND grantee <> proowner`,
  );
  assert.equal(rows[0].count, 0);
});
