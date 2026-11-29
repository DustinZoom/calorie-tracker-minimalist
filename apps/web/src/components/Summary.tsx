import type { Goal, Macros } from "@calorie-tracker/shared";

const rows: { key: keyof Macros; label: string; unit: string }[] = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
];

export function Summary({ totals, goal }: { totals: Macros; goal: Goal | null }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {rows.map(({ key, label, unit }) => (
        <div key={key} className="rounded border border-gray-200 p-3">
          <dt className="text-sm text-gray-600">{label}</dt>
          <dd className="font-bold">
            {Math.round(totals[key])}
            {goal && ` / ${Math.round(goal[key])}`} {unit}
          </dd>
        </div>
      ))}
    </dl>
  );
}
