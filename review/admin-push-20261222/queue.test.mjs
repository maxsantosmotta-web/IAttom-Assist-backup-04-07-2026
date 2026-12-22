import test from 'node:test';
import {createECDH} from 'node:crypto';
import assert from 'node:assert/strict';
import {validateSubscription,deviceId,observe,deliverOne} from './queue.mjs';
const key=createECDH('prime256v1').generateKeys().toString('base64url');
const sub={endpoint:'https://fcm.googleapis.com/fcm/send/fake',keys:{p256dh:key,auth:Buffer.alloc(16).toString('base64url')}};
test('inscrição aceita somente endpoint Google FCM e rejeita URL interna e chaves inválidas',()=>{
  assert.equal(validateSubscription(sub).endpoint,sub.endpoint);
  assert.equal(deviceId(sub).length,64);
  for(const endpoint of ['http://fcm.googleapis.com/fcm/send/fake','https://127.0.0.1/fcm/send/fake','https://fcm.googleapis.com.evil.test/fcm/send/fake','https://fcm.googleapis.com:444/fcm/send/fake','https://fcm.googleapis.com/fake','https://user@fcm.googleapis.com/fcm/send/fake'])assert.throws(()=>validateSubscription({...sub,endpoint}));
  assert.throws(()=>validateSubscription({...sub,keys:{...sub.keys,auth:'a'}}));
});
test('módulo desativado não faz gravação',async()=>{
  let queries=0;const pool={query:async()=>{queries++;return{rows:[]}}};
  assert.equal(await observe(pool,{}),false);assert.equal(queries,1);
});
const row={event_key:'a',device_id:'d',attempts:0,payload:{title:'x'},subscription:sub};
function fakePool(){const log=[];let released=false;return{log,get released(){return released},connect:async()=>({release:()=>{released=true},query:async(sql,args)=>{log.push({sql,args});return{rows:sql.includes('pg_try')?[{acquired:true}]:sql.includes('SELECT q.event_key')?[row]:[]}}})}}
test('envio bem sucedido grava sent e solta conexão',async()=>{
  const p=fakePool();let n=0;assert.equal(await deliverOne(p,async()=>{n++}),true);assert.equal(n,1);
  assert(p.log.some(x=>x.sql.includes("status='sent'")));assert(p.released);
});
test('falha temporária reagenda; endpoint expirado desativa apenas o aparelho',async()=>{
  const p=fakePool();await deliverOne(p,async()=>{throw Error('network')});assert(p.log.some(x=>x.sql.includes('next_at=now()+')));
  const x=fakePool();await deliverOne(x,async()=>{throw Object.assign(Error('gone'),{statusCode:410})});assert(x.log.some(q=>q.sql.includes('device SET enabled=false')));
});
