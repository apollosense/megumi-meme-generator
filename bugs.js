// report a bug: every report becomes a ticket. only apollo can read all of them,
// the person who sent it gets a ticket number + private code (saved in this browser)
// so they can see the status and apollo's answer under "my tickets"
(function(){
  var URL_ = 'https://nryegbqqcjukozqkfdxi.supabase.co/rest/v1/rpc/';
  var STORE = 'megumiTickets', SEEN = 'megumiTicketsSeen';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5yeWVnYnFxY2p1a296cWtmZHhpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI4MzM3MzIsImV4cCI6MjEwODQwOTczMn0.KbCTI8fDhHoy-EABOqxU-APGPf-Huon-NLKHvcgwb24';
  var $ = function(id){ return document.getElementById(id); };
  var dlg = $('bugDlg'); if(!dlg) return;
  function rpc(name, body){ return fetch(URL_ + name, { method:'POST', headers:{ apikey:KEY, Authorization:'Bearer ' + KEY, 'Content-Type':'application/json' }, body: JSON.stringify(body) }); }
  function mine(){ try{ return JSON.parse(localStorage.getItem(STORE) || '[]'); }catch(e){ return []; } }
  function save(v){ try{ localStorage.setItem(STORE, JSON.stringify(v)); }catch(e){} }
  function seen(){ try{ return JSON.parse(localStorage.getItem(SEEN) || '{}'); }catch(e){ return {}; } }
  function setSeen(v){ try{ localStorage.setItem(SEEN, JSON.stringify(v)); }catch(e){} }
  var NAMES = { open:'Open', looking:'Looking into it', fixed:'Fixed', wontfix:"Won't fix", duplicate:'Already reported' };
  function el(tag, cls, text){ var e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; }
  function showMineBtn(){ var b = $('bugMine'); if(b) b.hidden = !mine().length; }
  function loadMine(){
    var list = mine(); if(!list.length) return Promise.resolve([]);
    return rpc('my_tickets', { p: list }).then(function(r){ return r.ok ? r.json() : []; }).catch(function(){ return []; });
  }
  // the tickets popup
  function openMine(){
    var box = $('bugTickets'); box.innerHTML = ''; box.appendChild(el('p', 'bug-dim', 'Loading…'));
    $('bugMineDlg').hidden = false;
    loadMine().then(function(rows){
      box.innerHTML = '';
      if(!rows.length){ box.appendChild(el('p', 'bug-dim', 'No tickets yet.')); return; }
      var s = seen();
      rows.forEach(function(t){
        var c = el('div', 'bug-ticket');
        var top = el('div', 'bug-ticket-top'); top.appendChild(el('b', null, 'Ticket #' + t.id));
        top.appendChild(el('span', 'bug-status s-' + t.status, NAMES[t.status] || t.status));
        c.appendChild(top);
        c.appendChild(el('p', null, t.what));
        if(t.reply){ var rp = el('div', 'bug-reply'); rp.appendChild(el('b', null, 'apollo: ')); rp.appendChild(document.createTextNode(t.reply)); c.appendChild(rp); }
        box.appendChild(c);
        s[t.id] = t.updated_at;
      });
      setSeen(s);
    });
  }
  // tell them when a ticket changed since they last looked
  function checkUpdates(){
    loadMine().then(function(rows){
      var s = seen(), changed = rows.filter(function(t){ return s[t.id] && s[t.id] !== t.updated_at; });
      rows.forEach(function(t){ if(!s[t.id]) s[t.id] = t.updated_at; }); setSeen(s);
      if(!changed.length) return;
      var t = changed[0], bar = $('bugPing');
      $('bugPingText').textContent = 'Ticket #' + t.id + ': ' + (NAMES[t.status] || t.status) + (t.reply ? ' · ' + t.reply.slice(0, 80) : '');
      bar.hidden = false;
      $('bugPingGo').onclick = function(){ bar.hidden = true; openMine(); };
      $('bugPingX').onclick = function(){ bar.hidden = true; var ss = seen(); changed.forEach(function(c){ ss[c.id] = c.updated_at; }); setSeen(ss); };
    });
  }
  $('bugMine').addEventListener('click', openMine);
  $('bugMineClose').addEventListener('click', function(){ $('bugMineDlg').hidden = true; });
  $('bugMineDlg').addEventListener('click', function(e){ if(e.target === $('bugMineDlg')) $('bugMineDlg').hidden = true; });
  showMineBtn(); checkUpdates();
  function open(){ $('bugMsg').textContent = ''; $('bugForm').hidden = false; $('bugSend').disabled = false; dlg.hidden = false; $('bugWhat').focus(); }
  function close(){ dlg.hidden = true; }
  $('bugOpen').addEventListener('click', open);
  $('bugClose').addEventListener('click', close);
  dlg.addEventListener('click', function(e){ if(e.target === dlg) close(); });
  document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && !dlg.hidden) close(); });
  $('bugWhat').addEventListener('input', function(){ $('bugCount').textContent = this.value.length + ' / 1000'; });
  $('bugForm').addEventListener('submit', function(e){
    e.preventDefault();
    var what = $('bugWhat').value.trim();
    if(what.length < 3){ $('bugMsg').textContent = 'Tell me a bit more about the bug.'; return; }
    var tpl = document.querySelector('#templGrid button.sel, #templGrid button[aria-pressed="true"]');
    $('bugSend').disabled = true; $('bugMsg').textContent = 'Sending…';
    rpc('create_ticket', { p_site:'megumi', p_what: what.slice(0, 1000), p_contact: $('bugContact').value.trim().slice(0, 100),
        p_page: (location.pathname + location.search + (tpl ? ' | template: ' + tpl.getAttribute('data-id') : '')).slice(0, 300),
        p_browser: navigator.userAgent.slice(0, 300) })
      .then(function(r){
        if(!r.ok) return r.json().catch(function(){ return {}; }).then(function(j){ throw new Error(j && /too many/i.test(j.message || '') ? 'busy' : 'fail'); });
        return r.json();
      })
      .then(function(rows){
        var t = rows && rows[0];
        if(t){ var list = mine(); list.unshift({ id:t.id, token:t.token }); save(list.slice(0, 30)); }
        $('bugWhat').value = ''; $('bugContact').value = ''; $('bugCount').textContent = '0 / 1000';
        $('bugForm').hidden = true;
        $('bugMsg').textContent = 'Thanks! This is ticket #' + (t ? t.id : '?') + '. You can check it under "My tickets".';
        showMineBtn();
      })
      .catch(function(err){ $('bugSend').disabled = false; $('bugMsg').textContent = err.message === 'busy' ? 'Too many reports right now, try again in a minute.' : 'Could not send it, try again later.'; });
  });
})();
