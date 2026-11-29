/** Formats a time as its local calendar day, "YYYY-MM-DD". */
export function toLocalDate(time: Date): string {
  const year = time.getFullYear();
  const month = String(time.getMonth() + 1).padStart(2, "0");
  const day = String(time.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
