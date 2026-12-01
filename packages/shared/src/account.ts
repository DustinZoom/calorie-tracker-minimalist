import { z } from "zod";

/** The app's user for the signed-in account. Its ID is different from the Supabase Auth ID. */
export const accountSchema = z.object({
  userId: z.uuid(),
  isDemo: z.boolean(),
});

export type Account = z.infer<typeof accountSchema>;

export const demoRequestSchema = z.object({
  /** From Date.getTimezoneOffset(), so the sample food uses the visitor's local days and times. */
  timezoneOffset: z.int().min(-840).max(720),
});
