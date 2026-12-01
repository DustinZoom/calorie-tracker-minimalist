import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import type { PoolClient } from "pg";
import { findAccount } from "../src/accounts";
import { pool, setAuthUser, setCurrentUser, withTransaction, withUser } from "../src/db";
import { adminPool, closePools } from "./helpers/db";

// These queries deliberately leave out the user filter, so only RLS keeps the data separate.
const ACCESS_DENIED = "42501";
const dataTables = ["categories", "preset_foods", "entries", "goals"];

const alice = { id: randomUUID(), authId: randomUUID() };
const bob = { id: randomUUID(), authId: randomUUID() };
const users = [alice, bob];

before(async () => {
  for (const { id, authId } of users) {
    await adminPool.query("INSERT INTO users (id, auth_user_id) VALUES ($1, $2)", [id, authId]);
    await adminPool.query(
      `INSERT INTO categories (user_id, id, name, updated_at, version)
      VALUES ($1, gen_random_uuid(), 'test', now(), 1)`,
      [id],
    );
    for (const [table, columns, values] of [
      ["preset_foods", "name", "'test'"],
      ["entries", "name, quantity, date, logged_at", "'test', 1, '2026-12-01', now()"],
      ["goals", "effective_from", "'2026-12-01'"],
    ]) {
      await adminPool.query(
        `INSERT INTO ${table}
          (user_id, id, calories, protein, carbs, fat, updated_at, version, ${columns})
        VALUES ($1, gen_random_uuid(), 1, 1, 1, 1, now(), 1, ${values})`,
        [id],
      );
    }
  }
});

after(async () => {
  const ids = users.map(({ id }) => id);
  for (const table of ["goals", "entries", "preset_foods", "categories"]) {
    await adminPool.query(`DELETE FROM ${table} WHERE user_id = ANY($1::uuid[])`, [ids]);
  }
  await adminPool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [ids]);
  await closePools();
});

async function getOwners(client: PoolClient, table: string): Promise<string[]> {
  const { rows } = await client.query<{ userId: string }>(
    `SELECT user_id AS "userId" FROM ${table}`,
  );
  return rows.map((row) => row.userId);
}

/** Always cancels its changes. */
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

test("each user can only read their own data", async () => {
  for (const { id } of users) {
    await withUser(id, "READ COMMITTED", async (client) => {
      for (const table of dataTables) assert.deepEqual(await getOwners(client, table), [id], table);
      const { rows } = await client.query("SELECT id FROM users");
      assert.deepEqual(rows, [{ id }]);
    });
  }
});

test("nothing can be read if no user is set", async () => {
  await withTransaction("READ COMMITTED", async (client) => {
    for (const table of dataTables) assert.deepEqual(await getOwners(client, table), [], table);
    assert.equal((await client.query("SELECT id FROM users")).rowCount, 0);
  });
});

test("the user is cleared before the connection is used again", async () => {
  const client = await pool.connect();
  try {
    for (const end of ["COMMIT", "ROLLBACK"]) {
      await client.query("BEGIN");
      await setCurrentUser(client, alice.id);
      await setAuthUser(client, alice.authId);
      assert.equal((await getOwners(client, "entries")).length, 1);
      await client.query(end);

      assert.deepEqual(await getOwners(client, "entries"), [], end);
      assert.equal((await client.query("SELECT id FROM users")).rowCount, 0, end);
    }
  } finally {
    client.release();
  }
});

test("users can't change or add data for someone else", async () => {
  for (const table of dataTables) {
    await inCancelledTransaction(async (client) => {
      await setCurrentUser(client, alice.id);
      // Without RLS, this would change every row.
      assert.equal((await client.query(`UPDATE ${table} SET deleted_at = now()`)).rowCount, 1);
      const bobsRows = await client.query(
        `UPDATE ${table} SET deleted_at = now() WHERE user_id = $1`,
        [bob.id],
      );
      assert.equal(bobsRows.rowCount, 0, table);
    });
  }

  await inCancelledTransaction(async (client) => {
    await setCurrentUser(client, alice.id);
    assert.equal((await client.query("UPDATE users SET last_version = 99")).rowCount, 1);
    const lock = await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [bob.id]);
    assert.equal(lock.rowCount, 0);
    await assert.rejects(
      client.query(
        `INSERT INTO categories (user_id, id, name, updated_at, version)
        VALUES ($1, gen_random_uuid(), 'hacked', now(), 2)`,
        [bob.id],
      ),
      { code: ACCESS_DENIED },
    );
  });
});

test("an account can only find its own user", async () => {
  assert.deepEqual(await findAccount({ authUserId: alice.authId, isAnonymous: false }), {
    userId: alice.id,
    isDemo: false,
  });

  await inCancelledTransaction(async (client) => {
    await setAuthUser(client, alice.authId);
    const { rows } = await client.query("SELECT id FROM users");
    assert.deepEqual(rows, [{ id: alice.id }]);
    // Finding a user doesn't give access to their data.
    assert.deepEqual(await getOwners(client, "entries"), []);
  });
});

test("the API can only add demos, and only for the signed-in account", async () => {
  const authId = randomUUID();
  const add = "INSERT INTO users (auth_user_id, is_demo) VALUES ($1, $2)";

  for (const [account, values] of [
    [authId, [authId, false]],
    [authId, [randomUUID(), true]],
    [null, [authId, true]],
  ] as const) {
    await inCancelledTransaction(async (client) => {
      if (account) await setAuthUser(client, account);
      await assert.rejects(client.query(add, [...values]), { code: ACCESS_DENIED });
    });
  }

  await inCancelledTransaction(async (client) => {
    await setAuthUser(client, authId);
    assert.equal((await client.query(add, [authId, true])).rowCount, 1);
  });
});

test("the API can't turn off row-level security", async () => {
  for (const query of [
    "ALTER TABLE entries DISABLE ROW LEVEL SECURITY",
    "DROP POLICY api_own_rows ON entries",
    "CREATE POLICY everyone ON entries USING (true)",
  ]) {
    await inCancelledTransaction(async (client) => {
      await assert.rejects(client.query(query), { code: ACCESS_DENIED }, query);
    });
  }

  // This setting gives an error instead of skipping RLS.
  await inCancelledTransaction(async (client) => {
    await setCurrentUser(client, alice.id);
    await client.query("SET LOCAL row_security = off");
    await assert.rejects(client.query("SELECT * FROM entries"), { code: ACCESS_DENIED });
  });
});
