import type { Account } from "@calorie-tracker/shared";
import type { TokenUser } from "./auth";
import { setAuthUser, setCurrentUser, withTransaction } from "./db";
import { createDemoData } from "./demoData";
import { addDemoStart } from "./limits";
import { saveChanges } from "./sync";

/** Finds the app's user for a signed-in account. */
export async function findAccount({
  authUserId,
  isAnonymous,
}: TokenUser): Promise<Account | null> {
  return withTransaction("READ COMMITTED", async (client) => {
    await setAuthUser(client, authUserId);
    // is_demo must match too. Otherwise, turning a demo into a permanent account would give
    // someone full access.
    const { rows } = await client.query<Account>(
      `SELECT id AS "userId", is_demo AS "isDemo"
      FROM users
      WHERE auth_user_id = $1 AND is_demo = $2`,
      [authUserId, isAnonymous],
    );
    return rows[0] ?? null;
  });
}

/**
 * Creates a demo user with sample data in one transaction, so a demo can't be missing
 * some of its data. If this account already has a demo, nothing changes.
 */
export async function createDemo(authUserId: string, timezoneOffset: number): Promise<void> {
  await withTransaction("READ COMMITTED", async (client) => {
    await setAuthUser(client, authUserId);

    // If two requests arrive together, the second waits for the first, then does nothing.
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO users (auth_user_id, is_demo)
      VALUES ($1, true)
      ON CONFLICT (auth_user_id) DO NOTHING
      RETURNING id`,
      [authUserId],
    );

    // Opening an existing demo again doesn't count towards the limit.
    if (!rows[0]) return;
    await addDemoStart(client);
    await setCurrentUser(client, rows[0].id);
    await saveChanges(client, rows[0].id, createDemoData(new Date(), timezoneOffset));
  });
}
