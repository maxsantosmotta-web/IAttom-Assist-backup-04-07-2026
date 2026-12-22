import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { classify, createDryRunObserver } from './events.mjs';
const activationTime = Date.parse('2026-12-22T14:00:00Z');
const base = { serverVerified: true, environment:'live', occurredAt:'2026-12-22T15:00:00Z' };
const registration = { ...base, source:'clerk', type:'registration', emailVerified:true,userId:'test-reg-1' };
const subscription = { ...base, source:'stripe', type:'invoice', id:'test-invoice', subscriptionId:'test-sub', status:'paid', billingReason:'subscription_create', amountMinor:1000,currency:'BRL' };
const pack = { ...base, source:'stripe', type:'checkout', mode:'payment', id:'test-checkout', status:'complete', paymentStatus:'paid', amountMinor:500,currency:'BRL' };
test('cinco títulos comerciais corretos e distintos', () => {
  const events = [registration,subscription,{...pack,packageType:'credit_pack'},{...pack,id:'test-img',packageType:'creative_pack'},{...pack,id:'test-video',packageType:'video_pack'}];
  assert.deepEqual(events.map(e=>classify(e,activationTime).title),['IAttom Assist • Novo usuário cadastrado','IAttom Assist • Nova assinatura contratada','IAttom Assist • Pacote de crédito','IAttom Assist • Pacote de criativo','IAttom Assist • Pacote de vídeo com efeito']);
  assert.equal(new Set(events.map(e=>classify(e,activationTime).key)).size,5);
});
test('Google Play: somente compra validada com pagamento confirmado',()=>{
  const play={...base,source:'google_play',type:'one_time',googleState:'PURCHASED',paymentConfirmed:true,orderId:'test-play',amountMinor:500,currency:'BRL'};
  for (const [entitlementType,kind] of [['credits','credit_pack'],['images','creative_pack'],['videos','video_pack']]) assert.equal(classify({...play,entitlementType},activationTime).kind,kind);
  assert.equal(classify({...play,entitlementType:'images',paymentConfirmed:false},activationTime),null);
  assert.equal(classify({...play,entitlementType:'images',googleState:'PENDING'},activationTime),null);
});
test('renovação, gratuito, checkout aberto, histórico, teste, administrador e fonte não comprovada não geram aviso',()=>{
  const rejected=[{...subscription,billingReason:'subscription_cycle'},{...subscription,amountMinor:0},{...pack,packageType:'credit_pack',paymentStatus:'unpaid'},{...pack,packageType:'other'},{...registration,emailVerified:false},{...registration,owner:true},{...registration,environment:'test'},{...registration,serverVerified:false},{...registration,occurredAt:'2026-12-21T00:00:00Z'}];
  for (const e of rejected) assert.equal(classify(e,activationTime),null);
});
test('evento repetido e duas faturas da mesma contratação não geram dois avisos', async()=>{
  const queue=[];const observe=createDryRunObserver({activationTime,enqueue:async e=>queue.push(e)});
  assert.equal(await observe(registration),true);assert.equal(await observe(registration),false);
  assert.equal(await observe(subscription),true);assert.equal(await observe({...subscription,id:'retry-invoice'}),false);
  assert.equal(queue.length,2);
});
test('falha do serviço de alerta pode ser repetida sem alterar o evento comercial',async()=>{
  let tries=0;const original=Object.freeze({...subscription});const observe=createDryRunObserver({activationTime,enqueue:async()=>{if(++tries===1)throw Error('offline');}});
  await assert.rejects(observe(original),/offline/);
  assert.equal(await observe(original),true);assert.equal(tries,2);assert.deepEqual(original,subscription);
});
test('service worker recebe push em simulação, coalesce por tag e não interfere no cache',async()=>{
  const handlers=new Map();let payload;const opened=[];
  const self={addEventListener:(name,fn)=>handlers.set(name,fn),registration:{showNotification:async(title,opts)=>{payload={title,...opts};}},location:{origin:'https://www.iattomassist.com.br'},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(await readFile(new URL('./public/sw.js',import.meta.url),'utf8'),{self,URL});
  assert.deepEqual([...handlers.keys()],['install','activate','push','notificationclick']);
  const raw=classify(registration,activationTime); const event={...raw,title:'[TESTE] '+raw.title};let pending;
  handlers.get('push')({data:{json:()=>raw},waitUntil:p=>{pending=p;}}); assert.equal(payload,undefined);
  handlers.get('push')({data:{json:()=>event},waitUntil:p=>{pending=p;}});await pending;
  assert.equal(payload.tag,event.tag);assert.equal(payload.title,event.title);
  handlers.get('notificationclick')({notification:{close(){}},waitUntil:p=>{pending=p;}});await pending;
  assert.deepEqual(opened,['https://www.iattomassist.com.br/admin-alertas/']);
});
test('Google Play: nova assinatura somente com primeiro pedido pago comprovado', () => {
  const p = {...base,source:'google_play',type:'subscription',orderId:'fake-order',subscriptionId:'fake-sub',paymentConfirmed:true,firstPaidOrder:true,amountMinor:1000,currency:'BRL'};
  assert.equal(classify(p,activationTime).kind,'subscription');
  assert.equal(classify({...p,firstPaidOrder:false},activationTime),null);
  assert.equal(classify({...p,amountMinor:0},activationTime),null);
});
