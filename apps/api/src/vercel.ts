import { attachDatabasePool } from "@vercel/functions/db-connections";
import { pool } from "./db";
import { startApp } from "./startApp";

// Vercel can pause the API between requests. This closes unused connections first, so the
// API doesn't try to use one that's been lost.
attachDatabasePool(pool);

/** Vercel sends each API request to this Express app. */
export default await startApp();
