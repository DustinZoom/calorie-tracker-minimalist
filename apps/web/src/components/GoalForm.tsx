import type { Goal } from "@calorie-tracker/shared";
import { useState, type FormEvent } from "react";
import { saveGoal } from "../data";
import { MacroFields, toMacros, toMacroValues } from "./MacroFields";

interface Props {
  goal: Goal | null;
  onClose: () => void;
}

export function GoalForm({ goal, onClose }: Props) {
  const [values, setValues] = useState(() => toMacroValues(goal));
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await saveGoal(toMacros(values));
      onClose();
    } catch {
      setError("Could not save the goal. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-3">
      <MacroFields values={values} onChange={setValues} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button className="rounded bg-black px-4 py-2 text-white">Save goal</button>
        <button type="button" onClick={onClose} className="rounded border border-gray-300 px-4 py-2">
          Cancel
        </button>
      </div>
    </form>
  );
}
