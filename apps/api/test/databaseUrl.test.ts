import assert from "node:assert/strict";
import { test } from "node:test";
import { checkDatabaseUrl } from "../src/databaseUrl";

const online = "postgresql://user:private-password@db.example.com:5432/postgres";
const secure = "sslmode=verify-full&sslrootcert=certs/ca.crt";

test("accepts local databases and secure online databases", () => {
  for (const url of [
    "postgres://user:password@127.0.0.1:5432/app",
    "postgres://user:password@localhost:5432/app",
    `${online}?${secure}`,
  ]) {
    assert.equal(checkDatabaseUrl(url), url);
  }
});

test("rejects online databases without encryption and a certificate check", () => {
  for (const url of [
    online,
    `${online}?sslmode=disable`,
    `${online}?sslmode=require&sslrootcert=certs/ca.crt`,
    `${online}?sslmode=verify-full`,
    // This only looks like a local address.
    "postgres://user:password@localhost.example.com:5432/app",
  ]) {
    assert.throws(() => checkDatabaseUrl(url), /needs sslmode=verify-full/);
  }
});

test("doesn't show the password if the address is missing or invalid", () => {
  assert.throws(() => checkDatabaseUrl(undefined), /not set/);
  assert.throws(
    () => checkDatabaseUrl("postgres://user:private-password@host:not-a-port/app"),
    (error: Error) =>
      error.message === "DATABASE_URL isn't a valid address" &&
      !JSON.stringify(error, Object.getOwnPropertyNames(error)).includes("private-password"),
  );
});
