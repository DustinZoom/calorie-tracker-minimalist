import { accountSchema } from "@calorie-tracker/shared";
import { z } from "zod";

const STORAGE_KEY = "calorie-tracker-account";

/** Saved in the browser, so the app still opens offline or when sign-in has expired. */
const savedAccountSchema = accountSchema.extend({
  /** The Supabase Auth account this belongs to, which has a different ID from the app's user. */
  authUserId: z.uuid(),
});

export type SavedAccount = z.infer<typeof savedAccountSchema>;

function readAccount(): SavedAccount | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === null ? null : savedAccountSchema.parse(JSON.parse(saved));
  } catch {
    return null;
  }
}

/** Stays the same until the page reloads, so one page can't mix data from two accounts. */
export const currentAccount = readAccount();

/** Saves the account, then reloads so the page opens the right database. */
export function switchAccount(account: SavedAccount | null) {
  if (account) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(account));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
  location.reload();
}

// Other tabs need to change accounts too. The key is null if all the saved data was cleared.
window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY || event.key === null) location.reload();
});
