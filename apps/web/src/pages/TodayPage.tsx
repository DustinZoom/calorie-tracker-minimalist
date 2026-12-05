import { goalForDate, sumEntries, type PresetFood } from "@calorie-tracker/shared";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, type ReactNode } from "react";
import { EntryForm } from "../components/EntryForm";
import { EntryList } from "../components/EntryList";
import { GoalForm } from "../components/GoalForm";
import { PresetPanel } from "../components/PresetPanel";
import { RecentFoods } from "../components/RecentFoods";
import { Summary } from "../components/Summary";
import { db } from "../db";

/** A bordered box, so each part of the page is easy to tell apart. */
function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-gray-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Recent foods start hidden to save space. Choosing Show is remembered in this browser. */
const SHOW_RECENT_KEY = "calorie-tracker-show-recent";

export function TodayPage({ today }: { today: string }) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [showRecent, setShowRecent] = useState(() => localStorage.getItem(SHOW_RECENT_KEY) === "true");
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

  function toggleRecent() {
    if (showRecent) localStorage.removeItem(SHOW_RECENT_KEY);
    else localStorage.setItem(SHOW_RECENT_KEY, "true");
    setShowRecent(!showRecent);
  }

  /** Fills in the form with a food, then moves to it so the amount can be changed. */
  function startForm(preset: PresetFood) {
    setFormStart({ key: formStart.key + 1, preset });
    document.getElementById("add-food")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="space-y-4">
      <Card
        title={today}
        action={
          !editingGoal && (
            <button
              onClick={() => setEditingGoal(true)}
              className="rounded border border-gray-300 px-3 py-1.5 text-sm"
            >
              {goal ? "Edit goal" : "Set goal"}
            </button>
          )
        }
      >
        <Summary totals={sumEntries(entries)} goal={goal} />
        {editingGoal && <GoalForm goal={goal} onClose={() => setEditingGoal(false)} />}
      </Card>

      <Card
        title="Recent foods"
        action={
          <button
            onClick={toggleRecent}
            aria-expanded={showRecent}
            aria-controls="recent-foods"
            className="rounded border border-gray-300 px-3 py-1.5 text-sm"
          >
            {showRecent ? "Hide" : "Show"}
          </button>
        }
      >
        {showRecent && (
          <div id="recent-foods">
            <RecentFoods categories={categories} onChangeAmount={startForm} />
          </div>
        )}
      </Card>

      <div id="add-food" className="scroll-mt-4">
        <Card
          title="Add food"
          action={
            <button
              onClick={() => setShowPresets(!showPresets)}
              aria-expanded={showPresets}
              className="rounded border border-gray-300 px-3 py-1.5 text-sm"
            >
              {showPresets ? "Hide my foods" : "Search my foods"}
            </button>
          }
        >
          {showPresets && <PresetPanel categories={categories} onUse={startForm} />}
          {/* A new key makes React create a new form, filled in from the chosen food. */}
          <EntryForm key={formStart.key} categories={categories} preset={formStart.preset} />
        </Card>
      </div>

      <Card title="Today's food">
        <EntryList entries={entries} />
      </Card>
    </div>
  );
}
