import { createApp } from "./app";
import { createSupabaseVerifier } from "./auth";
import { hasTooMuchAccess } from "./databaseLogin";
import { pool } from "./db";
import { isOnline } from "./environment";

/** Checks the database login, then creates the app with Supabase sign-in. */
export async function startApp() {
  if (await hasTooMuchAccess(pool)) {
    const message =
      "The database login has too much access. Use calorie_tracker_api and run all migrations.";
    if (isOnline()) throw new Error(message);
    console.warn(message);
  }

  return createApp(createSupabaseVerifier(process.env.SUPABASE_URL));
}
