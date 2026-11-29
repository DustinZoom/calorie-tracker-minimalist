import type { Entry } from "@calorie-tracker/shared";
import { deleteEntry } from "../data";

function formatTime(time: string): string {
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function EntryList({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) return <p className="mt-2 text-gray-600">No food logged yet.</p>;

  return (
    <ul className="mt-2 divide-y divide-gray-200">
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-center justify-between gap-4 py-3">
          <div>
            <p className="font-medium">
              {entry.name}
              {entry.quantity !== 1 && ` × ${entry.quantity}`}
            </p>
            <p className="text-sm text-gray-600">
              {Math.round(entry.calories * entry.quantity)} kcal, {formatTime(entry.loggedAt)}
            </p>
          </div>
          <button
            onClick={() => deleteEntry(entry.id)}
            aria-label={`Delete ${entry.name}`}
            className="text-sm text-red-700"
          >
            Delete
          </button>
        </li>
      ))}
    </ul>
  );
}
