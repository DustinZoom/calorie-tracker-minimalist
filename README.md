# Minimalist Calorie Tracker

**[Try the live demo](https://calorie-tracker-minimalist.vercel.app)**, no sign-up needed. Demos are deleted after about a day.

Track what you eat. See your macros. That's it.

v1 is a single HTML file I've used every day for over a year. v2 is a rebuild in progress: still fast and offline, but with sync so the same data works on my phone and laptop.

> **Status:** v2 is being built step by step. The original v1 is kept at the [`v1-single-file`](../../tree/v1-single-file) tag and still works as before.

## Why I built this

I was overweight and had trouble losing weight consistently at 90+kg.

The calorie trackers I tried were bloated with features I never used. I just wanted to track my food and see my numbers.

So I made this. One file. No server. No account.

It worked well enough that I've used it every day for over a year and lost significant weight with it. (90+kg with no abs, then 75kg with some shape, 70kg with abs when flexed, 68kg with abs when not flexed at 14% body fat, and I now maintain 14% easily.)

(In general, if someone only aims to be at a healthy weight without a fitness goal, I don't think tracking calories is needed. But if you want to stay at a relatively low body fat for a long time, naturally and without too much struggle, a tracker is a huge help.)

## v2 goals

- **Offline-first with sync.** Logging stays instant and works with no signal. Data syncs to a backend when online, so it works across devices.
- **History of past days**, showing target vs actual calories so I can see if I was really in a deficit.

The full scope is in [docs/scope.md](docs/scope.md). The reasoning behind each technical choice is in [docs/decisions.md](docs/decisions.md). Planned features are in [TODO.md](TODO.md).

## Project structure

```
apps/
  web/        React frontend (TypeScript)
  api/        Node backend for sync and the AI coach (TypeScript)
packages/
  shared/     Types and logic shared by web and api
docs/
  decisions.md
compose.yaml  Local Postgres database
index.html    v1, the original single-file app
```

## Running locally

Requires Node 22 and pnpm.

```
pnpm install
pnpm dev
```

Then open http://localhost:5173. v2 can log food, save foods as presets, show target vs actual calories for past days, and import or export backups, including backups from v1. Data is saved in the browser, but the page itself can't open offline yet. Sync, demos and the AI coach need the sign-in setup below. To use v1, open the `index.html` in the repo root in a browser.

### Sync

The web app works without this setup, but won't sync. Sync needs the API, Postgres and the sign-in setup below. Postgres runs in Docker, so start Docker first.

Copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env`, then run:

```
pnpm db:up
pnpm db:migrate:local
```

`db:up` starts Postgres. `db:migrate:local` runs any new SQL files in `apps/api/migrations` on the local database, and sets up the API's limited login. If your `.env` still uses the old local login, copy the new `DATABASE_URL` from `.env.example`. To stop Postgres without deleting its data, run `pnpm db:down`. The logins in `compose.yaml`, `.env.example` and `.env.test` are only for local development.

Run the API and web app in separate terminals:

```
pnpm dev:api
pnpm dev
```

The development servers only accept connections from your computer.

The API tests always use the local database in `apps/api/.env.test`, even if `.env` uses an online one. Start it with `pnpm db:up`, update it with `pnpm db:migrate:local`, then run `pnpm test`. The tests run the API with its limited login, so they fail if it's missing any access.

### Sign-in

Supabase Auth handles sign-in, even if you use the local database. The API checks each access token using Supabase's public keys, so it doesn't need a secret key. There are two ways to sign in:

- **Try demo** uses anonymous sign-in. Each visitor gets their own account with sample data.
- **GitHub** is only for accounts linked to a user in the `users` table. The API rejects all others.

To set it up in Supabase:

1. Make sure the JWT signing key uses ES256.
2. Turn on anonymous sign-ins, and keep manual linking off.
3. In URL Configuration, set the Site URL to `http://localhost:5173` and add `http://localhost:5173/**` to the redirect URLs.
4. Create a GitHub OAuth app using the callback URL from Supabase's GitHub provider page. Add its client ID and secret to Supabase.
5. If you turn on hCaptcha, add its secret key to Supabase and its public site key to `VITE_HCAPTCHA_SITE_KEY` in `apps/web/.env`.

Then add your project URL to `SUPABASE_URL` in `apps/api/.env`. Add your project URL and publishable key to `apps/web/.env`. Never add the GitHub secret, the hCaptcha secret key or a Supabase secret key to either file.

GitHub accounts aren't linked automatically. After signing in for the first time, find the account's ID in Supabase's list of users, and make sure it belongs to the right person. Then set it as the `auth_user_id` of a user in the app's `users` table.

### Using a Supabase database (optional)

The API can use a Supabase database instead of the local one. All food data still goes through the API.

1. Turn off the Data API in Supabase, and turn on SSL enforcement if it's available.
2. Before creating any tables, run this in Supabase's SQL editor. It stops Supabase's API roles from automatically getting access to new tables and sequences:

   ```sql
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
   ```

3. Copy `apps/api/.env.migrate.example` to `apps/api/.env.migrate`. Set `ADMIN_DATABASE_URL` to the session pooler address (port 5432), and add this to the end:

   ```
   ?sslmode=verify-full&sslrootcert=certs/supabase-ca.crt
   ```

4. Run `pnpm db:migrate` for a new database, or when new migrations are added. If the API needs to use a new table, add its permissions, turn on row-level security and add policies.
5. Copy the same address, including the ending, to `DATABASE_URL` in `apps/api/.env`. Change the username from `postgres.<project-ref>` to `calorie_tracker_api.<project-ref>`. Replace the password with a new random one that's at least 32 characters long and only uses letters, numbers, `_` and `-`.
6. Run `pnpm db:login` to set that password on Supabase, then restart the API. To change the password later, update it in `.env` and do this step again.

Only the API's limited login should be in `.env` and on the API's host. Keep the admin login in `.env.migrate` on your computer. The API gives a warning if its login has too much access, and won't start with it in production.

The API won't start with an online database unless the address turns on encryption and the certificate check.

If you've already used sync, don't switch to an empty database. Move the data and version numbers together, because each browser's cursor depends on them.

### Vercel

`pnpm build:vercel` puts the web app and API in `.vercel/output`, which is the folder Vercel deploys. `vercel.json` tells Vercel to run it. The build stops if a Vercel environment is missing the public settings for Supabase or hCaptcha.

1. Push `vercel.json` before adding the project to Vercel. Otherwise, Vercel could publish the files in the repo root.
2. Import the repo with the root directory left as the repo root. The first deployment of `main` is a production one. It won't finish until you add the production variables. Turn on Vercel Authentication for **All Deployments**, so only you can open them until you're ready to make the app public.
3. Make sure access to system environment variables is turned on. The build uses `VERCEL_ENV` to check its settings.
4. Add these variables for **Preview**. Add them for **Production** too before deploying `main`:
   - **Secret:** `DATABASE_URL` and `LLM_API_KEY`
   - **Config:** `SUPABASE_URL`, `LLM_BASE_URL`, `LLM_MODEL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_HCAPTCHA_SITE_KEY`

   For `DATABASE_URL`, use the limited login, but change the port from 5432 to **6543** for the transaction pooler. Keep the rest of the address the same. Never add `ADMIN_DATABASE_URL`.
5. Push to a branch other than `main` to make a preview. Add its branch URL, ending with `/**`, to Supabase's redirect URLs so GitHub sign-in works. Before testing production, set Supabase's Site URL to the production address, and add that address and localhost to the redirect URLs, with `/**` at the end of each.

### Deleting old demos

Migration 0004 adds `delete_old_demos()`, which deletes demos that are more than a day old. On Supabase, turn on `pg_cron` and run this to schedule it every hour:

```sql
SELECT cron.schedule('delete-old-demos', '17 * * * *', 'SELECT public.delete_old_demos()');
```

It deletes each old demo's data and user, along with old anonymous accounts that don't have a demo. It doesn't delete GitHub accounts or their data.

### AI coach

The coach can rate your macros, rate your diet quality and suggest new foods. SQL and code calculate the numbers, and an LLM writes the feedback and suggests foods. Code then removes suggestions that match foods you already have. It doesn't use RAG yet.

Set up sync and sign-in first. Then create a Groq API key, add it to `LLM_API_KEY` in `apps/api/.env` and restart the API. If your `.env` doesn't have the `LLM_` settings, copy them from `.env.example`. Never commit the key or put it in the web app.

Each feature only sends the data it needs to the LLM. Your weight isn't saved or sent. The tests use a fake LLM, so they don't need a key.

## Using v1

1. Open `index.html` in your browser
2. Set your macro goals
3. Add what you eat

Save foods as presets so you don't have to enter them again. Export your data occasionally so you don't lose it, since v1 keeps everything in that one browser.

Built with React and Tailwind via CDN, with data in localStorage. No build process, no npm install.

## Docs

- [docs/scope.md](docs/scope.md): what v2 does and doesn't do yet
- [docs/decisions.md](docs/decisions.md): why each technical choice was made
- [CHANGELOG.md](CHANGELOG.md): what changed in each version
- [TODO.md](TODO.md): planned features

## License

MIT. Do whatever.
