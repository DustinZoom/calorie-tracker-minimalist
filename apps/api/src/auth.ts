import type { RequestHandler } from "express";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { findAccount } from "./accounts";

/** Who a valid access token belongs to. They might not have a user in this app. */
export interface TokenUser {
  authUserId: string;
  isAnonymous: boolean;
}

/** Returns null if the token isn't valid. Throws an error if it couldn't be checked. */
export type VerifyToken = (token: string) => Promise<TokenUser | null>;

const claimsSchema = z.object({
  sub: z.uuid(),
  role: z.literal("authenticated"),
  is_anonymous: z.boolean(),
});

// These mean there's a problem with the token. Other errors, such as not being able to
// download the keys, don't mean the token is invalid.
const invalidTokenErrors = [
  errors.JWTExpired,
  errors.JWTClaimValidationFailed,
  errors.JWTInvalid,
  errors.JWSInvalid,
  errors.JWSSignatureVerificationFailed,
  errors.JOSEAlgNotAllowed,
  errors.JOSENotSupported,
  errors.JWKSNoMatchingKey,
];

/** Checks who signed the token, who it's for and whether it has expired. */
export function createTokenVerifier(issuer: string, getKey: JWTVerifyGetKey): VerifyToken {
  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, getKey, {
        issuer,
        audience: "authenticated",
        // Only allow the algorithm Supabase uses, not whichever one the token asks for.
        algorithms: ["ES256"],
        requiredClaims: ["exp"],
      });
      const claims = claimsSchema.safeParse(payload);
      if (!claims.success) return null;
      return { authUserId: claims.data.sub, isAnonymous: claims.data.is_anonymous };
    } catch (error) {
      if (invalidTokenErrors.some((type) => error instanceof type)) return null;
      throw error;
    }
  };
}

/** Uses Supabase's public keys, so the API doesn't need a secret key. */
export function createSupabaseVerifier(supabaseUrl: string | undefined): VerifyToken {
  const url = z.url({ protocol: /^https$/ }).safeParse(supabaseUrl);
  if (!url.success) throw new Error("SUPABASE_URL must be an https address");

  const issuer = new URL("/auth/v1", url.data).href;
  return createTokenVerifier(
    issuer,
    createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`)),
  );
}

/** Only allows requests with a valid access token. */
export function requireToken(verifyToken: VerifyToken): RequestHandler {
  return async (req, res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.get("Authorization") ?? "")?.[1];
    let tokenUser: TokenUser | null;

    try {
      tokenUser = token === undefined ? null : await verifyToken(token);
    } catch (error) {
      // Don't send a 401, because the user might still be signed in.
      console.error("Couldn't check an access token:", error);
      res.status(503).json({ error: "Couldn't check your sign-in. Please try again." });
      return;
    }

    if (!tokenUser) {
      res.status(401).json({ error: "Not signed in" });
      return;
    }

    res.locals.tokenUser = tokenUser;
    next();
  };
}

/** Only allows accounts linked to a user in this app. Must run after requireToken. */
export const requireAccount: RequestHandler = async (_req, res, next) => {
  const account = await findAccount(res.locals.tokenUser);

  if (!account) {
    res.status(403).json({ error: "This account can't use the app" });
    return;
  }

  res.locals.account = account;
  res.locals.userId = account.userId;
  next();
};
