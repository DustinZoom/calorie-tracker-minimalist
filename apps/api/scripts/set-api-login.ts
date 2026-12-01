import pg from "pg";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { checkDatabaseUrl } from "../src/databaseUrl";

// Lets the API's role log in, using the password in DATABASE_URL. Running it again after
// changing the password in DATABASE_URL updates the database too.
const API_ROLE = "calorie_tracker_api";
const MIN_ONLINE_PASSWORD_LENGTH = 32;
const SCRAM_ITERATIONS = 4096;

/**
 * Turns the password into the value Postgres saves, as described in RFC 5803. The password
 * isn't sent to the database, so it can't end up in its logs.
 */
function getScramValue(password: string): string {
  const salt = randomBytes(16);
  const saltedPassword = pbkdf2Sync(password, salt, SCRAM_ITERATIONS, 32, "sha256");
  const getKey = (name: string) => createHmac("sha256", saltedPassword).update(name).digest();
  const storedKey = createHash("sha256").update(getKey("Client Key")).digest("base64");
  const serverKey = getKey("Server Key").toString("base64");
  return `SCRAM-SHA-256$${SCRAM_ITERATIONS}:${salt.toString("base64")}$${storedKey}:${serverKey}`;
}

const adminUrl = new URL(checkDatabaseUrl(process.env.ADMIN_DATABASE_URL));
const apiUrl = new URL(checkDatabaseUrl(process.env.DATABASE_URL));

if (adminUrl.host !== apiUrl.host || adminUrl.pathname !== apiUrl.pathname) {
  throw new Error("ADMIN_DATABASE_URL and DATABASE_URL must use the same database");
}

// Usernames for Supabase's pooler end with the project ID, such as "postgres.<project-ref>".
const [role, projectId] = decodeURIComponent(apiUrl.username).split(".");
const [adminRole, adminProjectId] = decodeURIComponent(adminUrl.username).split(".");
if (role !== API_ROLE || adminRole === API_ROLE) {
  throw new Error(`Only DATABASE_URL should use the ${API_ROLE} login`);
}
if (projectId !== adminProjectId) {
  throw new Error("ADMIN_DATABASE_URL and DATABASE_URL must use the same Supabase project");
}

const password = decodeURIComponent(apiUrl.password);
const isLocal = ["127.0.0.1", "localhost"].includes(apiUrl.hostname);
// Other characters need an extra step before making the SCRAM value.
if (!/^[A-Za-z0-9_-]+$/.test(password)) {
  throw new Error("The password can only use letters, numbers, _ and -");
}
if (!isLocal && password.length < MIN_ONLINE_PASSWORD_LENGTH) {
  throw new Error(`The password needs at least ${MIN_ONLINE_PASSWORD_LENGTH} characters`);
}
if (!isLocal && password === decodeURIComponent(adminUrl.password)) {
  throw new Error("The API can't use the same password as the admin login");
}

const admin = new pg.Client({ connectionString: adminUrl.href });
await admin.connect();
try {
  // ALTER ROLE doesn't support query parameters, so the value is escaped instead.
  const value = admin.escapeLiteral(getScramValue(password));
  await admin.query(`ALTER ROLE ${API_ROLE} LOGIN PASSWORD ${value}`);
} finally {
  await admin.end();
}
console.log("The API's login is ready");
