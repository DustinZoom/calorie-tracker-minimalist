import { MAX_NAME_LENGTH, type Category, type PresetFood } from "@calorie-tracker/shared";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, type FormEvent } from "react";
import { addCategory, deleteCategory, deletePreset, setPresetCategory } from "../data";
import { db } from "../db";
import { CategorySelect } from "./CategorySelect";

interface Props {
  categories: Category[];
  onUse: (preset: PresetFood) => void;
}

export function PresetPanel({ categories, onUse }: Props) {
  const [search, setSearch] = useState("");
  /** "all", null for uncategorized, or a category ID. */
  const [filter, setFilter] = useState<string | null>("all");
  const [newCategory, setNewCategory] = useState("");

  const presets = useLiveQuery(() =>
    db.presetFoods.filter((preset) => preset.deletedAt === null).sortBy("name"),
  );
  if (presets === undefined) return null;

  // A preset can point to a deleted category, for example after an import.
  function categoryOf(preset: PresetFood): string | null {
    return categories.some((category) => category.id === preset.categoryId)
      ? preset.categoryId
      : null;
  }

  const visiblePresets = presets.filter(
    (preset) =>
      preset.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      (filter === "all" || categoryOf(preset) === filter),
  );

  async function handleAddCategory(event: FormEvent) {
    event.preventDefault();
    const name = newCategory.trim();
    if (name === "") return;
    await addCategory(name);
    setNewCategory("");
  }

  async function handleDeleteCategory(category: Category) {
    if (!window.confirm(`Delete "${category.name}"? Its foods will become uncategorized.`)) return;
    await deleteCategory(category.id);
    if (filter === category.id) setFilter("all");
  }

  const filters = [
    { id: "all", name: "All" },
    ...categories,
    { id: null, name: "Uncategorized" },
  ];
  const selectedCategory = categories.find((category) => category.id === filter);

  return (
    <div className="space-y-3 rounded border border-gray-200 p-3">
      <input
        type="search"
        aria-label="Search foods"
        placeholder="Search foods"
        className="w-full rounded border border-gray-300 p-2"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      <div className="flex flex-wrap gap-2">
        {filters.map(({ id, name }) => (
          <button
            key={id ?? "uncategorized"}
            onClick={() => setFilter(id)}
            aria-pressed={filter === id}
            className="rounded-full border border-gray-300 px-3 py-1 text-sm aria-pressed:bg-black aria-pressed:text-white"
          >
            {name}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form onSubmit={handleAddCategory} className="flex gap-2">
          <input
            aria-label="New category name"
            placeholder="New category"
            className="w-36 rounded border border-gray-300 p-2 text-sm"
            maxLength={MAX_NAME_LENGTH}
            value={newCategory}
            onChange={(event) => setNewCategory(event.target.value)}
          />
          <button className="rounded border border-gray-300 px-3 text-sm">Add category</button>
        </form>
        {selectedCategory && (
          <button
            onClick={() => handleDeleteCategory(selectedCategory)}
            className="text-sm text-red-700"
          >
            Delete "{selectedCategory.name}"
          </button>
        )}
      </div>

      {visiblePresets.length === 0 ? (
        <p className="text-sm text-gray-600">
          {presets.length === 0
            ? 'No saved foods yet. Tick "Save as preset" when you add a food.'
            : "No foods match."}
        </p>
      ) : (
        <ul className="max-h-80 divide-y divide-gray-200 overflow-y-auto">
          {visiblePresets.map((preset) => (
            <li key={preset.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium">{preset.name}</p>
                <p className="text-sm text-gray-600">
                  {preset.calories} kcal, P {preset.protein}g, C {preset.carbs}g, F {preset.fat}g
                </p>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <CategorySelect
                  label={`Category for ${preset.name}`}
                  categories={categories}
                  value={categoryOf(preset)}
                  onChange={(categoryId) => setPresetCategory(preset.id, categoryId)}
                />
                <button onClick={() => onUse(preset)} aria-label={`Use ${preset.name}`}>
                  Use
                </button>
                <button
                  onClick={() => deletePreset(preset.id)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="text-red-700"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
