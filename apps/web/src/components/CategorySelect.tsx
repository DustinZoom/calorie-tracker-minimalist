import type { Category } from "@calorie-tracker/shared";

interface Props {
  label: string;
  categories: Category[];
  value: string | null;
  onChange: (categoryId: string | null) => void;
}

export function CategorySelect({ label, categories, value, onChange }: Props) {
  return (
    <select
      aria-label={label}
      className="rounded border border-gray-300 p-2 text-sm"
      // An empty option value means uncategorized, which is saved as null.
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">Uncategorized</option>
      {categories.map((category) => (
        <option key={category.id} value={category.id}>
          {category.name}
        </option>
      ))}
    </select>
  );
}
