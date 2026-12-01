-- Up Migration

-- auth_user_id links a Supabase Auth account to a user in this app. It can be NULL, because
-- existing users haven't been linked yet. UNIQUE means each account can only be linked once.
-- The app keeps its own user IDs, so synced data doesn't change if sign-in does.
-- is_demo shows which users are demos.
-- IF NOT EXISTS is needed because these columns were first added to Supabase by hand.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE,
  ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

-- Down Migration

ALTER TABLE users
  DROP COLUMN is_demo,
  DROP COLUMN auth_user_id;
