-- Apply only on the isolated test database until integration is explicitly approved.
CREATE SCHEMA IF NOT EXISTS iattom_admin_attribution;
CREATE TABLE IF NOT EXISTS iattom_admin_attribution.registration_source (
  clerk_user_id text PRIMARY KEY,
  source text NOT NULL CHECK (source IN ('Instagram','Facebook','E-mail marketing','Pesquisa Google','Google Play Store','Acesso direto','Outros')),
  captured_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
