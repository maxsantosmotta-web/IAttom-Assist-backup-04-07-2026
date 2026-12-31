-- Additive administrative-only configuration. Never changes customer billing or balances.
CREATE SCHEMA IF NOT EXISTS iattom_admin_costs;
CREATE TABLE IF NOT EXISTS iattom_admin_costs.unit_rate_revision (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 module text NOT NULL CHECK(module IN ('product_discovery','product_validation','campaign','content','video_script','prompt_creation','iattom_help','image','video_effect','video')),
 unit_micros bigint CHECK(unit_micros BETWEEN 0 AND 100000000000),
 actor_id integer NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS unit_rate_revision_module_idx ON iattom_admin_costs.unit_rate_revision(module,id DESC);
