import { goalForDate, sumEntries, type PresetFood } from "@calorie-tracker/shared";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { EntryForm } from "../components/EntryForm";
import { EntryList } from "../components/EntryList";
import { GoalForm } from "../components/GoalForm";
import { PresetPanel } from "../components/PresetPanel";
import { Summary } from "../components/Summary";
import { db } from "../db";

export function TodayPage({ today }: { today: string }) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const [formStart, setFormStart] = useState<{ key: number; preset: PresetFood | null }>({
    key: 0,
    preset: null,
  });

  // These run again when the data they read changes, so the screen stays up to date.
  const goals = useLiveQuery(() => db.goals.toArray());
  const categories = useLiveQuery(() =>
    db.categories.filter((category) => category.deletedAt === null).sortBy("name"),
  );
  const entries = useLiveQuery(
    () =>
      db.entries
        .where("date")
        .equals(today)
        .filter((entry) => entry.deletedAt === null)
        .sortBy("loggedAt"),
    [today],
  );

  // These are undefined until the first read finishes.
  if (goals === undefined || categories === undefined || entries === undefined) return null;

  const goal = goalForDate(goals, today);

  return (
    <div className="space-y-8">
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{today}</h2>
          {!editingGoal && (
            <button
              onClick={() => setEditingGoal(true)}
              className="rounded border border-gray-300 px-4 py-2"
            >
              {goal ? "Edit goal" : "Set goal"}
            </button>
          )}
        </div>
        <Summary totals={sumEntries(entries)} goal={goal} />
        {editingGoal && <GoalForm goal={goal} onClose={() => setEditingGoal(false)} />}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">Add food</h2>
          <button
            onClick={() => setShowPresets(!showPresets)}
            aria-expanded={showPresets}
            className="rounded border border-gray-300 px-4 py-2"
          >
            {showPresets ? "Hide my foods" : "My foods"}
          </button>
        </div>
        {/* A new key makes React create a new form, filled in from the chosen preset. */}
        <EntryForm key={formStart.key} categories={categories} preset={formStart.preset} />
        {showPresets && (
          <PresetPanel
            categories={categories}
            onUse={(preset) => setFormStart({ key: formStart.key + 1, preset })}
          />
        )}
      </section>

      <section>
        <h2 className="text-xl font-bold">Today's food</h2>
        <EntryList entries={entries} />
      </section>
    </div>
  );
}
