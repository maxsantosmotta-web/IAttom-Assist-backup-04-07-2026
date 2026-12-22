-- Executar APENAS em banco de teste até aprovação explícita da implantação.
-- Novas tabelas em esquema próprio; nenhuma alteração em tabelas da plataforma.
CREATE SCHEMA IF NOT EXISTS iattom_admin_push;
CREATE TABLE IF NOT EXISTS iattom_admin_push.settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  activated_at timestamptz NOT NULL,
  enabled boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS iattom_admin_push.device (
  device_id text PRIMARY KEY,
  owner_clerk_id text NOT NULL,
  subscription jsonb NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS iattom_admin_push.event (
  event_key text PRIMARY KEY,
  kind text NOT NULL CHECK(kind IN ('signup','subscription','credit_pack','creative_pack','video_pack')),
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS iattom_admin_push.delivery (
  event_key text NOT NULL REFERENCES iattom_admin_push.event(event_key),
  device_id text NOT NULL REFERENCES iattom_admin_push.device(device_id),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed','expired')),
  attempts integer NOT NULL DEFAULT 0,
  next_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  PRIMARY KEY(event_key,device_id)
);
CREATE INDEX IF NOT EXISTS admin_push_delivery_pending ON iattom_admin_push.delivery(next_at) WHERE status='pending';
CREATE TABLE IF NOT EXISTS iattom_admin_push.cursor (
  source text PRIMARY KEY CHECK(source IN ('stripe','clerk','google_play')),
  through_at timestamptz NOT NULL
);
