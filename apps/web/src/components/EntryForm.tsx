import { MAX_NAME_LENGTH, type Category, type PresetFood } from "@calorie-tracker/shared";
import { useState, type FormEvent } from "react";
import { logFood } from "../data";
import { CategorySelect } from "./CategorySelect";
import { emptyMacroValues, MacroFields, toMacros, toMacroValues } from "./MacroFields";

interface Props {
  categories: Category[];
  /** Fills in the form when it first appears. */
  preset: PresetFood | null;
}

export function EntryForm({ categories, preset }: Props) {
  const [name, setName] = useState(preset?.name ?? "");
  const [quantity, setQuantity] = useState("1");
  const [macros, setMacros] = useState(() => toMacroValues(preset));
  const [selectedCategoryId, setSelectedCategoryId] = useState(preset?.categoryId ?? null);
  const [saveAsPreset, setSaveAsPreset] = useState(false);
  const [error, setError] = useState("");

  // The selected category may have been deleted since it was chosen.
  const categoryId = categories.some((category) => category.id === selectedCategoryId)
    ? selectedCategoryId
    : null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const trimmedName = name.trim();
    if (trimmedName === "") {
      setError("Please enter a food name.");
      return;
    }

    try {
      await logFood(
        { ...toMacros(macros), name: trimmedName, quantity: Number(quantity), categoryId },
        saveAsPreset,
      );
      setName("");
      setQuantity("1");
      setMacros(emptyMacroValues);
      setSaveAsPreset(false);
      setError("");
    } catch {
      setError("Could not save the food. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <label className="text-sm">
          Name
          <input
            className="mt-1 w-full rounded border border-gray-300 p-2"
            required
            maxLength={MAX_NAME_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="text-sm">
          Quantity
          <input
            className="mt-1 w-full rounded border border-gray-300 p-2"
            type="number"
            min="0.01"
            step="any"
            required
            // After choosing a preset, the quantity is usually the only thing to change.
            autoFocus={preset !== null}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
      </div>
      <p className="text-sm text-gray-600">Enter the macros for one serving.</p>
      <MacroFields values={macros} onChange={setMacros} />
      <div className="flex flex-wrap items-center gap-4">
        <CategorySelect
          label="Food category"
          categories={categories}
          value={categoryId}
          onChange={setSelectedCategoryId}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={saveAsPreset}
            onChange={(event) => setSaveAsPreset(event.target.checked)}
          />
          Save as preset
        </label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="rounded bg-black px-4 py-2 text-white">Add food</button>
    </form>
  );
}
