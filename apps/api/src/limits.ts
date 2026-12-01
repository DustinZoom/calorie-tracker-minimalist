import type { Account } from "@calorie-tracker/shared";
import type { RequestHandler } from "express";
import type { PoolClient } from "pg";
import { withTransaction } from "./db";

/**
 * Groq's free plan allows 200,000 tokens a day for this model. The coach can be used up to 60
 * times a day in total, which leaves about 3,300 tokens for each use. Long requests can use
 * more, so Groq's own limit can still be reached first.
 */
export const DAILY_LIMITS = {
  ownerCoach: 20,
  /** For each demo. */
  demoCoach: 6,
  /** For all demos together, because one person can start several. */
  allDemosCoach: 40,
  demosStarted: 50,
};

/** Includes the sample data, later edits and deletes. It stops a demo from growing too large. */
export const MAX_DEMO_CHANGES = 1000;

const MAX_REQUESTS_PER_MINUTE = 120;
const MINUTE_MS = 60_000;

/** An error with a message that's safe to show the user. */
export class LimitError extends Error {}

/**
 * Adds one use, or returns false if the limit has been reached. It's one statement, so
 * requests that arrive together can't go over the limit.
 */
export async function addUse(client: PoolClient, name: string, limit: number): Promise<boolean> {
  const { rowCount } = await client.query(
    `INSERT INTO usage_counts (name, day, count)
    VALUES ($1, (now() AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT (name, day) DO UPDATE SET count = usage_counts.count + 1
    WHERE usage_counts.count < $2`,
    [name, limit],
  );
  return rowCount === 1;
}

/**
 * Call this right before the LLM, so requests with missing data don't count.
 * Failed LLM requests do count, because they can still use tokens.
 */
export async function addCoachUse({ userId, isDemo }: Account): Promise<void> {
  // If either limit has been reached, neither use is saved.
  await withTransaction("READ COMMITTED", async (client) => {
    const limit = isDemo ? DAILY_LIMITS.demoCoach : DAILY_LIMITS.ownerCoach;
    if (!(await addUse(client, `coach:${userId}`, limit))) {
      throw new LimitError(
        isDemo
          ? `This demo has used all ${limit} of its coach requests for today.`
          : "You've reached today's coach limit. Please try again tomorrow.",
      );
    }

    if (isDemo && !(await addUse(client, "coach:demos", DAILY_LIMITS.allDemosCoach))) {
      throw new LimitError(
        "The demo coach has reached its limit for today. Please try again tomorrow.",
      );
    }
  });
}

/** Must run in the same transaction that creates the demo. */
export async function addDemoStart(client: PoolClient): Promise<void> {
  if (!(await addUse(client, "demos", DAILY_LIMITS.demosStarted))) {
    throw new LimitError("Too many demos have been started today. Please try again tomorrow.");
  }
}

/**
 * Limits how many requests each account can make a minute. Must run after requireToken.
 * Counts are kept in memory, so they reset when the API restarts and aren't shared if the
 * API runs on more than one server.
 */
export function limitRequests(): RequestHandler {
  let startedAt = 0;
  const counts = new Map<string, number>();

  return (_req, res, next) => {
    const now = Date.now();
    if (now - startedAt >= MINUTE_MS) {
      startedAt = now;
      counts.clear();
    }

    const { authUserId } = res.locals.tokenUser;
    const count = (counts.get(authUserId) ?? 0) + 1;
    counts.set(authUserId, count);

    if (count > MAX_REQUESTS_PER_MINUTE) {
      res.set("Retry-After", String(Math.ceil((startedAt + MINUTE_MS - now) / 1000)));
      res.status(429).json({ error: "Too many requests. Please wait a minute and try again." });
      return;
    }
    next();
  };
}
