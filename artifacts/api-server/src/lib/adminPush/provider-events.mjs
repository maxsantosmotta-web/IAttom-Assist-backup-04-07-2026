// SOMENTE para uso com clientes oficiais no servidor. Nunca expor normalizadores via HTTP.
export function stripeEvent(event) {
  const o = event?.data?.object;
  if (event?.livemode !== true || !o || o.livemode !== true || !Number.isFinite(event.created)) return null;
  const base = { source:'stripe', serverVerified:true, environment:'live', occurredAt:new Date(event.created*1000).toISOString(), id:o.id };
  if (['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)) {
    return {...base,type:'checkout',mode:o.mode,status:o.status,paymentStatus:o.payment_status,packageType:o.metadata?.type,amountMinor:o.amount_total,currency:o.currency?.toUpperCase()};
  }
  if (['invoice.payment_succeeded','invoice.paid'].includes(event.type)) {
    // Nas versões atuais o identificador da assinatura fica em parent.subscription_details.
    const sub = o.parent?.subscription_details?.subscription ?? o.subscription;
    return {...base,type:'invoice',status:o.status,billingReason:o.billing_reason,subscriptionId:typeof sub==='string'?sub:sub?.id,amountMinor:o.amount_paid,currency:o.currency?.toUpperCase()};
  }
  return null;
}
export function clerkRegistration(clerk, dbRow, ownerEmail) {
  const email = clerk?.emailAddresses?.find(e=>e.id===clerk.primaryEmailAddressId);
  if (!dbRow || dbRow.clerk_id!==clerk?.id || dbRow.registration_confirmed!==true ||
      email?.verification?.status!=='verified' || email.emailAddress?.toLowerCase()!==dbRow.email?.toLowerCase() ||
      !Number.isFinite(clerk.createdAt)) return null;
  return {source:'clerk',type:'registration',serverVerified:true,environment:'live',userId:clerk.id,
    owner: dbRow.role==='admin'||email.emailAddress.toLowerCase()===ownerEmail.toLowerCase(),
    emailVerified:true,occurredAt:new Date(clerk.createdAt).toISOString()};
}
const productKind={creditos_100:'credits',creditos_200:'credits',creditos_500:'credits',imagens_10:'images',imagens_20:'images',imagens_30:'images',videos_10:'videos',videos_20:'videos',videos_30:'videos'};
const subscriptionProducts=new Set(['iattom_start','iattom_start_anual','iattom_premium','iattom_premium_anual','iattom_pro','iattom_pro_anual']);
export function googlePlayEvent(ledger, order, evidence={}) {
  // Compra real, linha do livro já confirmada, mesmo token, produto e pedido.
  // evidence.production e firstPaidOrder só podem vir de verificações oficiais,
  // nunca de input do cliente ou de inferência pela mera vigência do plano.
  if (evidence.production!==true || !ledger?.order_id || !ledger.purchase_token ||
      order?.orderId!==ledger.order_id || order.purchaseToken!==ledger.purchase_token ||
      order.state!=='PROCESSED') return null;
  const line=order.lineItems?.find(x=>x.productId===ledger.product_id);
  if (!line) return null;
  const money=line.total;
  const units=Number(money?.units??0), nanos=Number(money?.nanos??0);
  // Somente BRL, valor em centavos exatos e positivo; nenhum teste/zero/desconto integral.
  if(money?.currencyCode!=='BRL'||!Number.isSafeInteger(units)||!Number.isInteger(nanos)||nanos<0||nanos>=1e9||nanos%1e7!==0||units<0)return null;
  const amountMinor=units*100+nanos/1e7;
  if(!Number.isSafeInteger(amountMinor)||amountMinor<=0)return null;
  const occurredAt=order.orderHistory?.processedEvent?.eventTime;
  if(!Number.isFinite(Date.parse(occurredAt)))return null;
  const base={source:'google_play',serverVerified:true,environment:'live',paymentConfirmed:true,orderId:order.orderId,amountMinor,currency:'BRL',occurredAt};
  if(ledger.product_type==='one_time' && ledger.google_state==='PURCHASED' && line.oneTimePurchaseDetails &&
     productKind[ledger.product_id]===ledger.entitlement_type) return {...base,type:'one_time',googleState:'PURCHASED',entitlementType:ledger.entitlement_type};
  if(ledger.product_type==='subscription'&&subscriptionProducts.has(ledger.product_id)&&line.subscriptionDetails&&
    line.subscriptionDetails.basePlanId===ledger.base_plan_id && evidence.firstPaidOrder===true&&
    !line.subscriptionDetails.offerPhaseDetails?.freeTrialDetails&&!line.subscriptionDetails.offerPhaseDetails?.prorationPeriodDetails)
    return {...base,type:'subscription',firstPaidOrder:true,subscriptionId:ledger.purchase_token};
  return null;
}
