import {stripeEvent,clerkRegistration,googlePlayEvent} from './provider-events.mjs';
import {observe} from './queue.mjs';
import {proveStripeEvent} from './provider-proof.mjs';
const OWNER='maxsantosmotta@gmail.com';
const MINUTE=60000;
const TYPES=['checkout.session.completed','checkout.session.async_payment_succeeded','invoice.payment_succeeded','invoice.paid'];
// Workers are called outside the payment and registration path, with official
// clients injected on the server. No call to customer/provider write endpoints.
export async function pollWindow({pool,source,read,now=Date.now()}) {
  const config=(await pool.query('SELECT enabled,activated_at FROM iattom_admin_push.settings WHERE singleton=true')).rows[0];
  if(config?.enabled!==true)return 0;
  const activation=new Date(config.activated_at).getTime();
  const last=(await pool.query('SELECT through_at FROM iattom_admin_push.cursor WHERE source=$1',[source])).rows[0]?.through_at;
  const previous=last?new Date(last).getTime():activation;
  const end=Math.min(now-MINUTE,previous+60*MINUTE);
  if(end<=previous)return 0;
  const start=Math.max(activation,previous-5*MINUTE);
  let count=0;
  for await(const event of read(new Date(start),new Date(end))){
    if(event){await observe(pool,event);count++;}
  }
  // Only advance when the full bounded batch was read/queued without an error.
  await pool.query(`INSERT INTO iattom_admin_push.cursor(source,through_at) VALUES($1,$2)
    ON CONFLICT(source) DO UPDATE SET through_at=GREATEST(iattom_admin_push.cursor.through_at,EXCLUDED.through_at)`,[source,new Date(end)]);
  return count;
}
export function stripeReader(stripe){
  return async function*(start,end){
    for await(const e of stripe.events.list({types:TYPES,created:{gte:Math.floor(start.getTime()/1000),lte:Math.floor(end.getTime()/1000)},limit:100})){
      if(await proveStripeEvent(e,stripe))yield stripeEvent(e);
    }
  }
}
export function clerkReader(pool,clerkClient){
  return async function*(start,end){
    let id=0;
    for(;;){
      const rows=(await pool.query(`SELECT id,clerk_id,email,registration_confirmed,role FROM users
        WHERE id>$1 AND registration_confirmed=true AND role<>'admin'
        AND updated_at >= $2 AND updated_at <= $3 ORDER BY id LIMIT 100`,[id,start,end])).rows;
      if(!rows.length)return;
      for(const row of rows){
        id=row.id;
        // Stub rows are not a verified registration; do not query Clerk with their IDs.
        if(!row.clerk_id.startsWith('user_'))continue;
        const user=await clerkClient.users.getUser(row.clerk_id);
        yield clerkRegistration(user,row,OWNER);
      }
    }
  }
}
export function googlePlayReader(pool,verifyOrder){
  return async function*(start,end){
    let id=0;
    for(;;){
      const rows=(await pool.query(`SELECT id,order_id,purchase_token,product_id,product_type,base_plan_id,entitlement_type,google_state
        FROM google_play_purchases WHERE id>$1 AND processed_at >= $2 AND processed_at <= $3
        AND order_id IS NOT NULL ORDER BY id LIMIT 100`,[id,start,end])).rows;
      if(!rows.length)return;
      for(const row of rows){
        id=row.id;
        // Contract: verifyOrder must use official GET calls, prove non-test
        // and first-paid order, or return null. No inferred payment.
        const checked=await verifyOrder(row);
        if(checked)yield googlePlayEvent(row,checked.order,checked.evidence);
      }
    }
  }
}
