const LOCAL_HOSTS = ["127.0.0.1", "localhost"];

/**
 * Checks the database address before it's used. Online databases must use encryption and
 * check the server's certificate, because pg doesn't do either by default.
 */
export function checkDatabaseUrl(value: string | undefined): string {
  if (!value) throw new Error("DATABASE_URL is not set");

  // Check this first, because the error from new URL() includes the address and its password.
  if (!URL.canParse(value)) throw new Error("DATABASE_URL isn't a valid address");

  const url = new URL(value);
  const isSecure =
    url.searchParams.get("sslmode") === "verify-full" && url.searchParams.has("sslrootcert");

  if (!LOCAL_HOSTS.includes(url.hostname) && !isSecure) {
    throw new Error("An online DATABASE_URL needs sslmode=verify-full and sslrootcert");
  }

  return value;
}
