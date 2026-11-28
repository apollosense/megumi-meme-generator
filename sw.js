// shows the "apollo replied" notification even when the site is closed
self.addEventListener('push', function(e){
  var d = {};
  try{ d = e.data ? e.data.json() : {}; }catch(err){ d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'apollo replied to your message!', {
    body: d.body || '', icon: 'og.jpg', badge: 'og.jpg', data: { url: d.url || './#wall' }
  }));
});
self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './#wall';
  e.waitUntil(clients.matchAll({ type:'window', includeUncontrolled:true }).then(function(list){
    for(var i = 0; i < list.length; i++){ if(list[i].url.indexOf('megumi-meme-generator') > -1){ list[i].focus(); return list[i].navigate(url); } }
    return clients.openWindow(url);
  }));
});
