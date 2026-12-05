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
- [ ] **Finish the demo.** Starting one works with Supabase. It now saves 241 items, which took 4.3 seconds from my PC. It felt fairly quick on Vercel, but I haven't timed it. Only save items in groups if demos start slowly. Replace the made-up days once I have a few weeks of real food history in v2. hCaptcha works on the preview: a new demo starts after completing it, and Supabase rejects requests that skip it. Before going live, add the site key to production and test it at the final address.
- [x] **Schedule demo cleanup on Supabase.** Run migration 0004, test `delete_old_demos()`, then schedule it to run every hour.
- [ ] **Check demo cleanup.** The first scheduled run worked. Make sure the first old demos are deleted after a day.
- [x] **Build usage limits.** Limit coach use, new demos, the size of each demo and requests from each account. Tell people what data is sent to the LLM (decision 015).
- [x] **Limit requests by IP address.** Vercel allows 100 API requests a minute from each IP address, then returns a 429. This works on the preview.
- [x] **Build the limited database login.** Give the API only the access it needs, and test the app with it. Migration 0005 has run on Supabase (decision 016).
- [x] **Switch to the limited login.** Set its password, update `.env`, and test it on Supabase. The admin login is now only in `.env.migrate`.
- [x] **Check the limited login in the app.** Sync, the coach and a new demo all work on the preview.
- [x] **Row-level security.** Make Postgres check which user's data each query can access, as well as our SQL. It's on in Supabase (decision 017).
- [x] **Turn on SSL enforcement.** Supabase rejects unencrypted connections, and the API still works.
- [ ] **Network restrictions.** Check whether Supabase's network restrictions would work with Vercel, because its addresses may change.
- [x] **Test restoring a backup.** Two Supabase backups restored into an empty database. All 13 checks matched each time, covering the rows, structure, functions and RLS.
- [ ] **Regular backups.** Make backups easy to repeat, or run them automatically, and store a copy somewhere else. After migration 0006, the `calorie_tracker_api` role must be created before restoring. Current backups don't include the API's permissions, sign-in accounts or the cleanup schedule, so write down how to set them up again and test the whole recovery with the API.

Then:

- [x] **Choose a host and make the Vercel build.** Use Vercel's Sydney region and Supabase's transaction pooler (decision 018). The build works on my PC.
- [x] **Deploy a private preview.** The preview and production addresses are private. Sign-in, sync and the coach work on the preview, and its data reaches Supabase.
- [x] **Check the preview.** Sign-in, sync, the coach and the demo worked. After launch, the security headers were working, and the API was running in Sydney. The time it takes to start after a long break hasn't been checked.
- [x] **Allow the API and sign-in to work in production.** Keep using calorie-tracker-minimalist.vercel.app.
- [x] **Go live.** v2 is live at https://calorie-tracker-minimalist.vercel.app. Previews are still private. Sign-in, sync, the coach and a demo worked before launch. After launch, the IP limit worked, and Supabase still rejected requests that skipped the CAPTCHA.
- [ ] **Plan for Supabase pausing.** Free projects can pause after a week without activity, which would stop the demo. Check the app before sharing its link.
- [ ] **Monitoring.** Track errors, slow requests and LLM usage, without logging personal data.
- [ ] **Final checks.** Test a demo and sync on my phone using mobile data, then check the live app on campus and after a long break.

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

- [x] Add progress bars that show how much is left for calories and each macro, like v1.
- [x] Add recent foods, so foods I eat often can be added again with one tap.
- [ ] Add the v1 features I still need, such as quantity buttons.
- [ ] Make the app open offline (PWA), then test offline use on my phone and laptop.
- [ ] Use v1 and v2 side by side for a while, then switch to v2 and keep a final v1 backup.

## Later

- [ ] **CI/CD.** Use GitHub Actions to run the tests, typecheck and build, and only update production if they pass. Until then, run them myself and check the preview before merging into `main`, because Vercel deploys `main` without running the tests.
- [ ] **Meal plan agent.** Suggest a few plans for today from my saved foods that fit my calorie and macro targets, within about 50 calories. A search algorithm finds the plans, and an AI agent can use it as a tool.
- [ ] **Computer vision food logging.** Take a photo of a meal and get suggested foods and macros to confirm.
- [ ] **Body proportions for lifting.** Use front and side photos to estimate my torso, thigh, shin and arm proportions, then explain how they could affect my deadlift. Try pose estimation first, on the device so the photos don't need to be uploaded. Compare the results with tape measurements and an LLM that can read images. Amazon's BodyM dataset has front and side outlines with body measurements, but it's for non-commercial use. Check its licence, and whether its measurements include torso and leg length. In one study of 47 people new to deadlifting, people with longer torsos for their height lifted more with sumo than conventional. Thigh length didn't predict which style they did better with. Give suggestions to try, not a definite answer.
- [ ] **One-rep max calculator.** Estimate my max from a set of several reps. Use standard formulas, not AI. Show a range, and say that estimates are less accurate for sets with lots of reps.
- [ ] **Training programs.** Replace my powerlifting spreadsheets. Plan exercises, weights, reps and dates, log what I did, and adjust later sessions if I miss reps. Use clear rules that can be tested. This could use the one-rep max calculator.
