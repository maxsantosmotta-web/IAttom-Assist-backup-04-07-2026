import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomUUID,createECDH,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import pg from 'pg';
import {enroll,observe,deliverOne} from './db-validation/queue.mjs';
import {stripeEvent,clerkRegistration,googlePlayEvent} from './db-validation/provider-events.mjs';
import {pollWindow} from './db-validation/observer.mjs';

const tests=[];
let result={ok:false,lab:true,db:'PostgreSQL',providerMode:'simulated',status:'running'};
const srv=http.createServer((req,res)=>{if(req.method!=='GET'||req.url!=='/health'){res.writeHead(404);res.end();return}res.writeHead(result.ok?200:503,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(result))});
srv.listen(Number(process.env.PORT||8080),'0.0.0.0');
const check=async(name,fn)=>{await fn();tests.push(name)};
async function run(){
 if(process.env.RAILWAY_PROJECT_ID!=='a1be18de-aed0-4f66-ae7d-c5fb8fde2339'||process.env.RAILWAY_ENVIRONMENT_ID!=='95635fd3-d2fc-4514-8761-7bebdcea6a04'||process.env.DB_LAB_MODE!=='true')throw Error('wrong_environment');
 const url=new URL(process.env.LAB_DATABASE_URL);
 if(url.hostname!=='postgres.railway.internal')throw Error('wrong_database');
 const raw=new pg.Pool({connectionString:url.toString(),max:6,connectionTimeoutMillis:8000,statement_timeout:10000});
 const schema='iattom_push_test_'+randomUUID().replaceAll('-','');
 const rewrite=s=>s.replaceAll('iattom_admin_push',schema);
 const pool={query:(s,a)=>raw.query(rewrite(s),a),connect:async()=>{const c=await raw.connect();return{query:(s,a)=>c.query(rewrite(s),a),release:()=>c.release()}}};
 const stamp=new Date(Date.now()-120000).toISOString();
 const since=new Date(Date.now()-300000);
 const q=(s,a)=>pool.query(s,a);
 const count=async(table)=>Number((await q('SELECT count(*) AS n FROM iattom_admin_push.'+table)).rows[0].n);
 const sub={endpoint:'https://fcm.googleapis.com/fcm/send/fixture-'+randomUUID(),keys:{p256dh:createECDH('prime256v1').generateKeys().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
 const signup=clerkRegistration({id:'user_fixture',createdAt:Date.parse(stamp),primaryEmailAddressId:'email_fixture',emailAddresses:[{id:'email_fixture',emailAddress:'fixture@example.test',verification:{status:'verified'}}]},{clerk_id:'user_fixture',email:'fixture@example.test',registration_confirmed:true,role:'user'},'maxsantosmotta@gmail.com');
 const stripe=(kind,id)=>stripeEvent({livemode:true,created:Math.floor(Date.parse(stamp)/1000),type:'checkout.session.completed',data:{object:{livemode:true,id,mode:'payment',status:'complete',payment_status:'paid',metadata:{type:kind},amount_total:1000,currency:'brl'}}});
 const invoice=stripeEvent({livemode:true,created:Math.floor(Date.parse(stamp)/1000),type:'invoice.paid',data:{object:{livemode:true,id:'in_test_fixture',subscription:'sub_fixture',status:'paid',billing_reason:'subscription_create',amount_paid:1000,currency:'brl'}}});
 const google=googlePlayEvent({order_id:'order_fixture',purchase_token:'token_fixture',product_id:'videos_10',product_type:'one_time',google_state:'PURCHASED',entitlement_type:'videos'},{orderId:'order_fixture',purchaseToken:'token_fixture',state:'PROCESSED',lineItems:[{productId:'videos_10',oneTimePurchaseDetails:{},total:{currencyCode:'BRL',units:'10',nanos:0}}],orderHistory:{processedEvent:{eventTime:stamp}}},{production:true});
 const deliveries=[];
 const send=async(s,body)=>{assert.equal(s.endpoint,sub.endpoint);deliveries.push(JSON.parse(body))};
 try{
 await check('schema created in isolated database',async()=>{await q(await readFile(new URL('./db-validation/queue.sql',import.meta.url),'utf8'));await q('INSERT INTO iattom_admin_push.settings(singleton,activated_at) VALUES(true,$1)',[since]);assert.equal(await count('event'),0)});
 await check('disabled module creates no events',async()=>{assert.equal(await observe(pool,signup),false);assert.equal(await count('event'),0)});
 await check('owner enrollment and another-owner rejection',async()=>{await enroll(pool,'user_admin_fixture',sub);await assert.rejects(enroll(pool,'user_other_fixture',sub),/device_owner_mismatch/);assert.equal(await count('device'),1)});
 await q('UPDATE iattom_admin_push.settings SET enabled=true');
 await check('parallel duplicate registration enqueued once',async()=>{const all=await Promise.all(Array.from({length:8},()=>observe(pool,signup)));assert.equal(all.filter(Boolean).length,1);assert.equal(await count('delivery'),1)});
 await check('all five official event kinds and exact titles',async()=>{for(const e of [invoice,stripe('credit_pack','cs_credit'),stripe('creative_pack','cs_creative'),google])assert.equal(await observe(pool,e),true);assert.equal(await count('event'),5);assert.equal(await count('delivery'),5);const titles=(await q('SELECT payload->>\'title\' AS title FROM iattom_admin_push.event ORDER BY title')).rows.map(x=>x.title);assert.deepEqual(new Set(titles),new Set(['Novo usuário cadastrado','Nova assinatura contratada','Pacote de crédito','Pacote de criativo','Pacote de vídeo com efeito'].map(x=>'IAttom Assist • '+x)))});
 await check('unpaid, renewal, historic and test events ignored',async()=>{for(const e of [{...invoice,billingReason:'subscription_cycle'},{...stripe('credit_pack','cs_unpaid'),paymentStatus:'unpaid'},{...signup,userId:'user_old',occurredAt:new Date(since.getTime()-1000).toISOString()},{...google,environment:'test'}])assert.equal(await observe(pool,e),false);assert.equal(await count('event'),5)});
 await check('concurrent delivery serializes and respects 15 seconds',async()=>{const all=await Promise.all(Array.from({length:4},()=>deliverOne(pool,send)));assert.equal(all.filter(Boolean).length,1);assert.equal(deliveries.length,1);assert.equal(await deliverOne(pool,send),false)});
 await q("UPDATE iattom_admin_push.delivery SET sent_at=now()-interval '16 seconds' WHERE status='sent'");
 await check('temporary failure persists retry schedule',async()=>{assert.equal(await deliverOne(pool,async()=>{throw Error('simulated network failure')}),true);const r=(await q("SELECT attempts,next_at>now() AS delayed FROM iattom_admin_push.delivery WHERE status='pending' AND attempts=1")).rows;assert.equal(r.length,1);assert.equal(r[0].delayed,true)});
 await check('device expiration stops future sends',async()=>{assert.equal(await deliverOne(pool,async()=>{throw Object.assign(Error('gone'),{statusCode:410})}),true);assert.equal((await q('SELECT enabled FROM iattom_admin_push.device')).rows[0].enabled,false);assert.equal(await deliverOne(pool,send),false)});
 await check('cursor advances only after complete poll',async()=>{await assert.rejects(pollWindow({pool,source:'stripe',read:async function*(){yield null;throw Error('simulated provider failure')}}));assert.equal(await count('cursor'),0);await pollWindow({pool,source:'stripe',read:async function*(){yield stripe('video_pack','cs_video')}});assert.equal(await count('cursor'),1)});
 await check('disabled switch blocks sending and new writes',async()=>{await q('UPDATE iattom_admin_push.settings SET enabled=false');await enroll(pool,'user_admin_fixture',sub);assert.equal(await observe(pool,stripe('credit_pack','cs_paused')),false);assert.equal(await deliverOne(pool,send),false)});
 await check('data survives fresh independent DB connection',async()=>{const c=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:8000});await c.connect();try{const r=await c.query('SELECT count(*)::int AS n FROM '+schema+'.event');assert.equal(r.rows[0].n,6)}finally{await c.end()}});
 } finally { await raw.end() }
}
run().then(()=>{result={ok:true,lab:true,db:'PostgreSQL',providerMode:'simulated',passed:tests.length,tests};console.log('LAB_VALIDATION_OK',tests.length)}).catch(e=>{result={ok:false,lab:true,db:'PostgreSQL',providerMode:'simulated',passed:tests.length,tests,errorCode:e.code||e.name};console.error('LAB_VALIDATION_FAILED',tests.length,e.code||e.name,e.message?.slice(0,350))});
