# TODO

I still use v1 every day. The goal is to gradually replace it with v2.

## 1. Host Postgres online

So I don't need Docker running just to use v2. The API stays on my computer until sign-in is built.

- [x] Choose a host and region: Supabase in Sydney.
- [x] Create the Supabase project. Turn off its Data API before moving any data, and use the session pooler.
- [x] Stop the API, make a new backup of the local database, then move its data, version numbers and migration history. Starting with an empty database would break sync, because each browser's cursor uses the current version numbers.
- [x] Use an encrypted connection that checks Supabase's certificate, and keep the database address and password in `apps/api/.env`.
- [x] Keep a local database for the API tests. They don't run on an online database.
- [x] Change `DATABASE_URL` to Supabase.
- [x] Check that sync and the coach work with the local database turned off.
- [ ] If large syncs are slow, save items in groups. In one test, saving 100 items to Supabase took 1.7 seconds, because each one needs its own query.

## 2. Evals, guardrails and RAG

Work on these together, so the evals show what to improve and whether it helped.

- [ ] **Macro ratings.** Let code choose the rating and the LLM explain it. In a small test, the LLM gave the expected rating in 12 of 14 runs, even with fixed ranges.
- [ ] **Evals.** Save 20 to 30 examples across the three coach features and keep some aside for the final test. Record the results before adding RAG.
- [ ] **Guardrails.** Use the evals to choose what to add, such as a check for made-up numbers. Also check whether they block good answers.
- [ ] **RAG.** Add trusted nutrition sources or a nutrition database where the evals show it could help. Compare the results with and without RAG. Check the macro guide ranges too.

The first version of the coach is built, without RAG:

- [x] **Macro check.** Uses my weight, goals and recent food. My weight isn't saved.
- [x] **Diet quality.** Looks at which foods my calories and macros come from.
- [x] **New food ideas.** Suggests protein and carb sources that aren't in my history or saved foods.

## 3. Replace v1

- [ ] Add the v1 features I still need, such as quantity buttons and progress bars.
- [ ] Add sign-in to replace the local test user, then move my data to my account. This must be done before the API goes online.
- [ ] Limit how often each user can use the coach before it goes online.
- [ ] Put the API and web app online with HTTPS.
- [ ] Make the app open offline (PWA).
- [ ] Test sync and offline use on my phone and laptop.
- [ ] Give the API its own database login with limited access. The current one can bypass row-level security.
- [ ] Set up and test database backups.
- [ ] Use v1 and v2 side by side for a while, then switch to v2 and keep a final v1 backup.

## Later

- [ ] **Meal plan agent.** Suggest a few plans for today from my saved foods that fit my calorie and macro targets, within about 50 calories. A search algorithm finds the plans, and an AI agent can use it as a tool.
- [ ] **Row-level security.** Make Postgres check who can access each row, as a backup to the API's checks.
- [ ] **Computer vision food logging.** Take a photo of a meal and get suggested foods and macros to confirm.
