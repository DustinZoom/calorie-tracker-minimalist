import { goalForDate } from "./goals";
import { sumEntries } from "./macros";
import type { Entry, Goal, Macros } from "./types";

export interface DaySummary {
  date: string;
  entries: Entry[];
  totals: Macros;
  /** The goal that applied that day, or null if none was set. */
  goal: Goal | null;
}

/** Groups entries by day, newest day first. Days with no food are left out. */
export function summarizeDays(entries: Entry[], goals: Goal[]): DaySummary[] {
  const entriesByDate = new Map<string, Entry[]>();

  for (const entry of entries) {
    if (entry.deletedAt !== null) continue;

    const dayEntries = entriesByDate.get(entry.date);
    if (dayEntries) dayEntries.push(entry);
    else entriesByDate.set(entry.date, [entry]);
  }

  return [...entriesByDate]
    .map(([date, dayEntries]) => ({
      date,
      entries: dayEntries.sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
      totals: sumEntries(dayEntries),
      goal: goalForDate(goals, date),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));
}
