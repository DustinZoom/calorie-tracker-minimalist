-- Up Migration

-- Postgres only lets the API use rows for the current user, even if a query forgets its user
-- filter. The API's SQL still filters by user too.
--
-- The API sets these at the start of each transaction, and they're cleared when it ends:
--   app.user_id       the current user's ID in this app
--   app.auth_user_id  the signed-in Supabase account's ID, used to find or create its user
--
-- A setting is NULL if it's never been set, or empty if an earlier transaction used it.
-- NULLIF turns both into NULL, which doesn't match any rows.
--
-- RLS doesn't apply to the admin login or the scheduled cleanup.

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE preset_foods ENABLE ROW LEVEL SECURITY;
ALTER TABLE entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_counts ENABLE ROW LEVEL SECURITY;

CREATE POLICY api_select ON users FOR SELECT TO calorie_tracker_api
USING (
  id = NULLIF(current_setting('app.user_id', true), '')::uuid
  OR auth_user_id = NULLIF(current_setting('app.auth_user_id', true), '')::uuid
);

-- The API can only add demos. Other users have to be added with the admin login.
CREATE POLICY api_insert ON users FOR INSERT TO calorie_tracker_api
WITH CHECK (
  is_demo
  AND auth_user_id = NULLIF(current_setting('app.auth_user_id', true), '')::uuid
);

-- Locking a user's row with FOR UPDATE needs this too.
CREATE POLICY api_update ON users FOR UPDATE TO calorie_tracker_api
USING (id = NULLIF(current_setting('app.user_id', true), '')::uuid);

-- USING covers reads and existing rows. WITH CHECK covers new and changed rows.
CREATE POLICY api_own_rows ON categories TO calorie_tracker_api
USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

CREATE POLICY api_own_rows ON preset_foods TO calorie_tracker_api
USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

CREATE POLICY api_own_rows ON entries TO calorie_tracker_api
USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

CREATE POLICY api_own_rows ON goals TO calorie_tracker_api
USING (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid)
WITH CHECK (user_id = NULLIF(current_setting('app.user_id', true), '')::uuid);

-- Some of these counts are shared by all demos, so they don't belong to one user.
CREATE POLICY api_all_counts ON usage_counts TO calorie_tracker_api
USING (true)
WITH CHECK (true);

-- Down Migration

DROP POLICY api_all_counts ON usage_counts;
DROP POLICY api_own_rows ON goals;
DROP POLICY api_own_rows ON entries;
DROP POLICY api_own_rows ON preset_foods;
DROP POLICY api_own_rows ON categories;
DROP POLICY api_update ON users;
DROP POLICY api_insert ON users;
DROP POLICY api_select ON users;

ALTER TABLE usage_counts DISABLE ROW LEVEL SECURITY;
ALTER TABLE goals DISABLE ROW LEVEL SECURITY;
ALTER TABLE entries DISABLE ROW LEVEL SECURITY;
ALTER TABLE preset_foods DISABLE ROW LEVEL SECURITY;
ALTER TABLE categories DISABLE ROW LEVEL SECURITY;
ALTER TABLE users DISABLE ROW LEVEL SECURITY;
