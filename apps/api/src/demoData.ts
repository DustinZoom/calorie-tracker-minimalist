import type {
  Category,
  Entry,
  Goal,
  Macros,
  PresetFood,
  SyncData,
  SyncFields,
} from "@calorie-tracker/shared";
import { randomUUID } from "node:crypto";
import { demoFoods, type DemoFoodName } from "./demoFoods";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

type Meal = [food: DemoFoodName, hour: number, quantity?: number];

/**
 * From the oldest day to today, which only has breakfast and lunch.
 * I haven't logged enough days in v2 yet, so the sample days are made up using my real foods,
 * except for one real day.
 */
const days: Meal[][] = [
  [
    ["nutri grain high protein - kellogg", 9],
    ["australian skim -coles", 9],
    ["shin ramyun", 13],
    ["pepsi", 13],
    ["Chicken Breast Steaks Sweet Soy -Woolworths", 19, 2],
    ["pork medallions woolworths", 19],
    ["Mandarin medium", 20],
    ["sea salt kettle", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["high protein oat - so good", 9],
    ["Mi Goreng", 13],
    ["medium egg", 13, 2],
    ["1 medium banana", 16],
    ["lamb leg steaks - woolworths", 19, 2],
    ["coke", 19],
    ["mini drumstick - peter", 21],
  ],
  [
    ["1 medium banana", 9],
    ["黑豆浆 - 京造", 9],
    ["pasta 100g", 13],
    ["Chicken Breast Strips Smokey - woolworths", 13, 2],
    ["250ml sprite", 16],
    ["chicken schnitzels - woolworths", 19],
    ["pepsi", 19],
    ["thin rice crackers - woolworths", 21],
    ["crowns mint - monarc", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["australian skim -coles", 9],
    ["chapagetti - ns", 13],
    ["seaweed - korean brand", 13],
    ["southern style chicken portions-aldi", 19, 2],
    ["pepsi", 19, 2],
  ],
  [
    ["黑豆浆 - 京造", 9],
    ["medium egg", 9, 2],
    ["过桥米线 - 云品鲜", 13],
    ["herb garlic kangaroo steak - k-roo", 19, 2],
    ["coke", 19],
    ["sea salt kettle", 21, 2],
  ],
  [
    ["1 medium banana", 10],
    ["mexican chicken roll - woolworths", 13],
    ["samyang cheese", 18],
    ["chicken thigh steaks - aldi", 18, 2],
    ["pepsi", 18],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["high protein oat - so good", 9],
    ["sarigomtang beef noodle - ns", 13],
    ["medium egg", 13],
    ["chicken wings", 19],
    ["pepsi", 19, 2],
    ["chicken chips thin", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["australian skim -coles", 9],
    ["香菇炖鸡面 康师傅", 13],
    ["Mandarin medium", 15, 2],
    ["beef steaks - woolworths", 19, 2],
    ["pepsi", 19],
    ["mini drumstick - peter", 21],
  ],
  [
    ["黑豆浆 - 京造", 9],
    ["medium egg", 9, 2],
    ["pasta 100g", 13, 1.5],
    ["High Protein Chicken Tenders", 13],
    ["Dekopon medium", 16],
    ["Chicken Breast Steaks Sweet Soy -Woolworths", 19],
    ["250ml sprite", 19],
    ["thin rice crackers - woolworths", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["high protein oat - so good", 9],
    ["蘑菇面 - 有你一面", 13],
    ["lamb leg steaks - woolworths", 13],
    ["prosciutto wrapped chicken breast - aldi", 19],
    ["coke", 19],
    ["princles original", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["1 medium banana", 9],
    ["沙县拌面 南山婆 125g", 13],
    ["Beef Peppered Steak - aldi", 13],
    ["southern style chicken portions-aldi", 19],
    ["pepsi", 19, 2],
    ["sea salt kettle", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["australian skim -coles", 9],
    ["potato ramen samyang", 13],
    ["Chicken Breast Strips Smokey - woolworths", 13],
    ["1 medium banana", 16],
    ["High Protein Chicken Tenders", 19],
    ["pepsi", 19],
    ["瓜子 20g带壳", 21],
  ],
  [
    ["黑豆浆 - 京造", 10],
    ["两掺 - 宛禾", 13],
    ["seaweed - korean brand", 13],
    ["chicken wings", 19],
    ["coke", 19],
    ["mini drumstick - peter", 21, 2],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["high protein oat - so good", 9],
    ["藤椒牛肉面 康师傅", 13],
    ["medium egg", 13],
    ["Mandarin medium", 16],
    ["bbq pork scotch fillet - aldi", 18],
    ["lamb leg steaks - woolworths", 19],
    ["pepsi", 19],
    ["crowns mint - monarc", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["australian skim -coles", 9],
    ["shin ramyun", 13],
    ["Mandarin medium", 16],
    ["southern style chicken portions-aldi", 19],
    ["pepsi", 19, 2],
    ["sea salt kettle", 21],
  ],
  [
    ["1 medium banana", 9],
    ["chapagetti - ns", 13],
    ["Chicken Breast Steaks Sweet Soy -Woolworths", 13],
    ["princles original", 16],
    ["chicken thigh steaks - aldi", 19],
    ["coke", 19],
    ["mini drumstick - peter", 21],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["high protein oat - so good", 9],
    ["过桥米线 - 云品鲜", 13],
    ["medium egg", 13],
    ["Chicken Breast Steaks Sweet Soy -Woolworths", 19, 2],
    ["pepsi", 19],
    ["chicken chips thin", 21],
  ],
  [
    ["黑豆浆 - 京造", 9],
    ["mexican chicken roll - woolworths", 13],
    ["pepsi", 13, 2],
    ["Mi Goreng", 19],
    ["medium egg", 19],
    ["chicken schnitzels - woolworths", 19],
    ["sea salt kettle", 21],
  ],
  // This is everything I logged on 29 November 2026. The times are made up.
  [
    ["potato ramen samyang", 14],
    ["pepsi", 14, 3],
    ["southern style chicken portions-aldi", 19, 2],
    ["lamb leg steaks - woolworths", 19],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["australian skim -coles", 9],
    ["samyang cheese", 13],
    ["chicken wings", 19],
    ["coke", 19],
    ["mini drumstick - peter", 21, 2],
  ],
  [
    ["nutri grain high protein - kellogg", 9],
    ["high protein oat - so good", 9],
    ["shin ramyun", 13],
    ["medium egg", 13],
    ["pepsi", 13],
  ],
];

/** My real goals. The second starts after a week, so History shows which goal applied each day. */
const goals: { day: number; macros: Macros }[] = [
  { day: 0, macros: { calories: 1646, protein: 90, carbs: 200, fat: 54 } },
  { day: 7, macros: { calories: 1646, protein: 110, carbs: 180, fat: 54 } },
];

/** Creates the demo's data using the visitor's local days and times. */
export function createDemoData(now: Date, timezoneOffset: number): SyncData {
  const offsetMs = timezoneOffset * MINUTE_MS;
  // This moves the visitor's local date into UTC, so it doesn't depend on the server's timezone.
  const today = Date.parse(new Date(now.getTime() - offsetMs).toISOString().slice(0, 10));
  const firstDay = today - (days.length - 1) * DAY_MS;

  function newSyncFields(): SyncFields {
    return { id: randomUUID(), updatedAt: now.toISOString(), deletedAt: null };
  }

  function toDate(dayIndex: number): string {
    return new Date(firstDay + dayIndex * DAY_MS).toISOString().slice(0, 10);
  }

  const categoryNames = demoFoods.map((food) => food.category).filter((name) => name !== null);
  const categories = [...new Set(categoryNames)].map(
    (name): Category => ({ ...newSyncFields(), name }),
  );
  const categoryIds = new Map<string | null, string>(categories.map(({ id, name }) => [name, id]));
  const foods = new Map<DemoFoodName, (typeof demoFoods)[number]>(
    demoFoods.map((food) => [food.name, food]),
  );

  function toFood({ category, ...food }: (typeof demoFoods)[number]): PresetFood {
    return { ...newSyncFields(), ...food, categoryId: categoryIds.get(category) ?? null };
  }

  const entries = days.flatMap((meals, dayIndex) =>
    meals.map(([food, hour, quantity = 1]): Entry => {
      const time = firstDay + dayIndex * DAY_MS + hour * 60 * MINUTE_MS + offsetMs;
      return {
        // The types make sure every food is in demoFoods.
        ...toFood(foods.get(food)!),
        quantity,
        date: toDate(dayIndex),
        // Early in the day, some of today's meals would otherwise be in the future.
        loggedAt: new Date(Math.min(time, now.getTime())).toISOString(),
      };
    }),
  );

  return {
    categories,
    presetFoods: demoFoods.map(toFood),
    entries,
    goals: goals.map(
      ({ day, macros }): Goal => ({ ...newSyncFields(), ...macros, effectiveFrom: toDate(day) }),
    ),
  };
}
