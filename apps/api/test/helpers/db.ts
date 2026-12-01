import assert from "node:assert/strict";
import pg from "pg";
import { pool } from "../../src/db";

// The API code uses its limited login, so the tests fail if it's missing any access.
// The admin login is only for adding, checking and deleting test data.
for (const name of ["DATABASE_URL", "ADMIN_DATABASE_URL"]) {
  const { hostname } = new URL(process.env[name] ?? "");
  assert.ok(["127.0.0.1", "localhost"].includes(hostname), `${name} must be a local database`);
}

export const adminPool = new pg.Pool({
  connectionString: process.env.ADMIN_DATABASE_URL,
  connectionTimeoutMillis: 10_000,
});

export async function closePools() {
  await Promise.all([pool.end(), adminPool.end()]);
}
