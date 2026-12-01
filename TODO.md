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

## 2. Put v2 online

This comes first, so people can try v2 and I can use it on my phone. Keep v1 at its current GitHub Pages address, and give v2 its own address.

Before the API goes online:

- [x] **Choose how sign-in works.** Use Supabase Auth, with GitHub sign-in just for me and anonymous sign-in for the demo (decision 014).
- [x] **Build sign-in.** Replace the local test user. Keep data separate if someone changes accounts on the same browser, without losing changes that haven't synced.
- [x] **Run migration 0003 on Supabase.**
- [x] **Link my account.** Sign in with GitHub, check the account is mine, then link it to my existing data.
- [x] **Check my account.** Sign in, then check that food logged in my own browser reaches Supabase.
- [x] **Build the demo.** Let people try v2 with sample data without signing up. Keep each person's demo data separate, and support a CAPTCHA.
- [ ] **Finish the demo.** Starting one works with Supabase. It now saves 241 items, so check how long it takes. Replace the made-up days once I have a few weeks of real food history in v2. CAPTCHA is off for local testing, so turn hCaptcha back on, add its site key and test it before the demo goes online. Limit how many demos can be started, and delete old demo accounts and their data.
- [ ] **Limits.** Limit how often each user can use the coach, and set an overall limit, because one person can start several demos. Limit other requests too. Tell people what data is sent to the LLM.
- [ ] **Database login.** Give the API its own login with limited access. The current one can bypass row-level security.
- [ ] **Backups.** Set up and test database backups.

Then:

- [ ] **Hosting.** Choose where to host the API and web app, and use HTTPS. Check that they work on campus. Free Supabase projects pause after a week of inactivity, so plan for that too.
- [ ] **CI/CD.** Run the tests, typecheck and build before each deployment.
- [ ] **Monitoring.** Track errors, slow requests and LLM usage, without logging personal data.
- [ ] **Final checks.** Make sure users can't access each other's data, and test the demo and sync on my phone and laptop.

## 3. AI features

RAG is paused (decision 013), and the next AI feature hasn't been chosen. Before building one, check whether an LLM can already do it well on its own.

- [ ] **Choose the next AI feature.** Options include the meal plan agent (see Later) and reading food labels from photos. The label reader would mainly save time, because LLMs that support images can already read labels.

Improve the current coach:

- [ ] **Macro ratings.** Check the ranges against trusted sources first, especially protein while cutting. Some ranges use body weight and others use fat-free mass, so don't mix them up. Then let code choose the rating and the LLM explain it. In a small test, the LLM gave the expected rating in 12 of 14 runs, even with fixed ranges.
- [ ] **Food categories.** Send each food's category to the diet check. Without it, the coach thought samyang cheese noodles were snack cheese, and mini drumstick ice creams were chicken.
- [ ] **Coach evals.** Save 20 to 30 examples across the three coach features and keep some aside for the final test. Use the results to choose guardrails, such as a check for made-up numbers. One diet reply listed foods that weren't in the data, such as white bread, and made up the percentages for their carbs, so include cases like that.

The first version of the coach is built, without RAG:

- [x] **Macro check.** Uses my weight, goals and recent food. My weight isn't saved.
- [x] **Diet quality.** Looks at which foods my calories and macros come from.
- [x] **New food ideas.** Suggests protein and carb sources that aren't in my history or saved foods.

## 4. Replace v1

- [ ] Add the v1 features I still need, such as quantity buttons and progress bars.
- [ ] Make the app open offline (PWA), then test offline use on my phone and laptop.
- [ ] Use v1 and v2 side by side for a while, then switch to v2 and keep a final v1 backup.

## Later

- [ ] **Meal plan agent.** Suggest a few plans for today from my saved foods that fit my calorie and macro targets, within about 50 calories. A search algorithm finds the plans, and an AI agent can use it as a tool.
- [ ] **Row-level security.** Make Postgres check who can access each row, as a backup to the API's checks.
- [ ] **Computer vision food logging.** Take a photo of a meal and get suggested foods and macros to confirm.
