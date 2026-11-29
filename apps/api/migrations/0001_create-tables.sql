-- Up Migration

-- Sign-in details will be added once we choose how sign-in works.
CREATE TABLE users (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Synced items use (user_id, id) as their key, because two users can have the same item ID.
-- deleted_at is NULL unless the item has been deleted.

CREATE TABLE categories (
  user_id    uuid        NOT NULL REFERENCES users (id),
  id         uuid        NOT NULL,
  name       text        NOT NULL CHECK (name <> ''),
  updated_at timestamptz NOT NULL,
  deleted_at timestamptz,
  PRIMARY KEY (user_id, id)
);

-- Macros are per serving.
CREATE TABLE preset_foods (
  user_id     uuid             NOT NULL REFERENCES users (id),
  id          uuid             NOT NULL,
  name        text             NOT NULL CHECK (name <> ''),
  calories    double precision NOT NULL CHECK (calories >= 0),
  protein     double precision NOT NULL CHECK (protein >= 0),
  carbs       double precision NOT NULL CHECK (carbs >= 0),
  fat         double precision NOT NULL CHECK (fat >= 0),
  category_id uuid,
  updated_at  timestamptz      NOT NULL,
  deleted_at  timestamptz,
  PRIMARY KEY (user_id, id),
  -- Only allows the user's own categories. It isn't checked when category_id is NULL.
  FOREIGN KEY (user_id, category_id) REFERENCES categories (user_id, id)
);

-- Macros are per serving, so totals multiply them by quantity.
CREATE TABLE entries (
  user_id     uuid             NOT NULL REFERENCES users (id),
  id          uuid             NOT NULL,
  name        text             NOT NULL CHECK (name <> ''),
  calories    double precision NOT NULL CHECK (calories >= 0),
  protein     double precision NOT NULL CHECK (protein >= 0),
  carbs       double precision NOT NULL CHECK (carbs >= 0),
  fat         double precision NOT NULL CHECK (fat >= 0),
  quantity    double precision NOT NULL CHECK (quantity > 0),
  category_id uuid,
  -- The user's local day, which can be different from the UTC day in logged_at.
  date        date             NOT NULL,
  logged_at   timestamptz      NOT NULL,
  updated_at  timestamptz      NOT NULL,
  deleted_at  timestamptz,
  PRIMARY KEY (user_id, id),
  FOREIGN KEY (user_id, category_id) REFERENCES categories (user_id, id)
);

CREATE TABLE goals (
  user_id        uuid             NOT NULL REFERENCES users (id),
  id             uuid             NOT NULL,
  calories       double precision NOT NULL CHECK (calories >= 0),
  protein        double precision NOT NULL CHECK (protein >= 0),
  carbs          double precision NOT NULL CHECK (carbs >= 0),
  fat            double precision NOT NULL CHECK (fat >= 0),
  effective_from date             NOT NULL,
  updated_at     timestamptz      NOT NULL,
  deleted_at     timestamptz,
  PRIMARY KEY (user_id, id)
);

-- Down Migration

-- Tables that refer to other tables are dropped first.
DROP TABLE goals;
DROP TABLE entries;
DROP TABLE preset_foods;
DROP TABLE categories;
DROP TABLE users;
