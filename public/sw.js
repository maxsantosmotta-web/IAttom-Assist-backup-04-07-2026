self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  let data;try{data=event.data?.json();}catch{return;}
  if(typeof data?.title!=='string'||!data.title.startsWith('[TESTE] IAttom Assist')||typeof data.body!=='string'||typeof data.tag!=='string')return;
  event.waitUntil(self.registration.showNotification(data.title,{body:data.body,tag:data.tag,data:{url:'/admin-alertas/'}}));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{const url=new URL('/admin-alertas/',self.location.origin).href;const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of clients)if(client.url===url)return client.focus();return self.clients.openWindow(url);})());
});
