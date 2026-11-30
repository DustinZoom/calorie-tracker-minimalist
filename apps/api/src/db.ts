import pg from "pg";
import { checkDatabaseUrl } from "./databaseUrl";

const { DATE, TIMESTAMPTZ } = pg.types.builtins;

// Keep dates as "YYYY-MM-DD". By default, pg turns them into a Date, which can change the day.
pg.types.setTypeParser(DATE, (value) => value);

// Use the same UTC format as the app, so times can be compared as text.
const parseTime = pg.types.getTypeParser(TIMESTAMPTZ);
pg.types.setTypeParser(TIMESTAMPTZ, (value) => parseTime(value).toISOString());

export const pool = new pg.Pool({
  connectionString: checkDatabaseUrl(process.env.DATABASE_URL),
  // Leaves room for migrations, because each connection also uses one from the host's pooler.
  max: 5,
  // Stops requests waiting forever if the database can't be reached.
  connectionTimeoutMillis: 10_000,
});

// Without this, losing an unused connection would stop the API.
pool.on("error", (error) => console.error("Database connection error:", error));

/**
 * Runs queries in one transaction. If anything fails, none of the changes are saved.
 * All queries for synced data use this, so row-level security can be added here later.
 */
export async function withTransaction<T>(
  isolation: "READ COMMITTED" | "REPEATABLE READ",
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let connectionFailed = false;

  try {
    await client.query(`BEGIN ISOLATION LEVEL ${isolation}`);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      connectionFailed = true;
    }
    throw error;
  } finally {
    // Passing true closes the connection, so a broken one isn't used again.
    client.release(connectionFailed);
  }
}
