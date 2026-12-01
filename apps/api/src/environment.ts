/** Whether the API is running on a host, not just on this computer. */
export function isOnline(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV !== undefined;
}

/**
 * Only allows local development and Vercel previews for now. Anything else is blocked, even if
 * Vercel's settings are missing. Section 2 of TODO.md lists what's needed before this changes.
 */
export function checkReadyToRun(): void {
  if (isOnline() && process.env.VERCEL_ENV !== "preview") {
    throw new Error("The API isn't ready to run in production");
  }
}
