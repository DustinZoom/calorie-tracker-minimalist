# Decisions

A log of the main choices behind the v2 rebuild. Each entry covers the problem, the options considered, what was picked and why.

---

## 001. Architecture: offline-first with a sync backend

**Date:** 2026-11-23

**Context**

v1 is a single HTML file that stores everything in the browser's localStorage. I have used it daily for a year and it works because it is fast, simple and needs no internet. But it has two real limits:

- My data is stuck in one browser. I could not use it on my phone, which was annoying.
- There is no history across days.

**Options**

- **A. Stay frontend-only.** Keep data in the browser and just improve the app. Simple, but it does not fix the phone problem.
- **B. Classic full-stack.** Every action goes to a server and the database is the source of truth. Easy to reason about, but it needs a connection and loses the speed of v1.
- **C. Offline-first with sync.** Save to a local database on the device first, then sync with a backend when online.

**Decision**

C. Offline-first with a sync backend.

**Why**

It lets the app work offline, with the ability to sync online when needed.

- Working offline keeps the original flavour of v1. Logging food is instant and does not need a connection.
- Syncing when needed means I can use it on my phone and laptop with the same data.

**Trade-offs accepted**

- More complexity. Two devices can edit the same day while offline, so the sync needs a rule for resolving conflicts. That gets its own decision later.
- Accounts are now needed so the server knows whose data is whose.

---

## 002. Language: TypeScript everywhere

**Date:** 2026-11-23

**Context**

With sync, the frontend and backend constantly pass the same data back and forth (food entries, days, sync batches). Both sides need to agree on what that data looks like.

**Options**

- **A. TypeScript on both frontend (React) and backend (Node).**
- **B. TypeScript frontend with a Python (FastAPI) backend.**
- **C. Plain JavaScript, like v1.**

**Decision**

A. TypeScript everywhere.

**Why**

- It is the industry standard for frontend work and widely used for Node backends.
- Consistency. One language across the whole project, and the frontend and backend can share the same type definitions, so a change to the data shape on one side shows up as an error on the other.

**Trade-offs accepted**

- Less language variety than a Python backend would give.

---

## 003. Repo layout: monorepo

**Date:** 2026-11-23

**Context**

The frontend and backend share type definitions (see 002), so the shared code needs a home both sides can use.

**Options**

- **A. Monorepo.** One repo with `apps/web`, `apps/api` and `packages/shared`.
- **B. Two repos.** Separate frontend and backend repos, with the shared types published as a package or copied across.

**Decision**

A. Monorepo, in this same repo, so the v1 history and the `v1-single-file` tag stay.

**Why**

Two repos add unnecessary complexity. The frontend and backend ship together and share types, so splitting them means publishing or copying those types and keeping two repos in step for every change.

**Trade-offs accepted**

- A little more setup up front, since the repo needs a workspace tool to link the packages.

---

## 004. Package manager: pnpm

**Date:** 2026-11-23

**Context**

The monorepo (see 003) needs a tool to install dependencies and link `apps/web`, `apps/api` and `packages/shared` together.

**Options**

- **A. pnpm.**
- **B. npm workspaces.** Comes with Node.
- **C. Yarn.**

**Decision**

A. pnpm.

**Why**

It avoids hidden dependency issues. With npm, a package can quietly use a dependency that only another package installed, so it works on my machine and then breaks in CI or deployment. pnpm is strict, so each package can only use what it declares, and that kind of problem shows up straight away.

**Trade-offs accepted**

- One extra tool to install, since pnpm does not ship with Node.

---

## 005. Data model: IDs, days, goals and deletes

**Date:** 2026-11-29

**Context**

The v1 data cannot support history or sync:

- Entries have no day. They are one list that gets wiped with a Reset button.
- There is one goal object, so changing it loses the old target.
- Presets have no ID and are matched by name or list position.
- Entry IDs come from `Date.now()`, which can clash across devices.

**Decision**

1. **IDs** are UUIDs made on the device.
2. **Days:** each entry stores its local calendar date, like `2026-11-29`.
3. **Goals** have an `effectiveFrom` date. A day uses the latest goal set on or before it.
4. **Deletes** set `deletedAt` instead of removing the item. Every item also has `updatedAt`.

Kept from v1: entries copy their macros when logged, so editing a preset never changes past days.

The types are in `packages/shared/src/types.ts`.

**Why**

- **Deletes:** if an item is just erased, my other devices do not know it was deleted. That is a sync problem.
- **Goals:** with `effectiveFrom`, the target for any past day can be derived. If I change my goal from 1800 to 1646 today, last Monday still shows 1800.
- **IDs:** the app works offline, so an item needs an identifier before the server sees it.

---

## 006. Browser database: Dexie

**Date:** 2026-11-29

**Context**

v2 saves to the device first (see 001). v1 used localStorage, which only stores text, usually has a limit of about 5 MB and rewrites the whole entries list whenever one changes. IndexedDB is the browser's built-in database, but its API is awkward to use directly.

**Options**

- **A. Dexie.** A library for IndexedDB with simple queries, TypeScript support and a React hook that updates the screen when data changes.
- **B. idb.** A small library that stays close to the built-in API.
- **C. A ready-made sync tool,** such as PowerSync.

**Decision**

A. Dexie. The sync is still built in this project.

**Why**

Offline mode is a main component of this project.

**Trade-offs accepted**

- A bigger library than idb, with its own way of writing queries.

---

## 007. Database access: plain SQL

**Date:** 2026-11-29

**Context**

The API needs to read and write synced data in Postgres. There are only a few tables and queries.

**Options**

- **A. Plain SQL** with the `pg` library.
- **B. Drizzle.** Its queries look similar to SQL, and it adds TypeScript types.
- **C. Prisma.** Simple for everyday queries, but it hides more of the SQL.

**Decision**

A. Plain SQL, using parameterised queries and SQL migration files.

**Why**

I want to build my SQL skills.

**Trade-offs accepted**

- TypeScript cannot check the SQL or know what a query returns, so result types need to be written by hand and queries need to be tested.
- Migrations need a separate tool.

---

## 008. Separating users' data: `user_id` and composite keys

**Date:** 2026-11-29

**Context**

Users must only be able to read and change their own data. v1 imports create IDs from the v1 data, so two users can have items with the same ID.

**Options**

- **A. Add `user_id` to each synced table,** with `(user_id, id)` as the primary key.
- **B. Option A plus row-level security (RLS),** so Postgres also checks who can access each row.
- **C. A separate database for each user.**

**Decision**

A. `user_id` and composite keys. RLS can be added later.

**Why**

I want to move quickly, so I am skipping RLS for now.

**Trade-offs accepted**

- Every query must filter by the signed-in user. Without RLS, a query that misses this filter could expose or change another user's data, so this needs to be tested.

---

## 009. Sync conflicts: last write wins

**Date:** 2026-11-29

**Context**

Two devices can change the same item while offline, so sync needs to decide which change to keep. Times are saved in UTC, so time zones are not a problem, but a device's clock can still be wrong. If one device's clock is fast, a later edit from another device could be lost.

**Options**

- **A. Use device times as they are.** The latest `updatedAt` wins.
- **B. Use the time changes reach the server.** The last change to sync wins.
- **C. Use device times, but always move forward.** Each edit gets a later `updatedAt` than the version it is changing.
- **D. Ask the user** which version to keep.

**Decision**

C. Last write wins for each item. Each edit's `updatedAt` is the later of the device's current time and the item's current `updatedAt` plus 1 millisecond. Deletes follow the same rule. If the times are the same, the server keeps its version.

**Why**

Keeping the most recent change is the logical choice. C is mostly accurate without adding much complexity. The other options are not reasonable for this app.

**Trade-offs accepted**

- If neither device has seen the other's edit, a wrong clock can still make the wrong one win.
- The whole item is kept or replaced, so if two devices change different fields, only one change is kept.

---

## 010. Tracking changes: outbox and version numbers

**Date:** 2026-11-29

**Context**

Each device needs to know what to upload and what to download. `updatedAt` cannot be used for this, because clocks can be wrong, imports can have old times and offline edits can reach the server late.

**Options for uploads**

- **A. Send everything each time.**
- **B. Send items changed since the last sync,** based on `updatedAt`.
- **C. Keep an outbox,** which is a list of changes that have not been sent.

**Options for downloads**

- **A. Ask for items changed since the last sync,** based on `updatedAt`.
- **B. Use version numbers.** The server numbers each change it saves. Each device remembers the last number it downloaded, called its cursor, and asks for anything after it.

**Decision**

C for uploads and B for downloads. Each change and its outbox record are saved in one transaction. Version numbers are separate for each user, and the server handles one upload at a time for each user so changes are not missed. Each download reads all the tables from one snapshot for the same reason. If the server keeps a newer version of an uploaded item, it sends that version back.

**Why**

The outbox works like Git commits that have not been pushed. Changes are saved on the device, but still need to be sent to the server.

**Trade-offs accepted**

- Each device needs to store an outbox and a cursor.
- Two uploads from the same user cannot be saved at the same time.

---

## 011. RAG models: local embeddings and a hosted LLM

**Date:** 2026-11-29

**Context**

RAG needs an embedding model for search and an LLM to write answers. My PC has 16 GB of RAM and no separate graphics card, so it can run a small embedding model, but a local LLM would probably be slow.

**Options**

- **A. Run both locally.**
- **B. Local embeddings and a hosted LLM.**
- **C. Use hosted models for both.**

**Decision**

B. Start with the Groq free plan for development. The LLM address, model and key will be settings on the server. The free limits and training policy need to be checked before using it.

**Why**

The Groq free plan seems good for now, and we can still change it later.

**Trade-offs accepted**

- It needs internet, and free limits can change.
- Some data is sent to another company. I am happy to use my own food data for development, but other users need to know what is sent.
- Changing the embedding model means creating new embeddings for all the documents.

---

## 012. Online database: Supabase

**Date:** 2026-11-30

**Context**

Postgres runs in Docker on my laptop, so Docker has to be running whenever I use sync or the coach. The API stays on my laptop until sign-in is built, so it needs to reach an online database from different networks. The database is small (about 9 MB), and I want to keep using plain SQL.

I checked the options from campus. The network blocks Neon's website and does not have IPv6. It allowed connections to Supabase's Sydney database service over IPv4.

**Options**

- **A. Supabase.** Has Sydney servers and a free IPv4 connection through its session pooler.
- **B. Neon.** Has Sydney servers, but its website is blocked on campus.
- **C. Aiven.** Has a free plan, but does not let me choose the region.
- **D. Azure.** Its network rules would be harder to manage while my laptop moves between networks. The free offer lasts 12 months and may not include my student account.

**Decision**

A. Supabase, used only to host Postgres. All requests will go through my API, and Supabase's Data API will be turned off. This does not decide where the API will be hosted.

**Why**

I will mostly use the app on campus, so the database needs to work there.

**Trade-offs accepted**

- A free project can pause if it is not used enough.
- The database can be reached over the internet, so it needs an encrypted connection and a strong password.
- The app uses standard Postgres features, which should make it easier to change hosts. Moving would still need care, because the data and version numbers must stay together.

**When to review it**

When the API goes online, check that Supabase still meets the app's needs for cost, speed and security.

---

## 013. RAG: paused

**Date:** 2026-11-30

**Context**

I considered adding a feature that answers nutrition questions using six sports nutrition papers. Before building it, I wanted to know if RAG would improve the answers.

The LLM answered five development questions twice each, without RAG. The papers covered three of them. Two were answered correctly both times, and one was correct only once. The other two questions weren't scored. This was a small, informal check, and I didn't run the final test questions or compare the results with RAG.

**Options**

- **A. Build RAG with the papers.** It could cite sources and use newer research, but the LLM already answered most of the questions we scored.
- **B. Use RAG to search a food database.** This could help find foods, but I usually get nutrition information from food labels.
- **C. Pause RAG.** Wait until there is a clear need for it.

**Decision**

C. Pause RAG. I haven't decided which AI feature to build next. The papers and test questions aren't in the repo.

**Why**

LLMs can already answer many of these questions. I think RAG is more useful when an LLM needs information it doesn't have.

**Trade-offs accepted**

- The app won't have RAG for now.
- The test was too small to show that RAG wouldn't help. It might still be useful for citing sources or using newer research.

**When to review it**

When a feature needs information the LLM doesn't have and the app would need to search for it.

---

## 014. Sign-in: Supabase Auth, with a separate demo

**Date:** 2026-12-01

**Context**

The API currently trusts the user ID in each request, so it can't go online safely. People should be able to try v2 without creating an account. I also need to use my own account on my phone and laptop.

Supabase Auth responds with the Data API turned off, and the project already signs access tokens with ES256. I checked this before choosing it, but haven't tested signing in yet.

**Options**

- **A. Supabase Auth.** Supports GitHub and anonymous sign-in. The app already uses Supabase for Postgres.
- **B. Better Auth.** Works with Express and Postgres, but the API would have to handle sign-in, so there would be more to set up and maintain.
- **C. Build sign-in myself.** Passwords, resets and sessions are easy to get wrong.

**Decision**

A. "Try demo" will use anonymous sign-in and give each visitor their own account with sample data. The real sign-in will use GitHub and only be for me.

The API will check each access token and find the matching user in its own `users` table. It will reject GitHub accounts that aren't linked to a user there. My account will be linked to my existing user, so my data keeps the same user ID.

This changes decision 012, because Supabase will now handle sign-in as well as Postgres. Food data will still go through my API, and the Data API will stay off.

**Why**

I want people to try the demo using a sample account, without signing up. The real sign-in is for me.

**Trade-offs accepted**

- The app relies more on Supabase. If the free project pauses, people can't sign in, start a demo, sync or use the coach.
- Other people can't create permanent accounts yet.
- The API checks a token's signature and expiry without asking Supabase each time, so a token may still work until it expires, even after sign-out. Supabase recommends the default expiry time of one hour.
- Old demo accounts aren't deleted automatically, so the app needs to delete those accounts and their data. Demo sign-ups also need limits and a CAPTCHA before the demo goes online.

**When to review it**

If other people need permanent accounts, or Supabase no longer meets the app's needs.

---

## 015. Usage limits and deleting old demos

**Date:** 2026-12-01

**Context**

Anyone can start a demo without signing up. Without limits, one person could start several demos, use up Groq's free limit or fill the database. Groq's free plan allows 200,000 tokens a day for this model. Demos also need to be deleted, because Supabase doesn't delete old anonymous accounts automatically.

**Options**

- **A. Keep all the limits in memory.** This is simple, but they would reset when the API restarts. They also wouldn't work properly if the API ran on more than one server.
- **B. Keep daily limits in Postgres.** They stay the same after a restart and work across servers, but each use needs a database query.
- **C. Use another service, such as Redis.** It's often used for this, but it would be another service to run.

Old demos could be deleted by the API or by a scheduled job in the database.

**Decision**

B. Keep daily limits in Postgres. Each use is added and checked in one SQL statement, so requests that arrive together can't go over the limit. The counts aren't linked to users, so deleting a demo doesn't reset them.

The daily limits are 20 coach requests for me, 6 for each demo and 40 for all demos together. Up to 50 demos can be started each day. The limit of 120 requests a minute for each account is kept in memory. Each demo can have up to 1,000 saved changes, including its sample data.

A scheduled database job will delete demos that are more than a day old, so it doesn't need the API to be running. The API also won't need access to Supabase's sign-in tables, so it can have a more limited login later.

**Why**

There should be usage limits and a way to delete old demos. Deleting each demo after a day is fine.

**Trade-offs accepted**

- Daily limits reset at midnight UTC, not midnight in Melbourne.
- Failed LLM requests count towards the daily limits, because they can still use tokens.
- The request limit resets when the API restarts, and only works properly with one server. Limits by IP address still need to be added with hosting.
- Someone could use up the shared demo limits and stop other people from using the demo or its coach for the rest of the day. A CAPTCHA makes this harder, but can't completely prevent it.
- The coach limits should usually fit Groq's free plan, but long requests could still reach Groq's limit first.
- Demos are checked every hour, and any being used are skipped until the next check. They might last a little longer than a day.

**When to review it**

After checking how many demos and tokens are used online, or if the API runs on more than one server.

---

## 016. Limited database login for the API

**Date:** 2026-12-01

**Context**

The API used Supabase's `postgres` login. It can delete any of the app's tables, change sign-in accounts and scheduled jobs, and bypass row-level security. If someone took over the API or found its database password, they would have all of that access. The API doesn't need it.

**Options**

- **A. Keep using the admin login.** This is simple, but a problem in the API could affect the whole database.
- **B. Use a limited login for the API and a separate admin login for migrations.** The API only gets the access it needs, but new tables and columns also need permissions.

**Decision**

B. The API will use `calorie_tracker_api`. It can read, add and update the app's data, but can't delete rows. It can only update certain columns, so it can't link an account to an existing user, change whether a user is a demo, or move an item to another user.

Migrations use a separate admin login that the API never loads. The tests run the API with its limited login, so they fail if it's missing access that they use. The API warns if its login has too much access, and won't start with it in production.

A script sets the API's password. It turns the password into the value Postgres saves, so the actual password isn't sent to the database or saved in its logs.

**Why**

I need to make sure the database is secure.

**Trade-offs accepted**

- Each new table needs permissions. A new column needs them too if the API updates it, or if it's in `users`.
- There are two database logins to look after, and the admin login must never be used by the API.
- The limited login can still read every user's data, and change or mark it as deleted. It can also add users. Our SQL keeps each user's data separate, and row-level security would add another check.

**When to review it**

When adding row-level security, or if the API needs more access.

---

## 017. Row-level security

**Date:** 2026-12-01

**Context**

The limited login can still use every user's data. Our SQL keeps each user's data separate, but if one query forgot its user filter, someone could see another person's data. I skipped row-level security (RLS) earlier to finish v2 faster. The API's login can't bypass RLS now, so RLS can protect against that mistake.

**Options**

- **A. Only use filters in our SQL.** This is simple, but one mistake could show someone another person's data.
- **B. Use our SQL filters and RLS.** Postgres checks each row too, but the API has to tell it who the current user is.
- **C. Use a separate database login for each user.** This keeps users separate, but adds a lot more logins and connections to manage.

**Decision**

B. The API sets the current user at the start of each transaction. RLS only lets it use that user's rows, and the setting is cleared when the transaction ends, so it can't affect the next request. If no user is set, the API can't see any user data.

Finding the user for a sign-in account uses a separate setting, which only gives access to that account's row in `users`. The API can only add demo users. Some usage counts are shared by all demos, so the API can use all of them.

The admin login and scheduled cleanup bypass RLS. The API warns if a table it can use doesn't have RLS on, and won't start in production.

**Why**

I need to make sure the database is secure.

**Trade-offs accepted**

- Each user transaction needs an extra query. Finding an account now needs its own transaction, so each API request has a few more database round trips.
- If the API needs to use a new table, it needs RLS and policies. If a setting is missing, data is hidden instead of causing a clear error.
- RLS protects against mistakes in our queries. It can't fully protect the data if someone takes over the API or can run any SQL with its login, because they could choose another user.

**When to review it**

When adding tables or letting users share data, or if the extra queries make the API slow.

---

## 018. Hosting: Vercel

**Date:** 2026-12-01

**Context**

The web app and API need HTTPS and their own address. The database is in Sydney, so the API should be close to it. The coach can take up to a minute, and the demo should open quickly. It also needs to be cheap.

**Options**

- **A. Vercel.** The Hobby plan is free. It has a Sydney region, supports Express, allows requests of up to 300 seconds, and includes one IP limit rule. Each API copy can handle several requests, but it may be paused, and more than one copy may run.
- **B. Fly.io.** Has a Sydney region and can keep the API running, so it needs fewer code changes. Its smallest always-on options cost about US$2.19 to $3.69 a month, plus data.
- **C. Render or Railway.** Neither has a Sydney region. Render's free plan can take about a minute to wake up.
- **D. Google Cloud Run or Azure Container Apps.** Cloud Run has a Sydney region, and Azure lists Australia East. They need more setup, and I couldn't check Cloud Run's prices.

**Decision**

A. Use Vercel for now. One project will host the web app and API at the same address, and the API will run in Sydney. The first version will be a private preview, and the API won't run in production until it's ready.

The API will use Supabase's transaction pooler. The row-level security settings end with each transaction, so they won't carry over to other requests that use the same connection. All 10 security checks passed through this pooler, and 40 mixed requests kept users' data separate.

**Why**

I have used Vercel before, and I wanted a host that suits this project.

**Trade-offs accepted**

- The API may take longer to start if it hasn't been used recently. This still needs to be tested.
- The limit for requests from each account is kept in memory, so it isn't shared between API copies. The daily limits are in Postgres, so they are. Vercel's IP limit will help too, but people on the same network may share an IP address.
- Hobby has usage limits. I still need to check its terms, and that it lets me choose Sydney.
- Vercel needs its own build files. The app still uses Express, so it can move to another host.

**When to review it**

After testing the preview, or if the API is too slow or Hobby's limits don't suit the app.
