import test from 'node:test';
import assert from 'node:assert/strict';
import {pollWindow,stripeReader} from './observer.mjs';
const activated=new Date('2026-12-22T14:00:00Z');
function fake(disabled=false){let statements=[];return{statements,query:async(q,args)=>{statements.push({q,args});return{rows:q.includes('SELECT enabled,activated_at')?[{enabled:!disabled,activated_at:activated}]:[]}}}}
test('pausa global não consulta provedores nem avança cursor',async()=>{
  const pool=fake(true);let reads=0;
  assert.equal(await pollWindow({pool,source:'stripe',now:activated.getTime()+120000,read:async function*(){reads++}}),0);
  assert.equal(reads,0);assert.equal(pool.statements.length,1);
});
test('cursor só avança depois de leitura concluída',async()=>{
  const pool=fake();
  await assert.rejects(pollWindow({pool,source:'stripe',now:activated.getTime()+120000,read:async function*(){yield null;throw Error('interrupted')}}));
  assert(!pool.statements.some(x=>x.q.includes('INSERT INTO iattom_admin_push.cursor')));
  await pollWindow({pool,source:'stripe',now:activated.getTime()+120000,read:async function*(){yield null}});
  assert(pool.statements.some(x=>x.q.includes('INSERT INTO iattom_admin_push.cursor')));
});
test('Stripe leitor pede somente eventos autorizados, com janela limitada',async()=>{
  let filter;const read=stripeReader({events:{list:args=>{filter=args;return (async function*(){})()}}});
  for await(const _ of read(activated,new Date(activated.getTime()+120000))){}
  assert(filter.types.includes('checkout.session.async_payment_succeeded'));assert(filter.types.includes('invoice.payment_succeeded'));
  assert.equal(filter.created.gte,activated.getTime()/1000);
});
