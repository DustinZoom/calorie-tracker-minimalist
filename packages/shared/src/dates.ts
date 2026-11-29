/** Formats a time as its local calendar day, "YYYY-MM-DD". */
export function toLocalDate(time: Date): string {
  const year = time.getFullYear();
  const month = String(time.getMonth() + 1).padStart(2, "0");
  const day = String(time.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Gets the updatedAt for a change. It's always later than the version being changed,
 * even if that version came from a device with a fast clock.
 */
export function nextUpdatedAt(previous: string, now: Date): string {
  return new Date(Math.max(now.getTime(), Date.parse(previous) + 1)).toISOString();
}
