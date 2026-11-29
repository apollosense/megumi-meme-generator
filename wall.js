/* Megumi text generator - wall.js
   Community wall: everyone can read, each browser can post once, only apollo
   replies (from the Supabase dashboard). Data lives in Supabase, see
   supabase-setup.sql. The key below is the PUBLIC "anon" key, it is meant to
   be in the page. The database rules are what stop people editing things. */
(function(){
  if(window.__blocked) return;

  // ---- fill these in from Supabase: Project Settings > API ----------------
  var SUPABASE_URL = 'https://nryegbqqcjukozqkfdxi.supabase.co';        // like https://abcdefgh.supabase.co
  var SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5yeWVnYnFxY2p1a296cWtmZHhpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI4MzM3MzIsImV4cCI6MjEwODQwOTczMn0.KbCTI8fDhHoy-EABOqxU-APGPf-Huon-NLKHvcgwb24';        // the "anon public" key
  // -------------------------------------------------------------------------

  var $ = function(id){ return document.getElementById(id); };
  var form = $('wallForm'), list = $('wallList'), status = $('wallStatus');
  if(!form) return;
  // apollo's reply pictures/gifs only ever come from this storage folder
  var MEDIA = SUPABASE_URL + '/storage/v1/object/public/wall-media/';
  var POSTED = 'megumiWallPosted', MINE = 'megumiWallMine', SEEN = 'megumiWallSeenReply';

  function api(path, opts){
    opts = opts || {};
    var h = { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY };
    if(opts.body){ h['Content-Type'] = 'application/json'; h.Prefer = 'return=representation'; }
    return fetch(SUPABASE_URL.replace(/\/$/,'') + '/rest/v1/' + path, { method: opts.method || 'GET', headers: h, body: opts.body });
  }
  function posted(){ try{ return localStorage.getItem(POSTED) === '1'; }catch(e){ return false; } }
  function markPosted(){ try{ localStorage.setItem(POSTED, '1'); }catch(e){} }
  function get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
  function set(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
  function when(iso){
    var d = new Date(iso); if(isNaN(d)) return '';
    return d.toLocaleDateString(undefined, { day:'numeric', month:'short', year:'numeric' });
  }
  function el(tag, cls, text){ var e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }
  function showDone(){ form.hidden = true; $('wallDone').hidden = false; }

  function render(rows){
    list.innerHTML = '';
    if(!rows.length){ list.appendChild(el('li', 'wall-empty', 'No messages yet. Be the first!')); return; }
    rows.forEach(function(r){
      var li = el('li'); li.id = 'wall-msg-' + r.id;
      if(String(r.id) === get(MINE)) li.className = 'wall-mine';
      var meta = el('div', 'wall-meta'); meta.appendChild(el('b', null, r.name && r.name.trim() ? r.name.trim() : 'Anonymous'));
      meta.appendChild(document.createTextNode(' · ' + when(r.created_at)));
      li.appendChild(meta);
      li.appendChild(el('p', 'wall-body', r.body));
      var media = r.reply_media && r.reply_media.indexOf(MEDIA) === 0 ? r.reply_media : null;
      if((r.reply && r.reply.trim()) || media){
        var rep = el('div', 'wall-reply');
        var rm = el('div', 'wall-meta'); rm.appendChild(el('b', null, 'apollo replied'));
        if(r.replied_at) rm.appendChild(document.createTextNode(' · ' + when(r.replied_at)));
        rep.appendChild(rm);
        if(r.reply && r.reply.trim()) rep.appendChild(el('p', 'wall-body', r.reply));
        if(media){ var im = el('img', 'wall-media'); im.src = media; im.alt = 'apollo\'s reply picture'; im.loading = 'lazy'; rep.appendChild(im); }
        li.appendChild(rep);
      }
      list.appendChild(li);
    });
  }

  function load(){
    return api('messages?select=id,created_at,name,body,reply,replied_at,reply_media&order=created_at.desc&limit=200')
      .then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function(rows){ render(rows); checkReply(); })
      .catch(function(){ list.innerHTML = ''; list.appendChild(el('li', 'wall-empty', 'The wall could not be loaded right now. Try again later.')); });
  }

  $('wallBody').addEventListener('input', function(){ $('wallCount').textContent = this.value.length + ' / 300'; });
  $('wallBody').addEventListener('focus', function(){ if(window.megumiPreloadShatter) window.megumiPreloadShatter(); }, { once:true });

  form.addEventListener('submit', function(e){
    e.preventDefault();
    if(posted()){ showDone(); return; }
    var name = $('wallName').value.trim().slice(0, 30), body = $('wallBody').value.trim().slice(0, 300);
    if(!body){ status.textContent = 'Write a message first.'; $('wallBody').focus(); return; }
    $('wallSend').disabled = true; status.textContent = 'Posting…';
    api('messages', { method:'POST', body: JSON.stringify({ name: name || null, body: body }) })
      .then(function(r){
        if(r.ok){
          return r.json().catch(function(){ return []; }).then(function(j){
            if(j && j[0] && j[0].id) set(MINE, String(j[0].id));
            markPosted(); status.textContent = ''; showDone(); askNotify(); return load();
          });
        }
        return r.json().catch(function(){ return {}; }).then(function(j){
          var msg = j && j.message && /too many/i.test(j.message) ? 'Too many messages right now, try again in a minute.' : 'Your message could not be posted. Try again later.';
          throw new Error(msg);
        });
      })
      .catch(function(err){ status.textContent = err && err.message && err.message.indexOf(' ') > 0 ? err.message : 'Your message could not be posted. Try again later.'; $('wallSend').disabled = false; });
  });

  if(!SUPABASE_URL || !SUPABASE_KEY){
    form.hidden = true;
    list.innerHTML = ''; list.appendChild(el('li', 'wall-empty', 'The community wall is coming soon.'));
    return;
  }
  // ---- tell people when apollo answers their message ----------------------
  // works while the site is open (also in a background tab). the browser
  // notification only shows if they said yes to notifications
  var VAPID = 'BPB_JApGfNfIcMyerBGcOE9SpJdCHg_TZN4iH9OHN7daySwgLNlVN6zfG3Wkt1VQiG5dQfX8mxxeunul1muXoVo';
  function canPush(){ return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function b64(s){ s = s.replace(/-/g,'+').replace(/_/g,'/'); s += '===='.slice(s.length % 4 || 4); var r = atob(s), a = new Uint8Array(r.length); for(var i=0;i<r.length;i++) a[i] = r.charCodeAt(i); return a; }
  // real chrome notification, even with the site closed: the browser keeps a
  // subscription, we save it next to the message, supabase pushes when apollo replies
  function subscribe(){
    var id = get(MINE); if(!id) return Promise.resolve(false);
    return Notification.requestPermission().then(function(p){
      if(p !== 'granted') return false;
      return navigator.serviceWorker.register('sw.js').then(function(){ return navigator.serviceWorker.ready; }).then(function(reg){
        return reg.pushManager.getSubscription().then(function(old){
          return old || reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:b64(VAPID) });
        });
      }).then(function(sub){
        var j = sub.toJSON();
        return api('push_subs', { method:'POST', body: JSON.stringify({ message_id:+id, endpoint:j.endpoint, p256dh:j.keys.p256dh, auth:j.keys.auth }) })
          .then(function(r){ return r.ok || r.status === 409; });
      });
    }).catch(function(){ return false; });
  }
  function askNotify(){
    var box = $('wallNotify');
    if(!box || !canPush() || Notification.permission === 'denied') return;
    box.hidden = false;
    $('wallNotifyYes').onclick = function(){
      this.disabled = true;
      subscribe().then(function(ok){ $('wallNotifyMsg').textContent = ok ? 'Done! You\'ll get a notification when apollo replies.' : 'Notifications are blocked in this browser.'; $('wallNotifyBtns').hidden = true; });
    };
    $('wallNotifyNo').onclick = function(){ box.hidden = true; };
  }
  function checkReply(){
    var id = get(MINE); if(!id) return;
    api('messages?select=id,reply,replied_at&id=eq.' + encodeURIComponent(id))
      .then(function(r){ return r.ok ? r.json() : []; })
      .then(function(rows){
        var m = rows && rows[0]; if(!m || !m.reply || !m.reply.trim()) return;
        var stamp = m.replied_at || m.reply;
        if(get(SEEN) === stamp) return;
        set(SEEN, stamp);
        var bar = $('wallPing');
        if(bar){
          $('wallPingText').textContent = m.reply.length > 90 ? m.reply.slice(0, 90) + '…' : m.reply;
          bar.hidden = false;
          $('wallPingGo').onclick = function(){
            bar.hidden = true;
            var li = $('wall-msg-' + id);
            if(li){ li.scrollIntoView({ behavior:'smooth', block:'center' }); li.classList.add('wall-flash'); }
            else $('wall').scrollIntoView({ behavior:'smooth' });
          };
          $('wallPingX').onclick = function(){ bar.hidden = true; };
        }
        if('Notification' in window && Notification.permission === 'granted' && document.hidden){
          try{ new Notification('apollo replied to your message!', { body: m.reply.slice(0, 120), icon: 'og.jpg' }); }catch(e){}
        }
      }).catch(function(){});
  }

  if(posted()) showDone();
  if(posted() && get(MINE) && canPush() && Notification.permission === 'default') askNotify();
  load();
  setInterval(function(){ if(get(MINE)) load(); }, 60000);
})();
