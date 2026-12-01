import { syncDataSchema, type Account, type DownloadResult } from "@calorie-tracker/shared";
import { generateKeyPair, SignJWT } from "jose";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { createApp } from "../src/app";
import { createSupabaseVerifier } from "../src/auth";
import { createDemoData } from "../src/demoData";
import { DAILY_LIMITS } from "../src/limits";
import { createToken, ISSUER, verifyToken } from "./helpers/auth";
import { adminPool as pool, closePools } from "./helpers/db";

// These tests use the local database. They only delete the users they create.

const authUserIds: string[] = [];
let server: Server;
let baseUrl: string;

async function startApp(verify = verifyToken) {
  const started = createApp(verify).listen(0, "127.0.0.1");
  await once(started, "listening");
  const url = `http://127.0.0.1:${(started.address() as AddressInfo).port}`;
  return { started, url };
}

/** Lets the tests run many times a day. Only this file starts demos through the API. */
async function resetDemoCount() {
  await pool.query("DELETE FROM usage_counts WHERE name = 'demos'");
}

before(async () => {
  await resetDemoCount();
  ({ started: server, url: baseUrl } = await startApp());
});

after(async () => {
  server.closeAllConnections();
  server.close();

  for (const table of ["goals", "entries", "preset_foods", "categories"]) {
    await pool.query(
      `DELETE FROM ${table}
      WHERE user_id IN (SELECT id FROM users WHERE auth_user_id = ANY($1::uuid[]))`,
      [authUserIds],
    );
  }
  await pool.query("DELETE FROM users WHERE auth_user_id = ANY($1::uuid[])", [authUserIds]);
  await closePools();
});

function newAuthUser(): string {
  const id = randomUUID();
  authUserIds.push(id);
  return id;
}

async function addUser(authUserId: string, isDemo = false) {
  await pool.query("INSERT INTO users (auth_user_id, is_demo) VALUES ($1, $2)", [
    authUserId,
    isDemo,
  ]);
}

function get(path: string, token?: string, url = baseUrl): Promise<Response> {
  return fetch(`${url}${path}`, {
    headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
  });
}

function startDemo(token: string, body: unknown = { timezoneOffset: -660 }): Promise<Response> {
  return fetch(`${baseUrl}/account/demo`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

function anonymousToken(authUserId: string) {
  return createToken(authUserId, { claims: { is_anonymous: true } });
}

async function countUsers(authUserId: string): Promise<number> {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS count FROM users WHERE auth_user_id = $1",
    [authUserId],
  );
  return rows[0].count;
}

test("a linked account gets its own user, not its Supabase ID", async () => {
  const authUserId = newAuthUser();
  await addUser(authUserId);

  const response = await get("/account", await createToken(authUserId));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "no-store");

  const account = (await response.json()) as Account;
  assert.equal(account.isDemo, false);
  assert.notEqual(account.userId, authUserId);
});

test("rejects missing, fake, expired and incorrect tokens", async () => {
  const authUserId = newAuthUser();
  await addUser(authUserId);
  const otherKeys = await generateKeyPair("ES256");
  const now = Math.floor(Date.now() / 1000);

  const hs256Token = await new SignJWT({ role: "authenticated", is_anonymous: false })
    .setProtectedHeader({ alg: "HS256", kid: "test-key" })
    .setSubject(authUserId)
    .setIssuer(ISSUER)
    .setAudience("authenticated")
    .setExpirationTime("1m")
    .sign(new TextEncoder().encode("not-a-real-secret-used-only-in-this-test"));

  // A real token with its user changed after it was signed.
  const [header = "", payload = "", signature = ""] = (await createToken(randomUUID())).split(".");
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  const changedPayload = Buffer.from(JSON.stringify({ ...claims, sub: authUserId })).toString(
    "base64url",
  );

  const unsignedHeader = Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url");

  const tokens: Record<string, string | undefined> = {
    missing: undefined,
    "not a token": "abc",
    "signed with another key": await createToken(authUserId, { privateKey: otherKeys.privateKey }),
    "changed after signing": `${header}.${changedPayload}.${signature}`,
    unsigned: `${unsignedHeader}.${changedPayload}.`,
    "wrong algorithm": hs256Token,
    expired: await createToken(authUserId, { expiresAt: now - 60 }),
    "no expiry": await createToken(authUserId, { expiresAt: null }),
    "another project": await createToken(authUserId, {
      issuer: "https://other.supabase.co/auth/v1",
    }),
    "wrong audience": await createToken(authUserId, { audience: "other" }),
    "wrong role": await createToken(authUserId, { claims: { role: "service_role" } }),
    "missing anonymous claim": await createToken(authUserId, {
      claims: { is_anonymous: undefined },
    }),
    "invalid user ID": await createToken("not-a-uuid"),
  };

  for (const [name, token] of Object.entries(tokens)) {
    for (const path of ["/account", "/sync/changes?after=0"]) {
      assert.equal((await get(path, token)).status, 401, `${name}: ${path}`);
    }
  }
});

test("the old test user header no longer works", async () => {
  const authUserId = newAuthUser();
  await addUser(authUserId);
  const { rows } = await pool.query("SELECT id FROM users WHERE auth_user_id = $1", [authUserId]);

  const response = await fetch(`${baseUrl}/sync/changes?after=0`, {
    headers: { "X-Dev-User-Id": rows[0].id },
  });
  assert.equal(response.status, 401);
});

test("unlinked accounts can't use the app or start a demo", async () => {
  const authUserId = newAuthUser();
  const token = await createToken(authUserId);

  for (const path of ["/account", "/sync/changes?after=0"]) {
    assert.equal((await get(path, token)).status, 403);
  }
  assert.equal((await startDemo(token)).status, 403);
  assert.equal(await countUsers(authUserId), 0);
});

test("each demo has its own sample data", async () => {
  const accounts: Account[] = [];

  for (let i = 0; i < 2; i++) {
    const token = await anonymousToken(newAuthUser());
    // Signing in doesn't start a demo by itself.
    assert.equal((await get("/account", token)).status, 403);

    const response = await startDemo(token);
    assert.equal(response.status, 200);
    const account = (await response.json()) as Account;
    assert.equal(account.isDemo, true);
    accounts.push(account);

    const { changes } = (await (
      await get("/sync/changes?after=0", token)
    ).json()) as DownloadResult;
    const expected = createDemoData(new Date(), -660);
    assert.equal(changes.categories.length, expected.categories.length);
    assert.equal(changes.presetFoods.length, expected.presetFoods.length);
    assert.equal(changes.entries.length, expected.entries.length);
    assert.equal(changes.goals.length, expected.goals.length);
  }

  assert.notEqual(accounts[0]?.userId, accounts[1]?.userId);
});

test("starting a demo twice at the same time only creates one", async () => {
  const authUserId = newAuthUser();
  const token = await anonymousToken(authUserId);
  const responses = await Promise.all([startDemo(token), startDemo(token)]);
  const accounts = await Promise.all(responses.map((res) => res.json() as Promise<Account>));

  assert.deepEqual(responses.map((res) => res.status), [200, 200]);
  assert.deepEqual(accounts[0], accounts[1]);
  assert.equal(await countUsers(authUserId), 1);

  const { changes } = (await (await get("/sync/changes?after=0", token)).json()) as DownloadResult;
  assert.equal(changes.goals.length, createDemoData(new Date(), -660).goals.length);
});

test("too many demos can't be started in one day", async () => {
  const existingUser = newAuthUser();
  const existingToken = await anonymousToken(existingUser);
  assert.equal((await startDemo(existingToken)).status, 200);

  await pool.query(
    `UPDATE usage_counts SET count = $1
    WHERE name = 'demos' AND day = (now() AT TIME ZONE 'UTC')::date`,
    [DAILY_LIMITS.demosStarted],
  );

  const authUserId = newAuthUser();
  const response = await startDemo(await anonymousToken(authUserId));
  assert.equal(response.status, 429);
  assert.match(((await response.json()) as { error: string }).error, /Too many demos/);
  assert.equal(await countUsers(authUserId), 0);

  // Opening an existing demo again still works.
  assert.equal((await startDemo(existingToken)).status, 200);
  await resetDemoCount();
});

test("rejects an invalid demo request without creating a user", async () => {
  const authUserId = newAuthUser();
  const token = await anonymousToken(authUserId);

  for (const body of [{}, { timezoneOffset: 5000 }, { timezoneOffset: "60" }]) {
    assert.equal((await startDemo(token, body)).status, 400);
  }
  assert.equal(await countUsers(authUserId), 0);
});

test("demo accounts must stay anonymous, and real accounts can't be anonymous", async () => {
  const demoUser = newAuthUser();
  await addUser(demoUser, true);
  assert.equal((await get("/account", await createToken(demoUser))).status, 403);

  const realUser = newAuthUser();
  await addUser(realUser);
  assert.equal((await get("/account", await anonymousToken(realUser))).status, 403);
});

test("a problem getting the keys doesn't sign users out", async (t) => {
  t.mock.method(console, "error", () => {});
  const { started, url } = await startApp(async () => {
    throw new TypeError("fetch failed");
  });

  try {
    assert.equal((await get("/account", "any-token", url)).status, 503);
  } finally {
    started.closeAllConnections();
    started.close();
  }
});

test("needs a secure Supabase address", () => {
  for (const url of [undefined, "", "not a url", "http://test.supabase.co"]) {
    assert.throws(() => createSupabaseVerifier(url), /SUPABASE_URL/);
  }
  assert.doesNotThrow(() => createSupabaseVerifier("https://test.supabase.co/"));
});

test("sample data is valid and uses the visitor's local days", () => {
  // It's 1:30am on 1 December in Melbourne, but still 30 November in UTC.
  const now = new Date("2026-11-30T14:30:00.000Z");
  const data = createDemoData(now, -660);
  const dates = [...new Set(data.entries.map((entry) => entry.date))];

  syncDataSchema.parse(data);
  assert.equal(dates.length, 21);
  assert.equal(dates[0], "2026-11-11");
  assert.equal(dates.at(-1), "2026-12-01");
  assert.deepEqual(
    data.goals.map((goal) => goal.effectiveFrom),
    ["2026-11-11", "2026-11-18"],
  );
  // 9am in Melbourne.
  assert.equal(data.entries[0]?.loggedAt, "2026-11-10T22:00:00.000Z");
  assert.ok(data.entries.every((entry) => entry.loggedAt <= now.toISOString()));
  assert.deepEqual(
    data.presetFoods.filter((food) => food.categoryId === null).map((food) => food.name),
    ["medium egg"],
  );
});
