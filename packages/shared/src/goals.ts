import type { Goal } from "./types";

/**
 * Finds the goal that applied on a given day ("YYYY-MM-DD").
 * Returns null if no goal had been set by then.
 */
export function goalForDate(goals: Goal[], date: string): Goal | null {
  let best: Goal | null = null;

  for (const goal of goals) {
    if (goal.deletedAt !== null) continue;
    if (goal.effectiveFrom > date) continue;

    // Goals can arrive in any order, so compare instead of taking the last one.
    if (
      best === null ||
      goal.effectiveFrom > best.effectiveFrom ||
      (goal.effectiveFrom === best.effectiveFrom && goal.updatedAt > best.updatedAt)
    ) {
      best = goal;
    }
  }

  return best;
}
