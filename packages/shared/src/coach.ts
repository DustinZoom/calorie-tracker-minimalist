import { z } from "zod";
import { macrosSchema } from "./schemas";

/** The user's local day. The server may be in another time zone, so the app sends it. */
const today = z.iso.date();

export const macrosRequestSchema = z.object({
  today,
  /** Only used for calculations. It isn't saved or sent to the LLM. */
  weightKg: z.number().min(30).max(300),
  phase: z.enum(["cutting", "maintaining", "bulking"]),
  strengthTraining: z.boolean(),
});

export type MacrosRequest = z.infer<typeof macrosRequestSchema>;

export const dietRequestSchema = z.object({ today });

export type DietRequest = z.infer<typeof dietRequestSchema>;

export const foodIdeasRequestSchema = z.object({
  /** Allergies or foods to leave out. It's sent to the LLM but isn't saved. */
  avoid: z.string().trim().max(200),
});

export type FoodIdeasRequest = z.infer<typeof foodIdeasRequestSchema>;

// The LLM has to reply in these formats. They don't limit lengths, because Groq's docs
// don't say whether its strict mode supports that.

export const feedbackSchema = z.object({
  rating: z.enum(["good", "okay", "needs_work"]),
  summary: z.string(),
  points: z.array(
    z.object({
      title: z.string(),
      detail: z.string(),
      /** Empty if nothing needs to change. */
      suggestion: z.string(),
    }),
  ),
});

export type Feedback = z.infer<typeof feedbackSchema>;

const foodIdeaSchema = z.object({ name: z.string(), reason: z.string() });

export type FoodIdea = z.infer<typeof foodIdeaSchema>;

export const foodIdeasSchema = z.object({
  protein: z.array(foodIdeaSchema),
  carbs: z.array(foodIdeaSchema),
});

export type FoodIdeas = z.infer<typeof foodIdeasSchema>;

// Code calculates the numbers in these results. The LLM only writes the feedback.

const dailyMacrosSchema = macrosSchema.extend({
  gramsPerKg: macrosSchema.omit({ calories: true }),
});

export type DailyMacros = z.infer<typeof dailyMacrosSchema>;

export const macrosResultSchema = z.object({
  goal: dailyMacrosSchema.nullable(),
  /** null if there aren't enough days with food logged. */
  average: dailyMacrosSchema.nullable(),
  daysLogged: z.number().int(),
  feedback: feedbackSchema,
});

export type MacrosResult = z.infer<typeof macrosResultSchema>;

const foodShareSchema = z.object({
  name: z.string(),
  servings: z.number(),
  /** Percentages of everything logged in this period. */
  caloriePercent: z.number(),
  proteinPercent: z.number(),
  carbPercent: z.number(),
  fatPercent: z.number(),
});

export type FoodShare = z.infer<typeof foodShareSchema>;

export const dietResultSchema = z.object({
  daysLogged: z.number().int(),
  /** The foods with the most calories. */
  foods: z.array(foodShareSchema),
  feedback: feedbackSchema,
});

export type DietResult = z.infer<typeof dietResultSchema>;
