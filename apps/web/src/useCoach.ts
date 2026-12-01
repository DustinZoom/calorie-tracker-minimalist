import { useState } from "react";
import { z } from "zod";
import { fetchAsAccount, SignInError } from "./auth";
import { sync } from "./sync";

/** A little longer than the API waits for the LLM, so the API can send its own error first. */
const REQUEST_TIMEOUT_MS = 70_000;

const errorSchema = z.object({ error: z.string() });

/** An error with a message that's safe to show the user. */
class CoachRequestError extends Error {}

async function askCoach<T>(
  path: string,
  userId: string,
  body: unknown,
  schema: z.ZodType<T>,
): Promise<T> {
  // The coach reads from the server, so upload the latest changes first.
  try {
    await sync(userId);
  } catch (error) {
    if (error instanceof SignInError) throw error;
    throw new CoachRequestError("Couldn't sync your latest data. Check your connection and try again.");
  }

  const response = await fetchAsAccount(path, body, REQUEST_TIMEOUT_MS);
  const json: unknown = await response.json();

  if (!response.ok) throw new CoachRequestError(errorSchema.parse(json).error);
  return schema.parse(json);
}

/** Handles the loading, result and error for one coach feature. */
export function useCoach<T>(path: string, userId: string, schema: z.ZodType<T>) {
  const [result, setResult] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function ask(body: unknown) {
    setLoading(true);
    // Clear the old result, so it doesn't look like it's for the new request.
    setResult(null);
    setError("");

    try {
      setResult(await askCoach(path, userId, body, schema));
    } catch (error) {
      if (error instanceof CoachRequestError) setError(error.message);
      else if (error instanceof SignInError) setError("Your sign-in or demo has ended, so you can't use the coach.");
      else setError("Couldn't get an answer. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return { result, error, loading, ask };
}
