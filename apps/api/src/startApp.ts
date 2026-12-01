import { createApp } from "./app";
import { createSupabaseVerifier } from "./auth";
import { checkDatabaseLogin } from "./databaseLogin";
import { pool } from "./db";

/** Checks the database login, then creates the app with Supabase sign-in. */
export async function startApp() {
  await checkDatabaseLogin(pool);
  return createApp(createSupabaseVerifier(process.env.SUPABASE_URL));
}
