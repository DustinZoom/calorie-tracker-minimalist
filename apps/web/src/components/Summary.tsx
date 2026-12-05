import type { Goal, Macros } from "@calorie-tracker/shared";

const rows: { key: keyof Macros; label: string; unit: string }[] = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
];

function ProgressRow({
  label,
  unit,
  total,
  target,
  large,
}: {
  label: string;
  unit: string;
  total: number;
  target: number;
  large: boolean;
}) {
  const eaten = Math.round(total);
  const goal = Math.round(target);
  const difference = goal - eaten;
  const isOver = difference < 0;
  const percent = goal > 0 ? Math.min((eaten / goal) * 100, 100) : 0;

  return (
    <div>
      <div className={large ? "flex items-baseline justify-between gap-2" : "space-y-0.5"}>
        <span className={large ? "font-bold" : "block text-sm font-medium"}>{label}</span>
        {/* The words say whether it's over, so this doesn't rely on colour. */}
        <span
          className={`${large ? "" : "block "}text-sm ${isOver ? "font-medium text-amber-700" : "text-gray-600"}`}
        >
          {isOver ? `${-difference} ${unit} over` : `${difference} ${unit} left`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={eaten}
        aria-valuetext={`${eaten} of ${goal} ${unit}`}
        className={`mt-1 w-full overflow-hidden rounded-full bg-gray-200 ${large ? "h-3" : "h-2"}`}
      >
        <div
          className={`h-full rounded-full ${isOver ? "bg-amber-500" : "bg-emerald-600"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-1 text-sm text-gray-600">
        {eaten} / {goal} {unit}
      </p>
    </div>
  );
}

/** Shows what's been eaten today, and how much is left for each goal. */
export function Summary({ totals, goal }: { totals: Macros; goal: Goal | null }) {
  if (!goal) {
    return (
      <div className="space-y-3">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {rows.map(({ key, label, unit }) => (
            <div key={key}>
              <dt className="text-sm text-gray-600">{label}</dt>
              <dd className="font-bold">
                {Math.round(totals[key])} {unit}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-gray-600">Set a goal to see how much you have left.</p>
      </div>
    );
  }

  const [calories, ...macros] = rows;

  return (
    <div className="space-y-4">
      <ProgressRow {...calories!} total={totals.calories} target={goal.calories} large />
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {macros.map(({ key, label, unit }) => (
          <ProgressRow
            key={key}
            label={label}
            unit={unit}
            total={totals[key]}
            target={goal[key]}
            large={false}
          />
        ))}
      </div>
    </div>
  );
}
