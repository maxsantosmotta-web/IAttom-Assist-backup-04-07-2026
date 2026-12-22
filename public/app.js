const $=s=>document.querySelector(s);
const status=$('#status');
let device=null;
function report(message){status.textContent=message;}
function keyBytes(key){const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4));return Uint8Array.from(raw,x=>x.charCodeAt(0));}
async function api(action,data={}){const res=await fetch('./api/'+action,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+$('#code').value.trim()},body:JSON.stringify(data),cache:'no-store'});const result=await res.json();if(!res.ok)throw new Error(result.error||'Falha no teste');return result;}
async function perform(button,action){button.disabled=true;try{await action();}catch(e){report(e.message||'Não foi possível concluir.');}finally{button.disabled=false;}}
$('#activate').onclick=()=>perform($('#activate'),async()=>{
  if(!isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))throw new Error('Web Push indisponível neste navegador.');
  if(!$('#code').value.trim())throw new Error('Informe o código privado.');
  if(await Notification.requestPermission()!=='granted')throw new Error('Permissão não concedida.');
  const config=await api('config');
  const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./'});
  const worker=reg.installing||reg.waiting||reg.active;
  if(!worker)throw new Error('Serviço de notificações indisponível.');
  if(worker.state!=='activated')await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('Ativação demorou demais. Tente novamente.')),15000);const onstate=()=>{if(worker.state==='activated'||worker.state==='redundant'){clearTimeout(timeout);worker.removeEventListener('statechange',onstate);worker.state==='activated'?resolve():reject(new Error('Serviço indisponível.'));}};worker.addEventListener('statechange',onstate);onstate();});
  let subscription=await reg.pushManager.getSubscription();
  // Chaves são temporárias e mudam quando o serviço reinicia; recadastrar somente esta inscrição de teste.
  if(subscription)await subscription.unsubscribe();
  device=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(config.publicKey)});
  await api('subscribe',{subscription:device.toJSON()});
  $('#tests').hidden=false;
  report('Celular ativado. Escolha um alerta de teste.');
});
for(const button of document.querySelectorAll('[data-kind]'))button.onclick=()=>perform(button,async()=>{
  const delay=$('#delay').checked;
  if(delay)report('O alerta será enviado em 12 segundos. Pode bloquear a tela.');
  await api('send',{kind:button.dataset.kind,delay});
  report('Solicitação aceita pelo serviço push. Confira a notificação no celular.');
});
$('#revoke').onclick=()=>perform($('#revoke'),async()=>{await api('revoke');if(device)await device.unsubscribe();device=null;$('#tests').hidden=true;report('Teste desativado.');});
