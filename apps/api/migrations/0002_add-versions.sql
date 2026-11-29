-- Up Migration

-- The last version number given to one of this user's changes.
-- Increasing it locks the user's row until the transaction ends. This makes uploads from
-- the same user wait their turn, so their changes can't finish out of order.
ALTER TABLE users
  ADD COLUMN last_version integer NOT NULL DEFAULT 0 CHECK (last_version >= 0);

-- Each item's version shows when the server last saved a change to it.
-- Devices download items with a version higher than their cursor.
-- There's no default, so the API must always set it. This also means the migration
-- only works while these tables are empty.
-- UNIQUE also creates an index for finding a user's changes after their cursor.

ALTER TABLE categories
  ADD COLUMN version integer NOT NULL CHECK (version > 0),
  ADD UNIQUE (user_id, version);

ALTER TABLE preset_foods
  ADD COLUMN version integer NOT NULL CHECK (version > 0),
  ADD UNIQUE (user_id, version);

ALTER TABLE entries
  ADD COLUMN version integer NOT NULL CHECK (version > 0),
  ADD UNIQUE (user_id, version);

ALTER TABLE goals
  ADD COLUMN version integer NOT NULL CHECK (version > 0),
  ADD UNIQUE (user_id, version);

-- Down Migration

-- Dropping a column also drops its constraints and indexes.
ALTER TABLE goals DROP COLUMN version;
ALTER TABLE entries DROP COLUMN version;
ALTER TABLE preset_foods DROP COLUMN version;
ALTER TABLE categories DROP COLUMN version;
ALTER TABLE users DROP COLUMN last_version;
