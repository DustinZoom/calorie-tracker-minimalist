import { AuthClient, isAuthRetryableFetchError } from "@supabase/auth-js";
import { currentAccount } from "./account";

// Read these one at a time. Otherwise, Vite adds every setting to the live build.
const supabaseUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL;
const publishableKey: string | undefined = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/**
 * Handles sign-in. It only works in local development and Vercel previews until the API
 * is ready to go online. Otherwise, or if sign-in isn't set up, it's null. Without it, the app only saves data in this browser.
 */
export const auth: InstanceType<typeof AuthClient> | null =
  (import.meta.env.DEV || import.meta.env.VERCEL_ENV === "preview") &&
  supabaseUrl &&
  publishableKey
    ? new AuthClient({
        url: new URL("/auth/v1", supabaseUrl).href,
        headers: { apikey: publishableKey },
        storageKey: "calorie-tracker-auth",
        // GitHub sends back a one-time code instead of putting tokens in the URL.
        flowType: "pkce",
      })
    : null;

/** The user needs to sign in again. */
export class SignInError extends Error {}

export async function signInWithGitHub() {
  const { error } = await auth!.signInWithOAuth({
    provider: "github",
    options: { redirectTo: location.origin },
  });
  if (error) throw error;
}

/** Sends a request using an access token. */
export function fetchWithToken(
  path: string,
  token: string,
  body?: unknown,
  timeoutMs = 30_000,
): Promise<Response> {
  return fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
    // Stops a stalled request from holding up later ones.
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/**
 * Sends a request for the account this page is using. Another tab could have signed in to a
 * different account, so this stops data from being sent to the wrong one.
 */
export async function fetchAsAccount(
  path: string,
  body?: unknown,
  timeoutMs?: number,
): Promise<Response> {
  if (!auth || !currentAccount) throw new SignInError("Not signed in");

  const { data, error } = await auth.getSession();
  // This could just be a connection problem, so the user might still be signed in.
  if (isAuthRetryableFetchError(error)) throw error;

  // The ID and token come from the same session, so they always match each other.
  if (data.session?.user.id !== currentAccount.authUserId) {
    throw new SignInError("Not signed in to this account");
  }

  const response = await fetchWithToken(path, data.session.access_token, body, timeoutMs);
  // A 403 means the account can't use the app anymore, such as when a demo has been deleted.
  if (response.status === 401 || response.status === 403) {
    throw new SignInError("The API didn't accept this account");
  }
  return response;
}
