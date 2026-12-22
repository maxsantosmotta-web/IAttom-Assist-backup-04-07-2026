import { createServer } from 'node:http';
import { timingSafeEqual, randomUUID, ECDH } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { classify } from './events.mjs';

const scope = '/admin-alertas/';
const providers = new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','notify.windows.com']);
const assets = new Map([[scope,['index.html','text/html; charset=utf-8']],[scope+'app.js',['app.js','text/javascript; charset=utf-8']],[scope+'sw.js',['sw.js','text/javascript; charset=utf-8']],[scope+'style.css',['style.css','text/css; charset=utf-8']]]);
const kinds = ['signup','subscription','credit_pack','creative_pack','video_pack'];
const base = {serverVerified:true,environment:'live',amountMinor:100,currency:'BRL'};
export function sample(kind) {
  const id = randomUUID(), occurredAt = new Date().toISOString();
  const fields = kind === 'signup' ? {source:'clerk',type:'registration',userId:id,emailVerified:true} :
    kind === 'subscription' ? {source:'stripe',type:'invoice',status:'paid',billingReason:'subscription_create',subscriptionId:id,id} :
    {source:'stripe',type:'checkout',mode:'payment',status:'complete',paymentStatus:'paid',packageType:kind,id};
  const message = classify({...base,...fields,occurredAt},0);
  if (!message) throw new Error('Test event rejected');
  return {...message,title:'[TESTE] '+message.title,body:kind==='signup'?'Cadastro simulado — nenhum usuário real.':'Pagamento simulado — nenhuma cobrança real.',url:scope};
}

function validSubscription(sub) {
  try {
    if (!sub || typeof sub.endpoint !== 'string' || sub.endpoint.length > 4096) return false;
    const url = new URL(sub.endpoint);
    if (url.protocol !== 'https:' || !providers.has(url.hostname) || url.port || url.username || url.password || url.hash || url.pathname==='/') return false;
    const p = sub.keys?.p256dh, a = sub.keys?.auth;
    if (!/^[A-Za-z0-9_-]{87}$/.test(p ?? '') || !/^[A-Za-z0-9_-]{22}$/.test(a ?? '')) return false;
    const pub = Buffer.from(p,'base64url');
    if (pub.length!==65 || pub[0]!==4 || Buffer.from(a,'base64url').length!==16) return false;
    ECDH.convertKey(pub,'prime256v1',undefined,undefined,'uncompressed');
    return true;
  } catch { return false; }
}
async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new Error('invalid type');
  const chunks=[]; let length=0;
  for await (const chunk of req) { length+=chunk.length; if(length>8192) throw new Error('too large'); chunks.push(chunk); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function equal(a,b) {
  if (typeof a!=='string') return false;
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length && timingSafeEqual(x,y);
}
export function createLab({token, origin, publicKey, send, clock=Date.now, sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}) {
  if (!token || token.length < 24 || !origin || !publicKey || typeof send !== 'function') throw new Error('Missing lab settings');
  let subscriber=null, lastSent=0, total=0, activeSend=false;
  const expiry=clock()+6*60*60*1000;
  return createServer(async (req,res)=>{
    const reply=(status,value,type='application/json; charset=utf-8')=>{
      res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",'Permissions-Policy':'camera=(), microphone=(), geolocation=()'});
      res.end(type.startsWith('application/json')?JSON.stringify(value):value);
    };
    let path;
    try { path=new URL(req.url,'https://lab.invalid').pathname; } catch { return reply(400,{error:'Endereço inválido'}); }
    if(req.method==='GET' && (path==='/' || path===scope.slice(0,-1))) {
      res.writeHead(302,{'Location':scope,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
      return res.end();
    }
    if(req.method==='GET' && path==='/health') return reply(200,{ok:true,lab:true});
    if(clock()>=expiry) { subscriber=null; return reply(410,{error:'Sessão de teste encerrada.'}); }
    if(req.method==='GET' && assets.has(path)) {
      const [name,type]=assets.get(path);
      try { return reply(200,await readFile(new URL('./public/'+name,import.meta.url)),type); } catch { return reply(500,{error:'Arquivo indisponível'}); }
    }
    if(req.method!=='POST' || !['config','subscribe','send','revoke'].some(s=>path===scope+'api/'+s)) return reply(404,{error:'Rota inexistente'});
    if(req.headers.origin!==origin || !equal(req.headers.authorization,'Bearer '+token)) return reply(403,{error:'Acesso negado'});
    let data; try { data=await body(req); } catch { return reply(400,{error:'Solicitação inválida'}); }
    if(!data || typeof data!=='object' || Array.isArray(data)) return reply(400,{error:'Solicitação inválida'});
    if(path===scope+'api/config') return reply(200,{publicKey});
    if(path===scope+'api/subscribe') {
      if (!validSubscription(data.subscription)) return reply(400,{error:'Inscrição inválida'});
      if(activeSend) return reply(409,{error:'Envio em andamento'});
      subscriber={endpoint:data.subscription.endpoint,keys:{p256dh:data.subscription.keys.p256dh,auth:data.subscription.keys.auth}};
      return reply(200,{active:true});
    }
    if(path===scope+'api/revoke') { if(activeSend) return reply(409,{error:'Envio em andamento'}); subscriber=null; return reply(200,{active:false}); }
    if(!subscriber) return reply(409,{error:'Ative o celular primeiro'});
    if(!kinds.includes(data.kind)) return reply(400,{error:'Tipo de teste inválido'});
    if(activeSend || total>=20 || (total && clock()-lastSent<2500)) return reply(429,{error:'Aguarde antes de repetir o teste'});
    activeSend=true; lastSent=clock(); total++;
    try {
      if(data.delay === true) await sleep(12000);
      if(clock()>=expiry) { subscriber=null; return reply(410,{error:'Sessão de teste encerrada.'}); }
      await send(subscriber,JSON.stringify(sample(data.kind)));
      return reply(200,{accepted:true,kind:data.kind});
    } catch(e) {
      if([404,410].includes(e?.statusCode)) subscriber=null;
      return reply(502,{error:'Serviço push não aceitou o envio'});
    } finally { activeSend=false; }
  });
}
