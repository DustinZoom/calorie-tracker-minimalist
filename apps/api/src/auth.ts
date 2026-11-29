import type { RequestHandler } from "express";
import { z } from "zod";
import { pool } from "./db";

/**
 * Only for local development, until sign-in is built. It trusts the user ID in the request,
 * so anyone who can reach the API could choose which user to be.
 * createApp and server.ts stop this from being used online by mistake.
 */
export const requireDevUser: RequestHandler = async (req, res, next) => {
  const userId = z.uuid().safeParse(req.get("X-Dev-User-Id"));

  if (userId.success) {
    const { rowCount } = await pool.query("SELECT 1 FROM users WHERE id = $1", [userId.data]);

    if (rowCount === 1) {
      res.locals.userId = userId.data;
      next();
      return;
    }
  }

  res.status(401).json({ error: "Not signed in" });
};
