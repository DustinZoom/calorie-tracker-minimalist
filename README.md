# Minimalist Calorie Tracker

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

Requires Node 22+ and pnpm.

```
pnpm install
pnpm dev
```

Then open http://localhost:5173. v2 can log food, save foods as presets, show target vs actual calories for past days, and import or export backups, including backups from v1. Data is saved in the browser, but the page itself can't open offline yet. Sync and the AI coach work in local development, but can't be used online until sign-in is built. To use v1, open the `index.html` in the repo root in a browser.

### Sync

The web app works without this setup, but won't sync. Sync needs the API and Postgres. Postgres runs in Docker, so start Docker first.

Copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env`, then run:

```
pnpm db:up
pnpm db:migrate
pnpm db:seed
```

`db:up` starts Postgres, `db:migrate` runs any new SQL files in `apps/api/migrations`, and `db:seed` adds a local test user. To stop Postgres without deleting its data, run `pnpm db:down`. The login in `compose.yaml` and `.env.example` is only for local development.

Run the API and web app in separate terminals:

```
pnpm dev:api
pnpm dev
```

To try syncing two devices, open http://localhost:5173 and http://laptop.localhost:5173. The browser keeps a separate database for each address.

The API and web app only accept connections from your computer, because sign-in isn't built yet.

The API tests always use the local database in `apps/api/.env.test`, even if `.env` uses an online one. Start it with `pnpm db:up`, update it with `pnpm db:migrate:test`, then run `pnpm test`.

### Using Supabase (optional)

The API can use a Supabase database instead of the local one. Supabase only hosts Postgres, so all requests still go through the API.

1. Turn off the Data API in Supabase, and turn on SSL enforcement if it's available.
2. Before creating any tables, run this in Supabase's SQL editor. It stops Supabase's API roles from automatically getting access to new tables and sequences:

   ```sql
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
   ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
     REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
   ```

3. Set `DATABASE_URL` in `apps/api/.env` to the session pooler address (port 5432), and add this to the end:

   ```
   ?sslmode=verify-full&sslrootcert=certs/supabase-ca.crt
   ```

4. For a new database, run `pnpm db:migrate`. A test user isn't added automatically, because `pnpm db:seed` only works with a local database.

The API won't start with an online database unless the address turns on encryption and the certificate check.

If you've already used sync, don't switch to an empty database. Move the data and version numbers together, because each browser's cursor depends on them.

### AI coach

The coach can rate your macros, rate your diet quality and suggest new foods. SQL and code calculate the numbers, and an LLM writes the feedback and suggests foods. Code then removes suggestions that match foods you already have. It doesn't use RAG yet.

Set up sync first. Then create a Groq API key, add it to `LLM_API_KEY` in `apps/api/.env` and restart the API. If your `.env` doesn't have the `LLM_` settings, copy them from `.env.example`. Never commit the key or put it in the web app.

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
