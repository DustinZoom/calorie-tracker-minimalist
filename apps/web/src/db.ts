import type { Category, Entry, Goal, PresetFood } from "@calorie-tracker/shared";
import { Dexie, type Table } from "dexie";

export const db = new Dexie("calorie-tracker") as Dexie & {
  categories: Table<Category, string>;
  presetFoods: Table<PresetFood, string>;
  entries: Table<Entry, string>;
  goals: Table<Goal, string>;
};

// The first field is the primary key and the rest are indexes.
// Fields that aren't listed are still saved.
db.version(1).stores({
  categories: "id",
  presetFoods: "id",
  entries: "id, date",
  goals: "id",
});
