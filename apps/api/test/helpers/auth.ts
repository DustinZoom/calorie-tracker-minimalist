import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from "jose";
import { randomUUID } from "node:crypto";
import { createTokenVerifier } from "../../src/auth";
import { adminPool } from "./db";

// Signs tokens with a test key, so the tests run the real token checks without Supabase.
export const ISSUER = "https://test.supabase.co/auth/v1";
const KEY_ID = "test-key";

const keys = await generateKeyPair("ES256");
const publicKey = { ...(await exportJWK(keys.publicKey)), kid: KEY_ID, alg: "ES256" };

export const verifyToken = createTokenVerifier(ISSUER, createLocalJWKSet({ keys: [publicKey] }));

interface TokenOptions {
  privateKey?: CryptoKey;
  issuer?: string;
  audience?: string;
  /** In seconds, or null to leave it out. */
  expiresAt?: number | null;
  claims?: JWTPayload;
}

export function createToken(
  authUserId: string,
  {
    privateKey = keys.privateKey,
    issuer = ISSUER,
    audience = "authenticated",
    expiresAt = Math.floor(Date.now() / 1000) + 60,
    claims = {},
  }: TokenOptions = {},
): Promise<string> {
  const token = new SignJWT({ role: "authenticated", is_anonymous: false, ...claims })
    .setProtectedHeader({ alg: "ES256", kid: KEY_ID })
    .setSubject(authUserId)
    .setIssuer(issuer)
    .setAudience(audience);
  if (expiresAt !== null) token.setExpirationTime(expiresAt);
  return token.sign(privateKey);
}

const authUserIds = new Map<string, string>();

/** Adds a user with a different Supabase Auth ID, like a real linked account. */
export async function addLinkedUser(userId: string): Promise<void> {
  const authUserId = randomUUID();
  authUserIds.set(userId, authUserId);
  await adminPool.query("INSERT INTO users (id, auth_user_id) VALUES ($1, $2)", [userId, authUserId]);
}

export async function authHeader(userId: string | undefined): Promise<Record<string, string>> {
  const authUserId = userId === undefined ? undefined : authUserIds.get(userId);
  return authUserId === undefined
    ? {}
    : { Authorization: `Bearer ${await createToken(authUserId)}` };
}
