import {
  macrosResultSchema,
  type MacrosRequest,
  type MacrosResult,
} from "@calorie-tracker/shared";
import { useState, type FormEvent } from "react";
import { useCoach } from "../../useCoach";
import { CoachButton, CoachCard } from "./CoachCard";
import { FeedbackView } from "./FeedbackView";

const macros = [
  { key: "protein", label: "Protein" },
  { key: "carbs", label: "Carbs" },
  { key: "fat", label: "Fat" },
] as const;

function MacrosTable({ goal, average, daysLogged }: Omit<MacrosResult, "feedback">) {
  const columns = [
    { label: "Goal", values: goal },
    { label: "Average", values: average },
  ];

  return (
    <div className="space-y-2">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="py-2">Per day</th>
            {columns.map(({ label }) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th className="py-1 font-normal">Calories</th>
            {columns.map(({ label, values }) => (
              <td key={label}>{values ? `${Math.round(values.calories)} kcal` : "-"}</td>
            ))}
          </tr>
          {macros.map((macro) => (
            <tr key={macro.key}>
              <th className="py-1 font-normal">{macro.label}</th>
              {columns.map(({ label, values }) => (
                <td key={label}>
                  {values ? `${values[macro.key]}g (${values.gramsPerKg[macro.key]}g/kg)` : "-"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-gray-600">
        {average
          ? `The average uses ${daysLogged} of the last 7 days. Today and days with no food aren't included.`
          : `There's no average yet. It needs food logged on at least 3 of the last 7 days, not counting today, and you have ${daysLogged}.`}
      </p>
    </div>
  );
}

export function MacrosCard({ userId, today }: { userId: string; today: string }) {
  const [weight, setWeight] = useState("");
  const [phase, setPhase] = useState<MacrosRequest["phase"]>("cutting");
  const [strengthTraining, setStrengthTraining] = useState(true);
  const { result, error, loading, ask } = useCoach("/coach/macros", userId, macrosResultSchema);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const request: MacrosRequest = { today, weightKg: Number(weight), phase, strengthTraining };
    void ask(request);
  }

  return (
    <CoachCard
      title="Rate my macros"
      description="Checks your goal and recent average. Your weight isn't saved or sent to the AI."
      error={error}
      loading={loading}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Weight (kg)
            <input
              className="mt-1 w-full rounded border border-gray-300 p-2"
              type="number"
              min="30"
              max="300"
              step="any"
              required
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
            />
          </label>
          <label className="text-sm">
            I'm currently
            <select
              className="mt-1 w-full rounded border border-gray-300 p-2"
              value={phase}
              onChange={(event) => setPhase(event.target.value as MacrosRequest["phase"])}
            >
              <option value="cutting">Cutting</option>
              <option value="maintaining">Maintaining</option>
              <option value="bulking">Bulking</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={strengthTraining}
            onChange={(event) => setStrengthTraining(event.target.checked)}
          />
          I do strength training
        </label>
        <CoachButton loading={loading}>Rate my macros</CoachButton>
      </form>

      {result && (
        <>
          <MacrosTable {...result} />
          <FeedbackView feedback={result.feedback} />
          <p className="text-sm text-gray-600">
            Any typical ranges come from the AI and haven't been checked against a source.
          </p>
        </>
      )}
    </CoachCard>
  );
}
