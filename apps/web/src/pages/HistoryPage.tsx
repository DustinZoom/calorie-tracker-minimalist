import { summarizeDays, type DaySummary } from "@calorie-tracker/shared";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { EntryList } from "../components/EntryList";
import { db } from "../db";

const DAYS_PER_PAGE = 30;

function compareWithTarget({ totals, goal }: DaySummary): string {
  if (goal === null) return "No target set";

  const difference = Math.round(totals.calories) - Math.round(goal.calories);
  if (difference === 0) return "On target";
  return difference < 0 ? `${-difference} kcal under target` : `${difference} kcal over target`;
}

export function HistoryPage({ today }: { today: string }) {
  const [daysShown, setDaysShown] = useState(DAYS_PER_PAGE);

  const days = useLiveQuery(async () => {
    // Today isn't finished yet, so only past days are compared.
    const entries = await db.entries.where("date").below(today).toArray();
    const goals = await db.goals.toArray();
    return summarizeDays(entries, goals);
  }, [today]);

  if (days === undefined) return null;

  return (
    <section>
      <h2 className="text-xl font-bold">Past days</h2>
      {days.length === 0 && <p className="mt-2 text-gray-600">No past days yet.</p>}

      <div className="mt-2 divide-y divide-gray-200">
        {days.slice(0, daysShown).map((day) => (
          <details key={day.date} className="py-3">
            <summary className="cursor-pointer">
              <span className="font-medium">{day.date}</span>
              <span className="ml-3">
                {Math.round(day.totals.calories)}
                {day.goal && ` / ${Math.round(day.goal.calories)}`} kcal
              </span>
              <span className="ml-3 text-sm text-gray-600">{compareWithTarget(day)}</span>
            </summary>
            <div className="pl-4">
              <EntryList entries={day.entries} />
            </div>
          </details>
        ))}
      </div>

      {days.length > daysShown && (
        <button
          onClick={() => setDaysShown(daysShown + DAYS_PER_PAGE)}
          className="mt-4 rounded border border-gray-300 px-4 py-2"
        >
          Show more
        </button>
      )}
    </section>
  );
}
