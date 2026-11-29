import { caloriesFromMacros, type Macros } from "@calorie-tracker/shared";

/** Inputs hold text, so values stay as strings until the form is saved. */
export type MacroValues = Record<keyof Macros, string>;

export const emptyMacroValues: MacroValues = { calories: "", protein: "", carbs: "", fat: "" };

export function toMacroValues(macros: Macros | null): MacroValues {
  if (macros === null) return emptyMacroValues;
  return {
    calories: String(macros.calories),
    protein: String(macros.protein),
    carbs: String(macros.carbs),
    fat: String(macros.fat),
  };
}

export function toMacros(values: MacroValues): Macros {
  return {
    calories: Number(values.calories),
    protein: Number(values.protein),
    carbs: Number(values.carbs),
    fat: Number(values.fat),
  };
}

const fields: { key: keyof Macros; label: string }[] = [
  { key: "protein", label: "Protein (g)" },
  { key: "carbs", label: "Carbs (g)" },
  { key: "fat", label: "Fat (g)" },
  { key: "calories", label: "Calories" },
];

interface Props {
  values: MacroValues;
  onChange: (values: MacroValues) => void;
}

export function MacroFields({ values, onChange }: Props) {
  function handleChange(key: keyof Macros, value: string) {
    const next = { ...values, [key]: value };
    // Same as v1: changing a macro fills in calories, which can still be edited.
    if (key !== "calories") next.calories = String(caloriesFromMacros(toMacros(next)));
    onChange(next);
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {fields.map(({ key, label }) => (
        <label key={key} className="text-sm">
          {label}
          <input
            className="mt-1 w-full rounded border border-gray-300 p-2"
            type="number"
            min="0"
            step="any"
            required
            value={values[key]}
            onChange={(event) => handleChange(key, event.target.value)}
          />
        </label>
      ))}
    </div>
  );
}
