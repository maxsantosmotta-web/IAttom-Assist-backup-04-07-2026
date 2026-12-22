import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { createLab } from './server.mjs';

test('isolamento HTTP, cinco tipos, autorização, validação, limite, revogação e expiração',async t=>{
  const TOKEN='somente-teste-token-com-mais-de-24-caracteres';
  const ORIGIN='https://laboratorio.invalid';
  const sent=[]; let now=Date.now(), fail=false, waited=0;
  const server=createLab({token:TOKEN,origin:ORIGIN,publicKey:'mock-key',clock:()=>now,sleep:async ms=>{waited=ms;},send:async(sub,payload)=>{if(fail)throw Object.assign(new Error('expired'),{statusCode:410});sent.push({sub,payload:JSON.parse(payload)});}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const root='http://127.0.0.1:'+server.address().port;
  const request=async (action,data={},headers={})=>{
    const res=await fetch(root+'/admin-alertas/api/'+action,{method:'POST',headers:{'Content-Type':'application/json',Origin:ORIGIN,Authorization:'Bearer '+TOKEN,...headers},body:JSON.stringify(data)});
    return {status:res.status,body:await res.json()};
  };
  await t.test('rotas isoladas e cache desativado',async()=>{
    assert.equal((await fetch(root+'/health')).status,200);
    assert.equal((await fetch(root+'/sw.js')).status,404);
    const worker=await fetch(root+'/admin-alertas/sw.js');
    assert.equal(worker.status,200);assert.equal(worker.headers.get('cache-control'),'no-store');assert.equal(worker.headers.get('service-worker-allowed'),null);
    assert.match(await worker.text(),/\[TESTE\]/);
    assert.equal((await fetch(root+'/admin-alertas/')).status,200);
    for(const path of ['/','/admin-alertas','/admin-alertas/?utm_source=chatgpt','/admin-alertas?utm_source=chatgpt']){
      const result=await fetch(root+path);
      assert.equal(result.status,200);
      assert.match(await result.text(),/Teste de notificações/);
    }
    assert.equal((await fetch(root+'/admin-alertas/app.js?v=2')).status,200);
  });
  await t.test('bloqueia sem código ou origem correta',async()=>{
    assert.equal((await request('config',{}, {Authorization:'Bearer errada'})).status,403);
    assert.equal((await request('subscribe',{}, {Origin:'https://forged.invalid'})).status,403);
    assert.equal((await request('config')).body.publicKey,'mock-key');
  });
  await t.test('rejeita endpoint não autorizado e envio sem dispositivo',async()=>{
    const invalid={endpoint:'https://127.0.0.1/private',keys:{p256dh:'x',auth:'y'}};
    assert.equal((await request('subscribe',{subscription:invalid})).status,400);
    assert.equal((await request('send',{kind:'signup'})).status,409);
    assert.equal(sent.length,0);
  });
  const ec=createECDH('prime256v1');ec.generateKeys();
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/test',keys:{p256dh:ec.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
  await t.test('inscrição rejeita chaves inválidas; aceita inscrição válida',async()=>{
    assert.equal((await request('subscribe',{subscription:{...sub,keys:{...sub.keys,p256dh:'A'.repeat(87)}}})).status,400);
    assert.equal((await request('subscribe',{subscription:{...sub,endpoint:'https://fcm.googleapis.com.evil.example/push'}})).status,400);
    assert.equal((await request('subscribe',{subscription:sub})).status,200);
  });
  await t.test('cinco alertas claramente simulados e nomenclatura exata',async()=>{
    const specs=[['signup','Novo usuário cadastrado'],['subscription','Nova assinatura contratada'],['credit_pack','Pacote de crédito'],['creative_pack','Pacote de criativo'],['video_pack','Pacote de vídeo com efeito']];
    for(const [kind,label] of specs){
      now+=3000;
      assert.equal((await request('send',{kind,delay:kind==='signup'})).status,200);
      const p=sent.at(-1).payload;
      assert.equal(p.title,'[TESTE] IAttom Assist • '+label);
      assert.match(p.body,/simulado/); assert.equal(p.url,'/admin-alertas/');
    }
    assert.equal(sent.length,5);assert.equal(waited,12000);
    assert.equal((await request('send',{kind:'unknown'})).status,400);
    assert.equal((await request('send',{kind:'signup'})).status,429);
  });
  await t.test('revoga dispositivo e trata inscrição expirada pelo provedor',async()=>{
    assert.equal((await request('revoke')).status,200);
    assert.equal((await request('send',{kind:'signup'})).status,409);
    assert.equal((await request('subscribe',{subscription:sub})).status,200);
    now+=3000;fail=true;
    assert.equal((await request('send',{kind:'signup'})).status,502);
    assert.equal((await request('send',{kind:'signup'})).status,409);
  });
  await t.test('limite de tempo',async()=>{
    now+=7*60*60*1000;
    assert.equal((await request('config')).status,410);
  });
});
