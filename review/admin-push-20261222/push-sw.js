// Novo service worker limitado a um futuro escopo exclusivo de alertas.
// Não deve substituir /sw.js (cache principal do IAttom Assist).
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (!data || !['IAttom Assist • Novo usuário cadastrado','IAttom Assist • Nova assinatura contratada','IAttom Assist • Pacote de crédito','IAttom Assist • Pacote de criativo','IAttom Assist • Pacote de vídeo com efeito'].includes(data.title) || !['Cadastro confirmado. Consulte o aplicativo.','Pagamento confirmado. Consulte o aplicativo.'].includes(data.body)) return;
  if (!/^iattom-alerta-[0-9a-f]{32}$/.test(data.tag ?? '')) return;
  event.waitUntil(self.registration.showNotification(data.title.slice(0,150), {
    body: data.body.slice(0,180), tag: data.tag, icon: '/icon-192.png', renotify: false
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  // Não aceita URL enviada pela mensagem: destino sempre local e fixo.
  const target = new URL('/admin', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const found = windows.find(w => w.url === target);
    if (found) await found.focus(); else await self.clients.openWindow(target);
  })());
});
