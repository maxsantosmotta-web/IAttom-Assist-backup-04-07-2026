// Run with PGLITE_MODULE pointing at a separately installed @electric-sql/pglite module.
// This creates a fresh in-memory database, never connects to DATABASE_URL.
const {PGlite}=await import(process.env.PGLITE_MODULE || "@electric-sql/pglite");
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const pg=new PGlite();
await pg.exec("CREATE TABLE public.users (id integer PRIMARY KEY,role text,plan text,plan_selected boolean,credits integer,extra_credits integer,creative_credits integer,extra_creative_credits integer,video_balance integer,email text); INSERT INTO public.users VALUES (7,'user','free',false,10,3,20,0,0,'synthetic@example.invalid');");
const migration=readFileSync(new URL("../../../lib/db/sql/20261231_admin_management_audit.sql",import.meta.url),"utf8");
await pg.exec(migration); await pg.exec(migration);
const audit=async()=>(await pg.query("SELECT * FROM iattom_admin_audit.user_change ORDER BY id")).rows;
assert.equal((await audit()).length,0);
await pg.exec("UPDATE users SET credits=11 WHERE id=7");
assert.equal((await audit()).length,0);
await pg.exec("BEGIN; SELECT set_config('iattom.admin_actor_id','42',true),set_config('iattom.admin_action','user_edit',true); UPDATE users SET plan='pro',plan_selected=true WHERE id=7; COMMIT;");
let rows=await audit(); assert.equal(rows.length,1);assert.equal(rows[0].actor_id,42);assert.equal(rows[0].target_id,7);assert.equal(rows[0].before_state.plan,"free");assert.equal(rows[0].after_state.plan,"pro");assert.equal(rows[0].after_state.email,undefined);
await pg.exec("UPDATE users SET credits=12 WHERE id=7");assert.equal((await audit()).length,1);
await pg.exec("BEGIN; SELECT set_config('iattom.admin_actor_id','43',true),set_config('iattom.admin_action','balance_override',true); UPDATE users SET credits=50,extra_credits=0 WHERE id=7; COMMIT;");
rows=await audit();assert.equal(rows.length,2);assert.equal(rows[1].before_state.credits,12);assert.equal(rows[1].after_state.credits,50);
await pg.exec("BEGIN; SELECT set_config('iattom.admin_actor_id','42',true),set_config('iattom.admin_action','credit_adjustment',true); UPDATE users SET credits=90 WHERE id=7; ROLLBACK;");
assert.equal((await audit()).length,2);assert.equal((await pg.query("SELECT credits FROM users WHERE id=7")).rows[0].credits,50);
await pg.exec("BEGIN; SELECT set_config('iattom.admin_actor_id','42',true),set_config('iattom.admin_action','user_edit',true); UPDATE users SET plan='pro' WHERE id=7; COMMIT;");
assert.equal((await audit()).length,2);
await pg.exec("BEGIN; SELECT set_config('iattom.admin_actor_id','42',true);");
await assert.rejects(pg.exec("UPDATE users SET credits=777 WHERE id=7"));
await pg.exec("ROLLBACK;");
assert.equal((await pg.query("SELECT credits FROM users WHERE id=7")).rows[0].credits,50);
await pg.close();
console.log("PASS: idempotent migration, actor, before/after, no PII, transaction scope, untracked user operations, rollback, no-op, incomplete context.");
