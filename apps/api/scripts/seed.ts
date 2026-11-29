import { pool } from "../src/db";

// Adds the local test user. The same ID is in apps/web/.env.example.
const DEV_USER_ID = "00000000-0000-4000-8000-000000000001";

const databaseHost = new URL(process.env.DATABASE_URL ?? "").hostname;
if (!["127.0.0.1", "localhost"].includes(databaseHost)) {
  throw new Error("The test user can only be added to a local database");
}

await pool.query("INSERT INTO users (id) VALUES ($1) ON CONFLICT DO NOTHING", [DEV_USER_ID]);
await pool.end();
console.log("Local test user is ready");
