import type { Category, Entry } from "@calorie-tracker/shared";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { logFood } from "../data";
import { db } from "../db";

const MAX_RECENT_FOODS = 8;

interface Props {
  categories: Category[];
  /** Fills in the form, so the amount can be changed before adding it. */
  onChangeAmount: (food: Entry) => void;
}

/** The last few different foods logged, newest first, so they can be added again quickly. */
export function RecentFoods({ categories, onChangeAmount }: Props) {
  const [error, setError] = useState("");

  const foods = useLiveQuery(async () => {
    const entries = await db.entries.filter((entry) => entry.deletedAt === null).toArray();
    entries.sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));

    // The same food can be logged many times, so only keep the newest one with each name.
    const seen = new Set<string>();
    return entries
      .filter((entry) => {
        const name = entry.name.trim().toLowerCase();
        if (seen.has(name)) return false;
        seen.add(name);
        return true;
      })
      .slice(0, MAX_RECENT_FOODS);
  });

  if (foods === undefined) return null;
  if (foods.length === 0) {
    return <p className="text-sm text-gray-600">Foods you log will show up here.</p>;
  }

  async function addAgain(food: Entry) {
    setError("");
    try {
      // The category may have been deleted since this food was logged.
      const categoryId = categories.some((category) => category.id === food.categoryId)
        ? food.categoryId
        : null;
      await logFood(
        {
          name: food.name,
          calories: food.calories,
          protein: food.protein,
          carbs: food.carbs,
          fat: food.fat,
          quantity: 1,
          categoryId,
        },
        false,
      );
    } catch {
      setError("Could not add the food. Please try again.");
    }
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-gray-100">
        {foods.map((food) => (
          <li key={food.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="line-clamp-2 font-medium break-words">{food.name}</p>
              <p className="text-sm text-gray-600">
                {Math.round(food.calories)} kcal per serving
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button
                onClick={() => onChangeAmount(food)}
                aria-label={`Change the amount of ${food.name}`}
                className="text-sm text-gray-600 underline"
              >
                Amount
              </button>
              <button
                onClick={() => addAgain(food)}
                aria-label={`Add 1 serving of ${food.name}`}
                className="rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white"
              >
                + Add
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
