/** Whether the API is running on a host, not just on this computer. */
export function isOnline(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV !== undefined;
}
