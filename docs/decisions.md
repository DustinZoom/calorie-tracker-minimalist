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
