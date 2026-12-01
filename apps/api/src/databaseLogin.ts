import type { Pool } from "pg";

/**
 * Checks for access the API should never have, such as being able to delete data or skip
 * row-level security. The exact permissions are set in the migrations.
 */
export async function hasTooMuchAccess(pool: Pool): Promise<boolean> {
  const { rows } = await pool.query<{ tooMuch: boolean }>(`
    SELECT
      rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication
      OR has_schema_privilege('public', 'CREATE')
      OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member = pg_roles.oid)
      OR EXISTS (
        SELECT 1
        FROM pg_class
        WHERE relnamespace = 'public'::regnamespace
          AND relkind IN ('r', 'p')
          AND (
            has_table_privilege(pg_class.oid, 'DELETE, TRUNCATE')
            -- Every table the API can use must have row-level security.
            OR (
              NOT relrowsecurity
              AND has_any_column_privilege(pg_class.oid, 'SELECT, INSERT, UPDATE')
            )
          )
      ) AS "tooMuch"
    FROM pg_roles
    WHERE rolname = current_user`);
  return rows[0]!.tooMuch;
}
