import {
  demoRequestSchema,
  dietRequestSchema,
  foodIdeasRequestSchema,
  macrosRequestSchema,
  uploadSchema,
} from "@calorie-tracker/shared";
import express, { type ErrorRequestHandler } from "express";
import pg from "pg";
import { z } from "zod";
import { createDemo, findAccount } from "./accounts";
import { requireAccount, requireToken, type VerifyToken } from "./auth";
import { getFoodIdeas, rateDiet, rateMacros } from "./coach";
import { checkReadyToRun } from "./environment";
import { LimitError, limitRequests } from "./limits";
import { CoachError } from "./llm";
import { download, upload } from "./sync";

const MAX_POSTGRES_INTEGER = 2_147_483_647;

const downloadQuerySchema = z.object({
  after: z.coerce.number().int().min(0).max(MAX_POSTGRES_INTEGER),
});

/** Checks if Postgres rejected the data, rather than something going wrong in the API. */
function isInvalidDataError(error: unknown): boolean {
  if (!(error instanceof pg.DatabaseError) || error.code === undefined) return false;

  const foreignKeyError = "23503";
  const checkError = "23514";
  // Codes starting with 22 are for values Postgres can't store.
  return error.code.startsWith("22") || [foreignKeyError, checkError].includes(error.code);
}

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof CoachError) {
    res.status(error.status).json({ error: error.message });
    return;
  }

  if (error instanceof LimitError) {
    res.status(429).json({ error: error.message });
    return;
  }

  if (error instanceof z.ZodError || isInvalidDataError(error)) {
    res.status(400).json({ error: "Invalid data" });
    return;
  }

  // express.json() sets a 4xx status if it can't read the request, such as when it's too large.
  if (error.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: "Invalid request" });
    return;
  }

  // Keep the details in the server's logs, not in the response.
  console.error(error);
  res.status(500).json({ error: "Something went wrong" });
};

export function createApp(verifyToken: VerifyToken) {
  checkReadyToRun();

  const app = express();
  app.disable("x-powered-by");

  app.use((_req, res, next) => {
    // Stops browsers from saving a copy of personal data.
    res.set("Cache-Control", "no-store");
    next();
  });

  // Check the user before reading what they sent.
  app.use(["/account", "/sync", "/coach"], requireToken(verifyToken), limitRequests());
  app.use(["/sync", "/coach"], requireAccount, express.json({ limit: "1mb" }));

  app.get("/account", requireAccount, (_req, res) => {
    res.json(res.locals.account);
  });

  // Only anonymous accounts can start a demo. Other accounts must be linked by hand.
  app.post("/account/demo", express.json({ limit: "1kb" }), async (req, res) => {
    const { tokenUser } = res.locals;
    if (!tokenUser.isAnonymous) {
      res.status(403).json({ error: "This account can't start a demo" });
      return;
    }

    const { timezoneOffset } = demoRequestSchema.parse(req.body);
    await createDemo(tokenUser.authUserId, timezoneOffset);

    const account = await findAccount(tokenUser);
    if (!account) throw new Error("Demo account not found");
    res.json(account);
  });

  app.post("/sync/upload", async (req, res) => {
    res.json(await upload(res.locals.userId, uploadSchema.parse(req.body)));
  });

  app.get("/sync/changes", async (req, res) => {
    const { after } = downloadQuerySchema.parse(req.query);
    res.json(await download(res.locals.userId, after));
  });

  app.post("/coach/macros", async (req, res) => {
    res.json(await rateMacros(res.locals.account, macrosRequestSchema.parse(req.body)));
  });

  app.post("/coach/diet", async (req, res) => {
    res.json(await rateDiet(res.locals.account, dietRequestSchema.parse(req.body)));
  });

  app.post("/coach/food-ideas", async (req, res) => {
    res.json(await getFoodIdeas(res.locals.account, foodIdeasRequestSchema.parse(req.body)));
  });

  app.use(handleError);

  return app;
}
