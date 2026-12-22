import test from 'node:test';
import assert from 'node:assert/strict';
import {stripeEvent,clerkRegistration,googlePlayEvent} from './provider-events.mjs';
import {classify} from './events.mjs';
const activation=Date.parse('2026-12-22T14:00:00Z');
const when='2026-12-22T15:00:00Z';
const event={livemode:true,created:Date.parse(when)/1000,type:'checkout.session.completed',data:{object:{id:'cs_live_1',livemode:true,mode:'payment',status:'complete',payment_status:'paid',amount_total:1000,currency:'brl',metadata:{type:'credit_pack'}}}};
test('Stripe normaliza pagamento confirmado e rejects checkout pendente, test mode, zero',()=>{
  assert.equal(classify(stripeEvent(event),activation).kind,'credit_pack');
  assert.equal(classify(stripeEvent({...event,livemode:false}),activation),null);
  for(const patch of [{payment_status:'unpaid'},{amount_total:0},{livemode:false},{status:'open'},{metadata:{type:'other'}}])
    assert.equal(classify(stripeEvent({...event,data:{object:{...event.data.object,...patch}}}),activation),null);
});
test('Stripe aceita pagamento assíncrono, deduplica checkout e reconhece invoice nova sem renovação',()=>{
  const msg=classify(stripeEvent(event),activation);
  assert.equal(classify(stripeEvent({...event,type:'checkout.session.async_payment_succeeded'}),activation).key,msg.key);
  const invoice={...event,type:'invoice.payment_succeeded',data:{object:{id:'in_1',livemode:true,status:'paid',amount_paid:5000,currency:'brl',billing_reason:'subscription_create',parent:{subscription_details:{subscription:'sub_1'}}}}};
  assert.equal(classify(stripeEvent(invoice),activation).kind,'subscription');
  invoice.data.object.billing_reason='subscription_cycle';
  assert.equal(classify(stripeEvent(invoice),activation),null);
});
const clerk={id:'user1',createdAt:Date.parse(when),primaryEmailAddressId:'primary',emailAddresses:[{id:'primary',emailAddress:'test@example.test',verification:{status:'verified'}}]};
const db={clerk_id:'user1',email:'test@example.test',registration_confirmed:true,role:'user'};
test('Clerk exige cadastro confirmado, usuário e email vinculados, verificação e exclui admin',()=>{
  assert.equal(classify(clerkRegistration(clerk,db,'owner@example.test'),activation).kind,'signup');
  for(const row of [{...db,registration_confirmed:false},{...db,clerk_id:'other'},{...db,email:'other@example.test'},{...db,role:'admin'}])
    assert.equal(classify(clerkRegistration(clerk,row,'owner@example.test'),activation),null);
  assert.equal(classify(clerkRegistration(clerk,db,'test@example.test'),activation),null);
});
const ledger={order_id:'GPA.fake',purchase_token:'test-token',product_id:'imagens_10',product_type:'one_time',entitlement_type:'images',google_state:'PURCHASED'};
const order={orderId:ledger.order_id,purchaseToken:ledger.purchase_token,state:'PROCESSED',orderHistory:{processedEvent:{eventTime:when}},lineItems:[{productId:'imagens_10',oneTimePurchaseDetails:{quantity:1},total:{currencyCode:'BRL',units:'9',nanos:900000000}}]};
test('Google Play compara pedido, token, produto e dinheiro e exige prova live',()=>{
  const ev=googlePlayEvent(ledger,order,{production:true});
  assert.equal(ev.amountMinor,990);assert.equal(classify(ev,activation).kind,'creative_pack');
  for(const p of [{state:'PENDING'},{state:'REFUNDED'},{purchaseToken:'other'},{orderId:'other'},{lineItems:[]}])
    assert.equal(googlePlayEvent(ledger,{...order,...p},{production:true}),null);
  assert.equal(googlePlayEvent(ledger,order),null);
});
test('Google Play não confunde assinatura vigente, grátis ou renovação com nova contratação',()=>{
  const l={...ledger,product_id:'iattom_start',product_type:'subscription',base_plan_id:'start-mensal'};
  const line={productId:l.product_id,subscriptionDetails:{basePlanId:l.base_plan_id},total:{currencyCode:'BRL',units:'29',nanos:900000000}};
  const o={...order,lineItems:[line]};
  assert.equal(googlePlayEvent(l,o,{production:true}),null);
  assert.equal(classify(googlePlayEvent(l,o,{production:true,firstPaidOrder:true}),activation).kind,'subscription');
  assert.equal(googlePlayEvent(l,{...o,lineItems:[{...line,total:{currencyCode:'BRL',units:'0'}}]},{production:true,firstPaidOrder:true}),null);
});
