# v2 scope

What the first v2 release does, and what it does not do yet.

## Who it is for

Me first, like v1. Someone who tracks calories daily to stay lean and wants a tracker without the bloat.

## Keep from v1

- Fast food logging that works offline
- Saved food presets with search and categories
- Daily calorie and macro goals
- JSON export and import

## New in v2

1. **Sync across devices.** The same data on my phone and laptop. The natural step up from v1, where data was stuck in one browser.
2. **History of past days.** For each day, show the target calories next to the actual calories, so I can see whether I was really in a deficit or not.

The backend stores synced data in PostgreSQL.

## Not in this release

These stay in [TODO.md](../TODO.md) until the core above works:

- RAG (paused, see decision 013)
- Meal plan suggestions
- Computer vision food logging
