// Creates a new empty database only on the isolated Railway PostgreSQL instance.
// Never copies production, a database template with user rows, or legacy credentials.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { makeLaunch } from "./admin-homologation-launch.mjs";
const require = createRequire(new URL("../lib/db/package.json", import.meta.url));
const { Client } = require("pg");
try {
  const { env } = makeLaunch("api-start", process.env);
  const dedicated = new URL(env.DATABASE_URL);
  const control = new URL(process.env.IATTOM_HOMOLOGATION_DB_BOOTSTRAP_URL);
  if (control.hostname !== dedicated.hostname || control.port !== dedicated.port || control.username !== dedicated.username || control.password !== dedicated.password || !["/railway", "/postgres"].includes(control.pathname) || control.search || control.hash) throw new Error("Invalid isolated database reference");
  const admin = new Client({connectionString:control.toString()});
  let created=false;
  await admin.connect();
  try {
    const result=await admin.query("SELECT 1 FROM pg_database WHERE datname = 'iattom_admin_homologation'");
    if (!result.rowCount) {
      await admin.query('CREATE DATABASE iattom_admin_homologation TEMPLATE template0');
      created=true;
    }
  } finally { await admin.end(); }
  const client=new Client({connectionString:dedicated.toString()});
  await client.connect();
  try {
    const check=await client.query("SELECT current_database() AS db, to_regclass('iattom_homologation.marker') AS mark");
    if (check.rows[0].db !== "iattom_admin_homologation") throw new Error("Wrong database");
    if (!check.rows[0].mark) {
      // If a prior initialization stopped midway, stop instead of overwriting anything.
      if (!created) {
        const existing=await client.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema='public'");
        if(existing.rows[0].n !== 0) throw new Error("Unrecognized existing database; refusing schema changes");
      }
      const base=readFileSync(new URL("./admin-homologation-base.sql", import.meta.url),"utf8");
      const audit=readFileSync(new URL("../lib/db/sql/20261231_admin_management_audit.sql", import.meta.url),"utf8").replace(/^BEGIN;\s*$/m,"").replace(/^COMMIT;\s*$/m,"");
      const source=readFileSync(new URL("../lib/db/sql/20261231_admin_registration_source.sql", import.meta.url),"utf8");
      await client.query("BEGIN");
      try {
        await client.query(base);
        await client.query(audit);
        await client.query(source);
        await client.query("CREATE SCHEMA iattom_homologation; CREATE TABLE iattom_homologation.marker (version integer PRIMARY KEY); INSERT INTO iattom_homologation.marker VALUES (1)");
        await client.query("COMMIT");
      } catch(e) { await client.query("ROLLBACK"); throw e; }
    } else {
      const marker=await client.query("SELECT version FROM iattom_homologation.marker");
      if(marker.rows.length!==1 || marker.rows[0].version!==1) throw new Error("Unrecognized homologation schema version");
    }
    // Additive, idempotent migration on the verified dedicated database only.
    await client.query(readFileSync(new URL("../lib/db/sql/20261231_admin_unit_cost_estimates.sql", import.meta.url),"utf8"));
    console.log("Dedicated homologation database ready");
  } finally { await client.end(); }
} catch {
  console.error("Homologation database preparation blocked; no production fallback.");
  process.exitCode=1;
}
