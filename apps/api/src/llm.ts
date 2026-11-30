import { z } from "zod";

const REQUEST_TIMEOUT_MS = 60_000;

/** Leaves room for the model's thinking, in case it counts towards the limit. */
const MAX_OUTPUT_TOKENS = 3000;

/** An error with a message that's safe to show the user. */
export class CoachError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string(),
        message: z.object({ content: z.string().nullable() }),
      }),
    )
    .min(1),
});

function getSettings() {
  const { LLM_BASE_URL, LLM_MODEL, LLM_API_KEY } = process.env;
  if (!LLM_BASE_URL || !LLM_MODEL || !LLM_API_KEY) {
    throw new CoachError(503, "The coach isn't set up yet.");
  }
  return { baseUrl: LLM_BASE_URL, model: LLM_MODEL, apiKey: LLM_API_KEY };
}

function getResponseError(status: number): CoachError {
  if (status === 429) {
    return new CoachError(429, "The coach has reached its usage limit. Please try again later.");
  }
  if (status === 401 || status === 403) {
    return new CoachError(503, "The coach isn't set up correctly.");
  }
  return new CoachError(502, "The coach isn't working right now. Please try again.");
}

/**
 * Asks the LLM a question and checks that its reply matches the schema.
 * This works with OpenAI-style APIs that support JSON schemas, such as Groq.
 */
export async function askLlm<T>(
  schema: z.ZodType<T>,
  instructions: string,
  data: unknown,
): Promise<T> {
  const { baseUrl, model, apiKey } = getSettings();

  // Leave out $schema, because it isn't part of the reply format.
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema);

  let response: Response;
  let body: unknown;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: instructions },
          { role: "user", content: JSON.stringify(data) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "coach_reply", strict: true, schema: jsonSchema },
        },
        reasoning_effort: "medium",
        max_completion_tokens: MAX_OUTPUT_TOKENS,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    body = response.ok ? await response.json() : undefined;
  } catch {
    throw new CoachError(502, "Couldn't get a reply from the coach. Please try again.");
  }

  if (!response.ok) {
    // Only log the status, because the reply could include personal data.
    console.error(`LLM request failed with status ${response.status}`);
    throw getResponseError(response.status);
  }

  const choice = completionSchema.safeParse(body).data?.choices[0];

  // "stop" means the reply is complete. For example, "length" means it was cut off.
  if (choice?.finish_reason !== "stop" || !choice.message.content) {
    console.error(`LLM reply wasn't complete: ${choice?.finish_reason ?? "unknown format"}`);
    throw new CoachError(502, "The coach's answer wasn't complete. Please try again.");
  }

  try {
    return schema.parse(JSON.parse(choice.message.content));
  } catch {
    console.error("LLM reply didn't match the format");
    throw new CoachError(502, "The coach's answer couldn't be read. Please try again.");
  }
}
