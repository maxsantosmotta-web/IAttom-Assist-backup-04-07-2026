import { pool } from "@workspace/db";

// Additive, transactional schema installation. No credentials, seed rows or customer billing changes.
// SQL mirrors the reviewed 20261231 migrations in lib/db/sql.
const migrations = [
  "-- Apply only on the isolated test database until integration is explicitly approved.\nCREATE SCHEMA IF NOT EXISTS iattom_admin_attribution;\nCREATE TABLE IF NOT EXISTS iattom_admin_attribution.registration_source (\n  clerk_user_id text PRIMARY KEY,\n  source text NOT NULL CHECK (source IN ('Instagram','Facebook','E-mail marketing','Pesquisa Google','Google Play Store','Acesso direto','Outros')),\n  captured_at timestamptz NOT NULL,\n  recorded_at timestamptz NOT NULL DEFAULT now()\n);",
  "-- Apply only to an isolated test database until explicitly approved.\n-- This migration preserves all existing rows and creates an append-only audit table.\nCREATE SCHEMA IF NOT EXISTS iattom_admin_audit;\nCREATE TABLE IF NOT EXISTS iattom_admin_audit.user_change (\n  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),\n  actor_id integer NOT NULL,\n  target_id integer NOT NULL,\n  action text NOT NULL CHECK (action IN ('user_edit','credit_adjustment','balance_override')),\n  before_state jsonb NOT NULL,\n  after_state jsonb NOT NULL\n);\nCREATE INDEX IF NOT EXISTS user_change_created_idx ON iattom_admin_audit.user_change (created_at DESC,id DESC);\nCREATE OR REPLACE FUNCTION iattom_admin_audit.capture_user_change() RETURNS trigger\nLANGUAGE plpgsql SET search_path = pg_catalog AS $$\nDECLARE\n  actor text := nullif(current_setting('iattom.admin_actor_id',true),'');\n  operation text := nullif(current_setting('iattom.admin_action',true),'');\n  prior jsonb;\n  following jsonb;\nBEGIN\n  IF actor IS NULL AND operation IS NULL THEN RETURN NEW; END IF;\n  IF actor IS NULL OR operation IS NULL THEN RAISE EXCEPTION 'Incomplete administrative audit context'; END IF;\n  -- Explicit allowlist: never record email, credentials, external IDs, tokens or user-generated content.\n  prior := jsonb_build_object('role',OLD.role,'plan',OLD.plan,'planSelected',OLD.plan_selected,'credits',OLD.credits,'extraCredits',OLD.extra_credits,'creativeCredits',OLD.creative_credits,'extraCreativeCredits',OLD.extra_creative_credits,'videoBalance',OLD.video_balance);\n  following := jsonb_build_object('role',NEW.role,'plan',NEW.plan,'planSelected',NEW.plan_selected,'credits',NEW.credits,'extraCredits',NEW.extra_credits,'creativeCredits',NEW.creative_credits,'extraCreativeCredits',NEW.extra_creative_credits,'videoBalance',NEW.video_balance);\n  IF prior IS DISTINCT FROM following THEN\n    INSERT INTO iattom_admin_audit.user_change(actor_id,target_id,action,before_state,after_state)\n    VALUES (actor::integer,NEW.id,operation,prior,following);\n  END IF;\n  RETURN NEW;\nEND;\n$$;\nDROP TRIGGER IF EXISTS iattom_admin_user_change ON public.users;\nCREATE TRIGGER iattom_admin_user_change AFTER UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION iattom_admin_audit.capture_user_change();",
  "-- Additive administrative-only configuration. Never changes customer billing or balances.\nCREATE SCHEMA IF NOT EXISTS iattom_admin_costs;\nCREATE TABLE IF NOT EXISTS iattom_admin_costs.unit_rate_revision (\n id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n module text NOT NULL CHECK(module IN ('product_discovery','product_validation','campaign','content','video_script','prompt_creation','iattom_help','image','video_effect','video')),\n unit_micros bigint CHECK(unit_micros BETWEEN 0 AND 100000000000),\n actor_id integer NOT NULL,\n updated_at timestamptz NOT NULL DEFAULT clock_timestamp()\n);\nCREATE INDEX IF NOT EXISTS unit_rate_revision_module_idx ON iattom_admin_costs.unit_rate_revision(module,id DESC);"
];

export async function ensureAdminManagementSchema() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '30s'");
    await client.query("SELECT pg_advisory_xact_lock(20261231, 4810)");
    await client.query("CREATE SCHEMA IF NOT EXISTS iattom_admin_audit");
    await client.query("CREATE TABLE IF NOT EXISTS iattom_admin_audit.schema_revision (revision text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const result = await client.query("SELECT revision FROM iattom_admin_audit.schema_revision WHERE revision = $1", ["20261231_admin_management_v1"]);
    if (!result.rowCount) {
      for (const sql of migrations) await client.query(sql);
      await client.query("INSERT INTO iattom_admin_audit.schema_revision (revision) VALUES ($1)", ["20261231_admin_management_v1"]);
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
