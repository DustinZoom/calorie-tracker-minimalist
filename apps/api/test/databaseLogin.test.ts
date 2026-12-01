import assert from "node:assert/strict";
import { after, test } from "node:test";
import { checkDatabaseLogin, hasTooMuchAccess } from "../src/databaseLogin";
import { pool } from "../src/db";
import { adminPool, closePools } from "./helpers/db";

const ACCESS_DENIED = "42501";

after(closePools);

/** Runs each query with the API's login. It's always cancelled, in case it's allowed. */
async function assertDenied(queries: string[]) {
  for (const query of queries) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await assert.rejects(client.query(query), { code: ACCESS_DENIED }, query);
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  }
}

test("the API uses its limited login", async () => {
  const { rows } = await pool.query("SELECT current_user AS login");
  assert.equal(rows[0].login, "calorie_tracker_api");
});

test("finds logins with too much access", async () => {
  assert.equal(await hasTooMuchAccess(pool), false);
  assert.equal(await hasTooMuchAccess(adminPool), true);
});

test("only allows a login with too much access when running locally", async (t) => {
  const { NODE_ENV, VERCEL_ENV } = process.env;
  const warn = t.mock.method(console, "warn", () => {});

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
      ["production", "preview"],
      [undefined, "production"],
    ] as const) {
      setEnvironment(nodeEnv, vercelEnv);
      await assert.rejects(checkDatabaseLogin(adminPool), /too much access/);
      await checkDatabaseLogin(pool);
    }
    assert.equal(warn.mock.callCount(), 0);

    setEnvironment(undefined, undefined);
    await checkDatabaseLogin(adminPool);
    assert.equal(warn.mock.callCount(), 1);
  } finally {
    setEnvironment(NODE_ENV, VERCEL_ENV);
  }
});

test("the API can't delete data or tables", async () => {
  const tables = [
    "users",
    "categories",
    "preset_foods",
    "entries",
    "goals",
    "usage_counts",
    "pgmigrations",
  ];
  await assertDenied(
    tables.flatMap((table) => [
      `DELETE FROM ${table}`,
      `TRUNCATE ${table} CASCADE`,
      `DROP TABLE ${table} CASCADE`,
      `ALTER TABLE ${table} RENAME TO hacked`,
    ]),
  );
  await assertDenied(["SELECT delete_old_demos()"]);
});

test("the API can't link accounts, change demos or move data to another user", async () => {
  await assertDenied([
    "UPDATE users SET auth_user_id = gen_random_uuid()",
    "UPDATE users SET is_demo = false",
    "UPDATE users SET id = gen_random_uuid()",
    "INSERT INTO users (id) VALUES (gen_random_uuid())",
    ...["categories", "preset_foods", "entries", "goals"].flatMap((table) => [
      `UPDATE ${table} SET user_id = gen_random_uuid()`,
      `UPDATE ${table} SET id = gen_random_uuid()`,
    ]),
    "UPDATE usage_counts SET name = 'hacked'",
    "UPDATE usage_counts SET day = '2000-01-01'",
  ]);
});

test("the API can't read migrations, create anything or get more access", async () => {
  const { rows } = await adminPool.query("SELECT current_user AS login");
  await assertDenied([
    "SELECT * FROM pgmigrations",
    "SELECT created_at FROM users",
    "CREATE TABLE hacked (id integer)",
    "CREATE FUNCTION hacked() RETURNS integer LANGUAGE sql AS 'SELECT 1'",
    "CREATE SCHEMA hacked",
    "CREATE ROLE hacked",
    "ALTER ROLE calorie_tracker_api BYPASSRLS",
    `SET ROLE ${rows[0].login}`,
    "SELECT * FROM pg_authid",
  ]);
});

test("new tables aren't available to the API by default", async () => {
  const client = await adminPool.connect();
  try {
    await client.query("BEGIN");
    await client.query("CREATE TABLE new_table (id integer)");
    const { rows } = await client.query(
      `SELECT has_table_privilege('calorie_tracker_api', 'new_table',
        'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS access`,
    );
    assert.equal(rows[0].access, false);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
});
