import {createHash,ECDH} from 'node:crypto';
import {classify} from './events.mjs';

// Restrição de endpoints para evitar SSRF: apenas serviços push conhecidos, HTTPS, 443.
export function validateSubscription(input) {
  if(!input||typeof input.endpoint!=='string'||input.endpoint.length>2048)throw Error('invalid_subscription');
  let u;try{u=new URL(input.endpoint)}catch{throw Error('invalid_subscription')}
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.hostname!=='fcm.googleapis.com'||!u.pathname.startsWith('/fcm/send/'))throw Error('invalid_endpoint');
  const keys=input.keys;
  function b64(value,size){return typeof value==='string'&&/^[A-Za-z0-9_-]+$/.test(value)&&Buffer.from(value,'base64url').length===size&&Buffer.from(value,'base64url').toString('base64url')===value}
  if(!b64(keys?.p256dh,65)||Buffer.from(keys.p256dh,'base64url')[0]!==4||!b64(keys?.auth,16))throw Error('invalid_keys');
  try{ECDH.convertKey(Buffer.from(keys.p256dh,'base64url'),'prime256v1',undefined,undefined,'uncompressed')}catch{throw Error('invalid_keys')}
  return {endpoint:u.href,expirationTime:null,keys:{p256dh:keys.p256dh,auth:keys.auth}};
}
export const deviceId=sub=>createHash('sha256').update(sub.endpoint).digest('hex');
export async function enroll(pool, ownerClerkId, input) {
  const sub=validateSubscription(input);
  const id=deviceId(sub);
  const result=await pool.query(`INSERT INTO iattom_admin_push.device(device_id,owner_clerk_id,subscription) VALUES($1,$2,$3)
    ON CONFLICT(device_id) DO UPDATE SET subscription=EXCLUDED.subscription,enabled=true,updated_at=now()
    WHERE iattom_admin_push.device.owner_clerk_id=EXCLUDED.owner_clerk_id`,[id,ownerClerkId,JSON.stringify(sub)]);
  if(result.rowCount!==1)throw Error('device_owner_mismatch');
  return id;
}
export async function observe(pool, normalized) {
  // No-op while feature disabled. The only write is to the isolated schema.
  const cfg=(await pool.query('SELECT activated_at FROM iattom_admin_push.settings WHERE singleton=true AND enabled=true')).rows[0];
  if(!cfg)return false;
  const msg=classify(normalized,new Date(cfg.activated_at).getTime());
  if(!msg)return false;
  const r=await pool.query(`WITH fresh AS (
    INSERT INTO iattom_admin_push.event(event_key,kind,payload)
    SELECT $1,$2,$3::jsonb WHERE EXISTS(SELECT 1 FROM iattom_admin_push.settings WHERE singleton=true AND enabled=true)
    ON CONFLICT DO NOTHING RETURNING event_key
  ) INSERT INTO iattom_admin_push.delivery(event_key,device_id)
    SELECT fresh.event_key,d.device_id FROM fresh CROSS JOIN iattom_admin_push.device d WHERE d.enabled=true
    ON CONFLICT DO NOTHING`,[msg.key,msg.kind,JSON.stringify(msg)]);
  return r.rowCount>0;
}
export async function deliverOne(pool, send) {
  // Serialize delivery (one at a time across replicas). Hold lock bounded by send timeout.
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const lock=(await client.query("SELECT pg_try_advisory_xact_lock(198462771) AS acquired")).rows[0]?.acquired;
    if(!lock){await client.query('ROLLBACK');return false}
    const r=await client.query(`SELECT q.event_key,q.device_id,q.attempts,e.payload,d.subscription
      FROM iattom_admin_push.delivery q JOIN iattom_admin_push.event e USING(event_key)
      JOIN iattom_admin_push.device d USING(device_id)
      WHERE q.status='pending' AND q.next_at<=now() AND d.enabled=true
      AND EXISTS(SELECT 1 FROM iattom_admin_push.settings WHERE singleton=true AND enabled=true)
      AND NOT EXISTS(SELECT 1 FROM iattom_admin_push.delivery WHERE sent_at>now()-interval '15 seconds')
      ORDER BY q.next_at,q.event_key LIMIT 1 FOR UPDATE OF q SKIP LOCKED`);
    const row=r.rows[0];
    if(!row){await client.query('COMMIT');return false}
    const args=[row.event_key,row.device_id];
    try{
      await send(validateSubscription(row.subscription),JSON.stringify(row.payload));
      await client.query("UPDATE iattom_admin_push.delivery SET status='sent',sent_at=now(),attempts=attempts+1 WHERE event_key=$1 AND device_id=$2",args);
    }catch(err){
      const status=Number(err?.statusCode);
      if(status===404||status===410){
        await client.query("UPDATE iattom_admin_push.device SET enabled=false WHERE device_id=$1",[row.device_id]);
        await client.query("UPDATE iattom_admin_push.delivery SET status='expired' WHERE device_id=$1 AND status='pending'",[row.device_id]);
      }else if(row.attempts>=5||[400,401,403,413].includes(status)){
        await client.query("UPDATE iattom_admin_push.delivery SET status='failed',attempts=attempts+1 WHERE event_key=$1 AND device_id=$2",args);
      }else{
        await client.query("UPDATE iattom_admin_push.delivery SET attempts=attempts+1,next_at=now()+($3 * interval '1 second') WHERE event_key=$1 AND device_id=$2",[...args,Math.min(3600,60*2**row.attempts)]);
      }
    }
    await client.query('COMMIT');return true;
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}
  finally{client.release()}
}
