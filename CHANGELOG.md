# Changelog

All notable changes to this project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased] - v2 rebuild

### Added
- pnpm monorepo workspace with `apps/web`, `apps/api` and `packages/shared`
- Decisions log in `docs/decisions.md` (architecture, language, repo layout, package manager)
- TODO list for planned features
- v2 scope in `docs/scope.md`
- Shared strict TypeScript config in `tsconfig.base.json`
- Shared data types in `packages/shared` (category, preset food, entry, goal)
- `goalForDate` finds the goal that applied on a given day
- Web app (React, Vite and Tailwind) using the shared code
- Local database using Dexie
- Today screen to set a daily goal, log and delete food, and see totals against the goal
- Saved foods with search and categories
- History of past days with target vs actual calories
- Backup export, and import for v1 and v2 backups. Files are checked with Zod, and importing the same file again doesn't create duplicates
- Local Postgres database using Docker Compose. The API tests always use it
- First SQL migration, which creates the tables for users and synced data
- Each edit or delete now gets a later `updatedAt` than the version it changes, ready for sync
- Local outbox that keeps track of changes to upload, ready for sync
- SQL migration that adds a version counter for each user and version numbers to synced items, so devices can find new changes
- API routes to upload and download synced data, with tests
- Automatic sync in the web app, with a sync status and a button to sync now
- AI coach that can rate macros, rate diet quality and suggest new foods. SQL and code calculate the numbers, and each LLM reply is checked before it's shown. It doesn't use RAG
- Separate database settings for the API tests, so they always use a local database
- Support for hosting Postgres on Supabase. The API only connects to an online database if the address turns on encryption and the certificate check
- Supabase sign-in with GitHub for the owner. The API checks access tokens and only allows accounts linked to a user in the app. It replaces the local test user
- Demos that don't need a sign-up. Each visitor gets a separate browser database with a copy of my 88 saved foods and my goals. The 21 days of history use those foods, but most of the days are made up. hCaptcha support helps stop spam
- Sync and coach requests check that the page is using the signed-in account, so changing accounts in another tab can't send data to the wrong one
- Daily limits for the coach and starting new demos. The coach has a limit for each account and one for all demos together, and deleting a demo doesn't reset any limits
- Limits on the size of each demo, the length of food names and how many requests each account can make a minute
- A database function that deletes demos, their data and their sign-in accounts after about a day. On Supabase, it's scheduled to run every hour
- A limited database login for the API. It can only use the tables and columns it needs, and can't delete data. Migrations use a separate admin login, and the tests run the API with its limited login
- Row-level security, so Postgres only lets the API use the current user's data, even if a query forgets its user filter. The API can only add demo users
- A Vercel build for the web app and API, set to use Vercel's Sydney region
- CAPTCHA for new demos, and a limit on API requests from each IP address
- Progress bars on Today that show how much is left for calories and each macro, or how much over the goal it is
- Recent foods on Today, with one tap to add a serving again or a button to change the amount first. They start hidden to save space, and Show is remembered
- Today is split into bordered sections, and recent foods come before the form
- Security headers, including a Content Security Policy that limits which scripts can run and which sites the app can connect to
- Sync, sign-in, demos and the coach can run in production. The Vercel build stops if the settings for sign-in or CAPTCHA are missing, and the API won't run online if its database login has too much access

### Changed
- Logging the same food twice adds two entries instead of increasing the quantity

### Fixed
- Deleting a food or changing its category after searching or filtering could change the wrong food in v1

## [1.0.0] - 2025-12-20

The original single-file version, tagged `v1-single-file`.

### Added
- Calorie and macro tracking with daily goals
- Saved food presets with search and categories
- JSON export and import for backups
- Runs from one HTML file, React and Tailwind via CDN, data in localStorage, works offline
