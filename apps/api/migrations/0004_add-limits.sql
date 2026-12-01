-- Up Migration

-- Counts how often something with a daily limit is used. Each day starts at midnight UTC.
-- This doesn't reference users, so deleting a demo doesn't reset any limits.
CREATE TABLE usage_counts (
  name  text    NOT NULL,
  day   date    NOT NULL,
  count integer NOT NULL CHECK (count > 0),
  PRIMARY KEY (name, day)
);

-- Deletes demos that are more than a day old and returns how many were deleted.
-- It's meant to run on a schedule, so the API doesn't need access to Supabase's sign-in tables.
CREATE FUNCTION delete_old_demos() RETURNS integer
LANGUAGE plpgsql
-- Makes sure every table below comes from the schema it names.
SET search_path = ''
AS $$
DECLARE
  old_demos uuid[];
BEGIN
  -- Uploads lock the user's row too. If a demo is being used, skip it until next time.
  old_demos := ARRAY(
    SELECT id
    FROM public.users
    WHERE is_demo AND created_at < now() - interval '1 day'
    FOR UPDATE SKIP LOCKED
  );

  -- Foods refer to categories, and everything refers to users, so this order matters.
  DELETE FROM public.goals WHERE user_id = ANY (old_demos);
  DELETE FROM public.entries WHERE user_id = ANY (old_demos);
  DELETE FROM public.preset_foods WHERE user_id = ANY (old_demos);
  DELETE FROM public.categories WHERE user_id = ANY (old_demos);
  DELETE FROM public.users WHERE id = ANY (old_demos);

  -- Also delete anonymous accounts that don't have a demo. Local databases don't have this table.
  IF to_regclass('auth.users') IS NOT NULL THEN
    DELETE FROM auth.users AS account
    WHERE account.is_anonymous
      AND account.created_at < now() - interval '1 day'
      AND NOT EXISTS (SELECT 1 FROM public.users WHERE auth_user_id = account.id);
  END IF;

  DELETE FROM public.usage_counts WHERE day < (now() AT TIME ZONE 'UTC')::date - 7;

  RETURN cardinality(old_demos);
END;
$$;

-- By default, every role can run new functions. Supabase also gives its API roles access.
REVOKE ALL ON FUNCTION delete_old_demos() FROM PUBLIC;

DO $$
DECLARE
  api_role text;
BEGIN
  FOR api_role IN
    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION delete_old_demos() FROM %I', api_role);
  END LOOP;
END;
$$;

-- Down Migration

DROP FUNCTION delete_old_demos();
DROP TABLE usage_counts;
