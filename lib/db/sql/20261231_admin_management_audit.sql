-- Apply only to an isolated test database until explicitly approved.
-- This migration preserves all existing rows and creates an append-only audit table.
BEGIN;
CREATE SCHEMA IF NOT EXISTS iattom_admin_audit;
CREATE TABLE IF NOT EXISTS iattom_admin_audit.user_change (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id integer NOT NULL,
  target_id integer NOT NULL,
  action text NOT NULL CHECK (action IN ('user_edit','credit_adjustment','balance_override')),
  before_state jsonb NOT NULL,
  after_state jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS user_change_created_idx ON iattom_admin_audit.user_change (created_at DESC,id DESC);
CREATE OR REPLACE FUNCTION iattom_admin_audit.capture_user_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
DECLARE
  actor text := nullif(current_setting('iattom.admin_actor_id',true),'');
  operation text := nullif(current_setting('iattom.admin_action',true),'');
  prior jsonb;
  following jsonb;
BEGIN
  IF actor IS NULL AND operation IS NULL THEN RETURN NEW; END IF;
  IF actor IS NULL OR operation IS NULL THEN RAISE EXCEPTION 'Incomplete administrative audit context'; END IF;
  -- Explicit allowlist: never record email, credentials, external IDs, tokens or user-generated content.
  prior := jsonb_build_object('role',OLD.role,'plan',OLD.plan,'planSelected',OLD.plan_selected,'credits',OLD.credits,'extraCredits',OLD.extra_credits,'creativeCredits',OLD.creative_credits,'extraCreativeCredits',OLD.extra_creative_credits,'videoBalance',OLD.video_balance);
  following := jsonb_build_object('role',NEW.role,'plan',NEW.plan,'planSelected',NEW.plan_selected,'credits',NEW.credits,'extraCredits',NEW.extra_credits,'creativeCredits',NEW.creative_credits,'extraCreativeCredits',NEW.extra_creative_credits,'videoBalance',NEW.video_balance);
  IF prior IS DISTINCT FROM following THEN
    INSERT INTO iattom_admin_audit.user_change(actor_id,target_id,action,before_state,after_state)
    VALUES (actor::integer,NEW.id,operation,prior,following);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS iattom_admin_user_change ON public.users;
CREATE TRIGGER iattom_admin_user_change AFTER UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION iattom_admin_audit.capture_user_change();
COMMIT;
