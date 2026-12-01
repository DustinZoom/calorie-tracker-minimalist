import {
  feedbackSchema,
  foodIdeasSchema,
  type Account,
  type DailyMacros,
  type DietRequest,
  type DietResult,
  type FoodIdea,
  type FoodIdeas,
  type FoodIdeasRequest,
  type Macros,
  type MacrosRequest,
  type MacrosResult,
} from "@calorie-tracker/shared";
import { getDietData, getKnownFoods, getMacroData } from "./coachData";
import { DIET_PROMPT, FOOD_IDEAS_PROMPT, MACROS_PROMPT } from "./coachPrompts";
import { addCoachUse } from "./limits";
import { askLlm, CoachError } from "./llm";

/** Keeps the prompt short. Suggestions are still compared with every known food. */
const MAX_KNOWN_FOODS_IN_PROMPT = 150;

/** Stops long names from using up the LLM limit. */
const MAX_KNOWN_FOODS_LENGTH = 4000;

/** The LLM suggests more than this, in case some aren't new. */
const MAX_IDEAS_PER_TYPE = 3;

function round(value: number, decimals = 1): number {
  return Number(value.toFixed(decimals));
}

function getDailyMacros(macros: Macros, weightKg: number): DailyMacros {
  return {
    calories: round(macros.calories),
    protein: round(macros.protein),
    carbs: round(macros.carbs),
    fat: round(macros.fat),
    gramsPerKg: {
      protein: round(macros.protein / weightKg, 2),
      carbs: round(macros.carbs / weightKg, 2),
      fat: round(macros.fat / weightKg, 2),
    },
  };
}

/** Returns null instead of dividing by zero. */
function percent(value: number, total: number): number | null {
  return total > 0 ? round((100 * value) / total, 0) : null;
}

function getPercentOfGoal(average: Macros, goal: Macros) {
  return {
    calories: percent(average.calories, goal.calories),
    protein: percent(average.protein, goal.protein),
    carbs: percent(average.carbs, goal.carbs),
    fat: percent(average.fat, goal.fat),
  };
}

export async function rateMacros(
  account: Account,
  { today, weightKg, phase, strengthTraining }: MacrosRequest,
): Promise<MacrosResult> {
  const { goal, average, daysLogged } = await getMacroData(account.userId, today);
  if (!goal && !average) {
    throw new CoachError(422, "Set a goal, or log food on at least 3 of the last 7 days.");
  }

  const dailyGoal = goal && getDailyMacros(goal, weightKg);
  const dailyAverage = average && getDailyMacros(average, weightKg);

  await addCoachUse(account);

  // Don't add the weight, macro totals or calories here. Someone could use the totals
  // and the amounts per kg to work out the user's weight.
  const feedback = await askLlm(feedbackSchema, MACROS_PROMPT, {
    phase,
    strengthTraining,
    goal: dailyGoal && { gramsPerKg: dailyGoal.gramsPerKg },
    average:
      average && dailyAverage
        ? {
            daysLogged,
            gramsPerKg: dailyAverage.gramsPerKg,
            percentOfGoal: goal && getPercentOfGoal(average, goal),
          }
        : null,
  });

  return { goal: dailyGoal, average: dailyAverage, daysLogged, feedback };
}

export async function rateDiet(account: Account, { today }: DietRequest): Promise<DietResult> {
  const { daysLogged, foods } = await getDietData(account.userId, today);
  if (daysLogged === 0) throw new CoachError(422, "Log some food first.");

  const roundedFoods = foods.map((food) => ({
    name: food.name,
    servings: round(food.servings),
    caloriePercent: round(food.caloriePercent),
    proteinPercent: round(food.proteinPercent),
    carbPercent: round(food.carbPercent),
    fatPercent: round(food.fatPercent),
  }));

  await addCoachUse(account);
  const feedback = await askLlm(feedbackSchema, DIET_PROMPT, { daysLogged, foods: roundedFoods });

  return { daysLogged, foods: roundedFoods, feedback };
}

/** Splits a name into lowercase words. A simple plural such as "eggs" becomes "egg". */
function getWords(name: string): string[] {
  const words = name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.map((word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word));
}

/**
 * Leaves out repeated ideas, and foods the user already has. An idea counts as known if
 * all its words are in one known food. For example, "chicken breast" matches "chicken
 * breast fillets". This can't match different names for the same food, such as "kumara"
 * and "sweet potato".
 */
function getNewIdeas(ideas: FoodIdea[], knownFoods: string[]): FoodIdea[] {
  const knownWords = knownFoods.map((name) => new Set(getWords(name)));
  const newIdeas: FoodIdea[] = [];

  for (const idea of ideas) {
    const words = getWords(idea.name);
    const isKnown = knownWords.some((known) => words.every((word) => known.has(word)));
    if (words.length === 0 || isKnown) continue;

    newIdeas.push(idea);
    knownWords.push(new Set(words));
  }

  return newIdeas.slice(0, MAX_IDEAS_PER_TYPE);
}

/** Takes as many of the most recent foods as fit within both limits. */
function getFoodsForPrompt(knownFoods: string[]): string[] {
  let length = 0;
  return knownFoods.slice(0, MAX_KNOWN_FOODS_IN_PROMPT).filter((name) => {
    length += name.length;
    return length <= MAX_KNOWN_FOODS_LENGTH;
  });
}

export async function getFoodIdeas(
  account: Account,
  { avoid }: FoodIdeasRequest,
): Promise<FoodIdeas> {
  const knownFoods = await getKnownFoods(account.userId);

  await addCoachUse(account);
  const ideas = await askLlm(foodIdeasSchema, FOOD_IDEAS_PROMPT, {
    knownFoods: getFoodsForPrompt(knownFoods),
    avoid,
  });

  return {
    protein: getNewIdeas(ideas.protein, knownFoods),
    carbs: getNewIdeas(ideas.carbs, knownFoods),
  };
}
