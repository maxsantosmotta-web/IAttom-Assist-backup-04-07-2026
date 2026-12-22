import test from 'node:test';
import assert from 'node:assert/strict';
import {proveStripeEvent,buildGoogleOrderVerifier} from './provider-proof.mjs';
const row={order_id:'GPA.fixture',purchase_token:'fixture',product_id:'creditos_100',product_type:'one_time'};
const order={orderId:row.order_id,purchaseToken:row.purchase_token,state:'PROCESSED',lineItems:[{productId:row.product_id}]};
const purchase={purchaseState:0,orderId:row.order_id};
test('Google verifier: standard purchased order, rejects test and refund',async()=>{
 for(const p of [purchase,{...purchase,purchaseType:0},{...purchase,purchaseType:1},{...purchase,orderId:'other'}]){
  const out=await buildGoogleOrderVerifier(async url=>url.includes('/orders/')?order:p)(row);
  assert.equal(!!out,p===purchase);
 }
 const bad=await buildGoogleOrderVerifier(async()=>({...order,state:'REFUNDED'}))(row);assert.equal(bad,null)
});
test('Google subscription: initial period only, excludes test, replacement, renewal',async()=>{
 const r={...row,product_type:'subscription',product_id:'iattom_start',base_plan_id:'start-mensal'};
 const date='2026-12-22T12:01:00Z';
 const o={...order,lineItems:[{productId:r.product_id,subscriptionDetails:{basePlanId:r.base_plan_id,servicePeriodStartTime:date}}]};
 const p={subscriptionState:'SUBSCRIPTION_STATE_ACTIVE',startTime:date,lineItems:[{productId:r.product_id,offerDetails:{basePlanId:r.base_plan_id},latestSuccessfulOrderId:r.order_id}]};
 for(const x of [p,{...p,testPurchase:{}},{...p,linkedPurchaseToken:'old'},{...p,startTime:'2026-11-22T12:01:00Z'}]){
 const out=await buildGoogleOrderVerifier(async url=>url.includes('/orders/')?o:x)(r);assert.equal(!!out,x===p)}
});
const c={livemode:true,type:'checkout.session.completed',data:{object:{livemode:true,mode:'payment',status:'complete',payment_status:'paid',currency:'brl',client_reference_id:'user_fixture',success_url:'https://www.iattomassist.com.br/dashboard/billing?payment=credits_success',metadata:{clerkUserId:'user_fixture',packId:'credits_fixture',type:'credit_pack',targetBalance:'general_extra',amount:'300'}}}};
test('Stripe proven application checkout rejects unrelated metadata and URL',async()=>{
 assert.equal(await proveStripeEvent(c,{}),true);
 const o=c.data.object;
 for(const x of [{...o,success_url:'https://elsewhere.test/dashboard/billing?payment=credits_success'},{...o,client_reference_id:'other'},{...o,metadata:{...o.metadata,targetBalance:'wrong'}},{...o,payment_status:'unpaid'}])assert.equal(await proveStripeEvent({...c,data:{object:x}},{}),false)
});
test('Stripe paid subscription requires exact application product or approved guest price',async()=>{
 const e={livemode:true,type:'invoice.paid',data:{object:{livemode:true,status:'paid',billing_reason:'subscription_create',currency:'brl',amount_paid:1000,subscription:'sub_fixture'}}};
 const sub={id:'sub_fixture',livemode:true,metadata:{clerkUserId:'user_fixture',planKey:'pro'},items:{data:[{price:{id:'price_fixture',livemode:true,currency:'brl',type:'recurring',unit_amount:1000,product:{livemode:true,metadata:{plan:'pro'}}}}]}};
 const client=s=>({subscriptions:{retrieve:async()=>s}});
 assert.equal(await proveStripeEvent(e,client(sub)),true);
 assert.equal(await proveStripeEvent(e,client({...sub,metadata:{}})),false);
 assert.equal(await proveStripeEvent({...e,data:{object:{...e.data.object,billing_reason:'subscription_cycle'}}},client(sub)),false);
});
