import { build } from "esbuild";
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Puts the web app and API in the folder Vercel deploys. Build the web app first.
// https://vercel.com/docs/build-output-api
const root = fileURLToPath(new URL("../../..", import.meta.url));
const output = join(root, ".vercel/output");
const apiFunction = join(output, "functions/api.func");

// The same region as the database.
const REGION = "syd1";
/** The coach waits up to 60 seconds for the LLM, and the API needs a little longer. */
const MAX_DURATION_SECONDS = 75;

// Without these, the app would be deployed with no sign-in, or demos that can't start.
if (process.env.VERCEL_ENV !== undefined) {
  for (const name of [
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "VITE_HCAPTCHA_SITE_KEY",
  ]) {
    if (!process.env[name]) throw new Error(`Add ${name} to this Vercel environment`);
  }
}

const { VITE_SUPABASE_URL } = process.env;
const supabase = VITE_SUPABASE_URL ? ` ${new URL(VITE_SUPABASE_URL).origin}` : "";
const hCaptcha = "https://hcaptcha.com https://*.hcaptcha.com";

// Only lets the page run our code and hCaptcha, and connect to our API, Supabase and hCaptcha.
// Sign-in tokens are kept in the browser, so this makes them harder for injected code to steal.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' ${hCaptcha}`,
  `style-src 'self' ${hCaptcha}`,
  `connect-src 'self'${supabase} ${hCaptcha}`,
  `frame-src ${hCaptcha}`,
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config = {
  version: 3,
  routes: [
    {
      src: "/.*",
      headers: {
        "Content-Security-Policy": contentSecurityPolicy,
        "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
      },
      continue: true,
    },
    {
      // These filenames change whenever their contents do.
      src: "/assets/.*",
      headers: { "Cache-Control": "public, max-age=31536000, immutable" },
      continue: true,
    },
    { src: "/(account|sync|coach)(/.*)?", dest: "/api" },
    { handle: "filesystem" },
  ],
};

const functionConfig = {
  runtime: "nodejs22.x",
  handler: "index.mjs",
  launcherType: "Nodejs",
  regions: [REGION],
  maxDuration: MAX_DURATION_SECONDS,
};

await rm(output, { recursive: true, force: true });
await mkdir(apiFunction, { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: ["apps/api/src/vercel.ts"],
  outfile: join(apiFunction, "index.mjs"),
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  // This is optional for pg, and we don't use it.
  external: ["pg-native"],
  // Some packages use require(), which ES modules don't have by default.
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});

await Promise.all([
  cp(join(root, "apps/web/dist"), join(output, "static"), { recursive: true }),
  // DATABASE_URL uses this certificate, and Vercel runs the API from this folder.
  cp(join(root, "apps/api/certs"), join(apiFunction, "certs"), { recursive: true }),
  writeFile(join(apiFunction, ".vc-config.json"), JSON.stringify(functionConfig, null, 2)),
  writeFile(join(output, "config.json"), JSON.stringify(config, null, 2)),
]);

console.log("The Vercel build is ready in .vercel/output");
