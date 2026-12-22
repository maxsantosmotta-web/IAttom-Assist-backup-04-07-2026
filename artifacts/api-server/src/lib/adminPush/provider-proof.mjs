// Read-only provenance guard. All getters MUST be authenticated official clients on the server.
const ID=/^user_[A-Za-z0-9]+$/;
const PLANS=new Set(['pro','business','agency']);
const GUEST_PRICE=new Set(['price_1TunJ2AYtu5nLhAZPd1Ai0hD','price_1TunQhAYtu5nLhAZu5QXWW31','price_1TunTDAYtu5nLhAZDfzTn8Cm']);
const canonical='https://www.iattomassist.com.br';
const positiveIntegerString=x=>typeof x==='string'&&/^[1-9][0-9]*$/.test(x);
export async function proveStripeEvent(event,stripe){
 const o=event?.data?.object;
 if(event?.livemode!==true||o?.livemode!==true)return false;
 if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)){
  if(o.mode!=='payment'||o.status!=='complete'||o.payment_status!=='paid'||o.currency!=='brl')return false;
  const m=o.metadata??{};
  if(!ID.test(m.clerkUserId??'')||m.clerkUserId!==o.client_reference_id||!m.packId)return false;
  let u;try{u=new URL(o.success_url)}catch{return false}
  if(u.origin!==canonical||u.pathname!=='/dashboard/billing')return false;
  if(m.type==='credit_pack')return m.targetBalance==='general_extra'&&positiveIntegerString(m.amount)&&u.searchParams.get('payment')==='credits_success';
  if(m.type==='creative_pack')return m.targetBalance==='creative_extra'&&positiveIntegerString(m.amount)&&u.searchParams.get('payment')==='credits_success';
  if(m.type==='video_pack')return positiveIntegerString(m.videos)&&u.searchParams.get('payment')==='video_success';
  return false;
 }
 if(['invoice.paid','invoice.payment_succeeded'].includes(event.type)&&o.status==='paid'&&o.billing_reason==='subscription_create'&&o.currency==='brl'&&o.amount_paid>0){
  const id=o.parent?.subscription_details?.subscription??o.subscription;
  const subscriptionId=typeof id==='string'?id:id?.id;
  if(!subscriptionId)return false;
  const sub=await stripe.subscriptions.retrieve(subscriptionId,{expand:['items.data.price.product']});
  if(sub.id!==subscriptionId||sub.livemode!==true||sub.items?.data?.length!==1)return false;
  const price=sub.items.data[0]?.price;
  if(!price||price.livemode!==true||price.currency!=='brl'||price.type!=='recurring'||price.unit_amount<=0)return false;
  // The guest checkout catalog has three explicit price IDs. Other subscriptions
  // must carry the application's server metadata and product plan.
  if(GUEST_PRICE.has(price.id))return true;
  const metadata=sub.metadata??{},product=price.product;
  return ID.test(metadata.clerkUserId??'')&&PLANS.has(metadata.planKey)&&typeof product==='object'&&product?.livemode===true&&product.metadata?.plan===metadata.planKey;
 }
 return false;
}

const PACKAGE='com.iattomassist.app';
const base='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'+PACKAGE;
const enc=encodeURIComponent;
export function buildGoogleOrderVerifier(get){
 return async function verifyOrder(row){
  if(!row?.order_id||!row.purchase_token||!row.product_id||!['one_time','subscription'].includes(row.product_type))return null;
  const order=await get(base+'/orders/'+enc(row.order_id));
  if(order?.orderId!==row.order_id||order.purchaseToken!==row.purchase_token||order.state!=='PROCESSED'||order.orderHistory?.refundEvent||order.orderHistory?.cancellationEvent||order.orderHistory?.partialRefundEvents?.length)return null;
  const line=order.lineItems?.find(x=>x.productId===row.product_id);
  if(!line)return null;
  if(row.product_type==='one_time'){
   const purchase=await get(base+'/purchases/products/'+enc(row.product_id)+'/tokens/'+enc(row.purchase_token));
   // Google returns purchaseType only for nonstandard purchases, including test, promo, rewarded.
   if(purchase?.purchaseState!==0||purchase.orderId!==row.order_id||purchase.purchaseType!==undefined||purchase.productId&&purchase.productId!==row.product_id||purchase.purchaseToken&&purchase.purchaseToken!==row.purchase_token)return null;
   return {order,evidence:{production:true}};
  }
  const purchase=await get(base+'/purchases/subscriptionsv2/tokens/'+enc(row.purchase_token));
  if(!purchase||purchase.testPurchase!==undefined||purchase.linkedPurchaseToken||purchase.subscriptionState!=='SUBSCRIPTION_STATE_ACTIVE')return null;
  const item=purchase.lineItems?.find(x=>x.productId===row.product_id&&x.offerDetails?.basePlanId===row.base_plan_id);
  if(item?.latestSuccessfulOrderId!==row.order_id||line.subscriptionDetails?.basePlanId!==row.base_plan_id)return null;
  // Strict first-period evidence: original subscription grant equals the order-funded period start.
  // Renewals, replacement, trial conversion and ambiguous cases fail closed.
  const start=Date.parse(purchase.startTime),period=Date.parse(line.subscriptionDetails?.servicePeriodStartTime);
  if(!Number.isFinite(start)||!Number.isFinite(period)||start!==period)return null;
  return {order,evidence:{production:true,firstPaidOrder:true}};
 }
}
