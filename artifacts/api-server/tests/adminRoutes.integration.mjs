import {createRequire} from "node:module";
import {resolve,dirname} from "node:path";
import {writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {pathToFileURL,fileURLToPath} from "node:url";
// Test-only harness. Run the normal API build first so the legacy build hooks are included.
const root=resolve(dirname(fileURLToPath(import.meta.url)),"../../.."),api=resolve(root,"artifacts/api-server");
if(!process.env.PGLITE_MODULE)throw new Error("Set PGLITE_MODULE to a separately installed @electric-sql/pglite/dist/index.js");
for(const key of Object.keys(process.env))if(key.startsWith("IATTOM_COST_"))delete process.env[key];
const fixtureDir=mkdtempSync(resolve(api,".admin-test-fixture-"));
const req=createRequire(resolve(api,"package.json"));
const {build}=req("esbuild");
const pglite=resolve(process.env.PGLITE_MODULE);
const zod=createRequire(resolve(root,"lib/api-zod/package.json")).resolve("zod/v4");
const runtime=resolve(fixtureDir,"integration-fixture.mjs");
const fixtureDb=resolve(fixtureDir,"integration-fixture-db.ts");
const entry=resolve(fixtureDir,"integration-entry.ts");
writeFileSync(fixtureDb,`import {PGlite} from ${JSON.stringify(pglite)};
import {drizzle} from "drizzle-orm/pglite";
import * as schema from "../../../lib/db/src/schema/index.ts";
export * from "../../../lib/db/src/schema/index.ts";
export const pg=new PGlite();
export const db=drizzle(pg,{schema});`);
writeFileSync(entry,`
import express from "express";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pg} from "./integration-fixture-db.ts";
import users from "../src/routes/adminManagementUsers.ts";
import audit from "../src/routes/adminAudit.ts";
import payments from "../src/routes/adminPaymentEvents.ts";
import costs from "../src/routes/adminAiCosts.ts";
import source from "../src/routes/registrationAttribution.ts";
import admin from "../src/routes/admin.ts";
await pg.exec(\`CREATE TYPE user_role AS ENUM('user','admin'); CREATE TYPE plan AS ENUM('free','pro','business','agency');
CREATE TABLE public.users(id serial PRIMARY KEY,clerk_id text UNIQUE NOT NULL,email text UNIQUE NOT NULL,name text,role user_role NOT NULL DEFAULT 'user',plan plan NOT NULL DEFAULT 'free',credits integer NOT NULL DEFAULT 0,creative_credits integer NOT NULL DEFAULT 0,beta_access boolean NOT NULL DEFAULT false,plan_selected boolean NOT NULL DEFAULT false,stripe_customer_id text,stripe_subscription_id text,stripe_subscription_status text,extra_credits integer NOT NULL DEFAULT 0,extra_creative_credits integer NOT NULL DEFAULT 0,video_balance integer NOT NULL DEFAULT 0,help_messages_used integer NOT NULL DEFAULT 0,help_used_reset_at timestamp,registration_confirmed boolean NOT NULL DEFAULT false,created_at timestamp NOT NULL DEFAULT now(),updated_at timestamp NOT NULL DEFAULT now());
CREATE TABLE projects(id serial PRIMARY KEY,clerk_user_id text); CREATE TABLE history(id serial PRIMARY KEY,clerk_user_id text);
CREATE TYPE credit_type AS ENUM('initial','credit','debit','adjustment','refund');
CREATE TABLE credits_transactions(id serial PRIMARY KEY,clerk_user_id text NOT NULL,amount integer NOT NULL,type credit_type NOT NULL,feature text,balance_type text,description text NOT NULL,balance_before integer NOT NULL,balance_after integer NOT NULL,stripe_session_id text,created_at timestamp NOT NULL DEFAULT now());
INSERT INTO users(clerk_id,email,name,role,credits,stripe_customer_id) VALUES ('admin_fixture','admin@example.invalid','Fixture Admin','admin',0,NULL),('user_fixture','user@example.invalid','Fixture User','user',10,'cus_fixture'),('deleted_fixture','removed@deleted.iattom.invalid','Deleted','user',0,NULL);\`);
await pg.exec(readFileSync(${JSON.stringify(resolve(root,"lib/db/sql/20261231_admin_registration_source.sql"))},"utf8"));
await pg.exec(readFileSync(${JSON.stringify(resolve(root,"lib/db/sql/20261231_admin_management_audit.sql"))},"utf8"));
const app=express();app.use(express.json());app.use((req,res,next)=>{req.log={error:()=>{},warn:()=>{}};next()});
app.use("/api",users,source,audit,payments,costs,admin);
const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
const base="http://127.0.0.1:"+server.address().port+"/api";
const call=async(path,actor,body,method="GET")=>fetch(base+path,{method,headers:{...(actor?{"x-fixture-user":actor}:{}),"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
try{
 for(const path of ["/admin/management/users","/admin/management/audit","/admin/management/payments","/admin/management/ai-costs"]){
  assert.equal((await call(path)).status,401,path);
  assert.equal((await call(path,"user_fixture")).status,403,path);
  assert.equal((await call(path,"admin_fixture")).status,200,path);
 }
 const fresh=await call("/auth/registration-source","user_fixture",{source:"E-mail marketing",capturedAt:Date.now()-120000},"POST");
 assert.equal(fresh.status,200);assert.equal((await fresh.json()).recorded,true);
 const repeat=await call("/auth/registration-source","user_fixture",{source:"Instagram",capturedAt:Date.now()-120000},"POST");assert.equal((await repeat.json()).recorded,false);
 const list=await (await call("/admin/management/users?source=E-mail%20marketing","admin_fixture")).json();assert.equal(list.total,1);assert.equal(list.users[0].source,"E-mail marketing");
 const csv=await (await call("/admin/management/users?format=csv&source=E-mail%20marketing","admin_fixture")).text();
 assert.ok(csv.includes("user@example.invalid"));assert.ok(!csv.includes("removed@deleted"));assert.ok(!csv.includes("Marketing autorizado"));
 const pay=await (await call("/admin/management/payments","admin_fixture")).json();assert.equal(pay.rows.length,1);assert.equal(pay.rows[0].kind,"declined");
 const c=await (await call("/admin/management/ai-costs","admin_fixture")).json();assert.equal(c.automaticMargin,null);assert.ok(c.providers.every(p=>p.status==="not_configured"));
 let r=await call("/admin/users/2/balances","user_fixture",{generalCredits:23,images:2,description:"Fixture only"},"POST");assert.equal(r.status,403);
 r=await call("/admin/users/2/balances","admin_fixture",{generalCredits:23,images:2,description:"Fixture only"},"POST");assert.equal(r.status,200,await r.clone().text());
 r=await call("/admin/users/2","admin_fixture",{plan:"pro"},"PATCH");assert.equal(r.status,200,await r.clone().text());
 r=await call("/admin/users/2/credits","admin_fixture",{amount:3,description:"Fixture only"},"POST");assert.equal(r.status,200,await r.clone().text());
 const invalid=await call("/admin/users/2/credits","admin_fixture",{amount:1.5,description:"Fixture invalid"},"POST");assert.equal(invalid.status,503);
 const a=await (await call("/admin/management/audit","admin_fixture")).json();assert.equal(a.rows.length,3);assert.ok(a.rows.every(x=>x.actor_id===1&&x.target_id===2));assert.equal(a.rows[0].after_state.credits,26);
 assert.equal((await pg.query("SELECT count(*)::int AS n FROM credits_transactions")).rows[0].n,3);
 console.log("PASS: 4 admin endpoints 401/403/200; signup source first-touch; CSV; payment decline; cost coverage; 3 real administrative changes atomically audited; original credit ledger preserved.");
}finally{server.close();await pg.close()}
`);
await build({entryPoints:[entry],outfile:runtime,bundle:true,platform:"node",format:"esm",target:"node24",external:[pglite],logLevel:"warning",banner:{js:"import { createRequire as __fixtureRequire } from 'node:module';const require=__fixtureRequire(import.meta.url);"},plugins:[{name:"fixtures-only",setup(b){
 b.onResolve({filter:/^@electric-sql\/pglite$/},()=>({path:pglite,external:true}));
 b.onResolve({filter:/^zod\/v4$/},()=>({path:zod}));
 b.onResolve({filter:/^@workspace\/db$/},()=>({path:fixtureDb}));
 b.onResolve({filter:/^@clerk\/express$/},()=>({path:"clerk",namespace:"fixture"}));
 b.onResolve({filter:/\/stripeClient\.js$/},()=>({path:"stripe",namespace:"fixture"}));
 b.onResolve({filter:/\/stripeStorage\.js$/},()=>({path:"storage",namespace:"fixture"}));
 b.onLoad({filter:/.*/,namespace:"fixture"},({path})=>({loader:"js",contents:path==="clerk"?`export const getAuth=req=>({userId:req.headers["x-fixture-user"]}); const account=id=>({id,createdAt:Date.now()-60000,lastActiveAt:Date.now()-1000,banned:false,privateMetadata:{}});export const clerkClient={users:{getUser:async id=>account(id),getUserList:async ({userId})=>({data:userId.map(account)})}};`:path==="stripe"?`export const getUncachableStripeClient=async()=>({events:{list:()=>({autoPagingToArray:async()=>[{id:"evt_fixture",type:"payment_intent.payment_failed",created:Math.floor(Date.now()/1000),livemode:false,data:{object:{customer:"cus_fixture",amount:1200,currency:"brl",last_payment_error:{decline_code:"card_declined"}}}}]})}});`:`export const getPlansWithPrices=async()=>[];`}));
 }}]});
try{await import(pathToFileURL(runtime).href)}finally{rmSync(fixtureDir,{recursive:true,force:true})}
