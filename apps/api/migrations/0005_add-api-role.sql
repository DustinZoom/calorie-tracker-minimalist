-- Up Migration

-- The API uses this role, so it only has the access it needs. Migrations use a different login.
-- It can't log in until it's given a password, which never goes in a migration.
-- Roles are shared by every database on the server, so this one might already exist.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'calorie_tracker_api') THEN
    CREATE ROLE calorie_tracker_api;
  END IF;
END;
$$;

-- Stops stuck queries and unfinished transactions from holding locks for too long.
ALTER ROLE calorie_tracker_api SET statement_timeout = '30s';
ALTER ROLE calorie_tracker_api SET idle_in_transaction_session_timeout = '30s';

-- The API never deletes rows. Synced items are only marked as deleted, and the scheduled
-- cleanup deletes old demos. New tables need their own permissions.
GRANT USAGE ON SCHEMA public TO calorie_tracker_api;

-- The API can add users, but can't link an account to an existing user or change whether
-- a user is a demo. It needs to update last_version, which also lets it lock the user's row.
GRANT
  SELECT (id, auth_user_id, is_demo, last_version),
  INSERT (auth_user_id, is_demo),
  UPDATE (last_version)
ON users TO calorie_tracker_api;

GRANT SELECT, INSERT ON categories, preset_foods, entries, goals TO calorie_tracker_api;

-- user_id and id aren't included, so the API can't move an item to another user.
GRANT UPDATE (version, name, updated_at, deleted_at)
ON categories TO calorie_tracker_api;

GRANT UPDATE (
  version, name, calories, protein, carbs, fat, category_id, updated_at, deleted_at
) ON preset_foods TO calorie_tracker_api;

GRANT UPDATE (
  version, name, calories, protein, carbs, fat, quantity, category_id, date, logged_at,
  updated_at, deleted_at
) ON entries TO calorie_tracker_api;

GRANT UPDATE (
  version, calories, protein, carbs, fat, effective_from, updated_at, deleted_at
) ON goals TO calorie_tracker_api;

GRANT SELECT, INSERT, UPDATE (count) ON usage_counts TO calorie_tracker_api;

-- Down Migration

-- This also removes access to individual columns. The role is kept, because other databases
-- on the server might use it.
REVOKE ALL ON users, categories, preset_foods, entries, goals, usage_counts
FROM calorie_tracker_api;
REVOKE ALL ON SCHEMA public FROM calorie_tracker_api;
