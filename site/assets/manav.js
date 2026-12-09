/* Manav AI window for the House for Learning family sites (HFL, HFL-Pass, AHFL, Yantra Global).
   One simple window: type or speak in any language, attach files, send.
   - When the pages are served by our own server (server.py), or <meta name="app-url"> names it, the inquiry goes to
     /api/manav/chat: the reply shows here and the inquiry is filed in the staff desk with a reference number.
     The window finds out with one small GET to /api/manav/ping on the first message.
   - On the plain static host there is no server, so the window prepares the inquiry as an email to the sales desk
     (the visitor's own mail app sends it): nothing is lost and nothing pretends to be sent.
   Files are named to the desk, not uploaded.
   No inline styles or scripts (Render CSP): styles go through a constructed stylesheet in a shadow root.
   The assistant only ever calls itself Manav AI. */
(function () {
  if (document.getElementById('manav-ai')) return;
  /* A site that already carries its own assistant (ask.js: Loka, Vidya, Ajan) keeps it: never a second window on the same page. */
  if (document.getElementById('hx-ask') || document.querySelector('script[src*="/ask.js"],script[src$="ask.js"]')) return;
  function meta(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? (m.getAttribute('content') || '') : ''; }
  /* Per-site settings come from meta tags, so one file serves every site:
     manav-brand (name shown), manav-desk (optional email), manav-contact (contact page), manav-how (optional page),
     manav-accent, manav-ink (colours), manav-chips (ideas to tap, separated by |), app-url (optional live desk). */
  var APP = meta('app-url').replace(/\/$/, ''), live = APP ? null : false;
  var BRAND = meta('manav-brand') || 'this site', DESK = meta('manav-desk'), CONTACT = meta('manav-contact') || 'contact.html', HOW = meta('manav-how');
  var ACC = meta('manav-accent') || '#0F85DB', INK = meta('manav-ink') || '#15181c';
  var file = (location.pathname.split('/').pop() || 'index.html');
  var PAGE = (document.title.split('|')[0] || BRAND).trim().slice(0, 80);
  var chips = (meta('manav-chips') || 'What can I do here?|Help me find the right page|Speak to a person').split('|');
  var LANGS = [['', 'Any language'], ['en-GB', 'English'], ['hi-IN', 'हिन्दी'], ['ar-AE', 'العربية'], ['zh-CN', '中文'], ['es-ES', 'Español'],
    ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['pt-BR', 'Português'], ['ru-RU', 'Русский'],
    ['ta-IN', 'தமிழ்'], ['te-IN', 'తెలుగు'], ['kn-IN', 'ಕನ್ನಡ'], ['mr-IN', 'मराठी'], ['bn-IN', 'বাংলা'], ['ml-IN', 'മലയാളം'],
    ['gu-IN', 'ગુજરાતી'], ['ur-PK', 'اردو'], ['id-ID', 'Bahasa Indonesia'], ['vi-VN', 'Tiếng Việt'], ['tr-TR', 'Türkçe'], ['sw-KE', 'Kiswahili']];

  var CSS = '*{box-sizing:border-box}:host{--ink:' + INK + ';--bg:#fff;--soft:#f1efeb;--acc:' + ACC + ';--mut:#555c66;--f:"IBM Plex Sans",system-ui,sans-serif;--fh:"Archivo","Arial Black",sans-serif;--fm:"IBM Plex Mono",ui-monospace,monospace}' +
    '.fab{position:fixed;right:20px;bottom:20px;z-index:2147483000;display:flex;align-items:center;gap:10px;min-height:52px;padding:8px 18px 8px 8px;background:var(--ink);color:#fff;border:0;cursor:pointer;font:800 14px/1 var(--fh);letter-spacing:.06em;text-transform:uppercase;box-shadow:inset 0 -4px 0 var(--acc),0 6px 20px rgba(0,0,0,.2)}' +
    '.fab svg{width:34px;height:34px;flex:none}.fab small{display:block;font:500 11px var(--f);letter-spacing:0;text-transform:none;opacity:.8;margin-top:3px}' +
    '.panel{position:fixed;right:20px;bottom:84px;z-index:2147483001;width:min(400px,calc(100vw - 32px));height:min(620px,calc(100vh - 110px));display:none;flex-direction:column;background:var(--bg);color:var(--ink);border:2px solid var(--ink);box-shadow:6px 6px 0 rgba(21,24,28,.18);font:15px/1.45 var(--f)}' +
    '.panel.open{display:flex}.head{display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--ink);color:#fff}.head b{display:block;font:800 16px/1.1 var(--fh)}.head span{font-size:12px;opacity:.85}' +
    '.head a{color:#fff;font-size:12px;margin-left:auto}.x{background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer;width:36px;height:36px}' +
    '.log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:9px;min-height:0}' +
    '.m{max-width:88%;padding:8px 11px;white-space:pre-wrap;overflow-wrap:anywhere}.m.bot{background:var(--soft);border-left:3px solid var(--acc);align-self:flex-start}.m.me{background:var(--ink);color:#fff;align-self:flex-end}.m.sys{align-self:center;font-size:13px;color:var(--mut);text-align:center}' +
    '.act{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.act a,.act button{font:600 13px var(--f);border:2px solid var(--ink);background:#fff;color:var(--ink);padding:6px 10px;cursor:pointer;text-decoration:none;min-height:36px;display:inline-flex;align-items:center}.act .solid{background:var(--acc);border-color:var(--acc);color:#fff}' +
    '.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}.chip{font:500 12.5px var(--f);border:1.5px solid var(--ink);background:#fff;color:var(--ink);padding:5px 9px;cursor:pointer;min-height:34px}.chip:hover{background:var(--ink);color:#fff}' +
    '.comp{border-top:2px solid var(--ink);padding:8px;display:flex;flex-direction:column;gap:6px}.row{display:flex;gap:6px;align-items:flex-end}' +
    'textarea{flex:1;min-width:0;resize:none;font:15px/1.4 var(--f);color:var(--ink);background:#fff;border:1.5px solid var(--ink);padding:8px 9px;min-height:44px;max-height:120px}' +
    '.ib{width:44px;height:44px;flex:none;display:grid;place-items:center;border:1.5px solid var(--ink);background:#fff;color:var(--ink);cursor:pointer}.ib svg{width:20px;height:20px}.ib.on{background:var(--acc);border-color:var(--acc);color:#fff}.send{background:var(--ink);color:#fff}' +
    '.opts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px;color:var(--mut)}select{font:13px var(--f);color:var(--ink);background:#fff;border:1.5px solid var(--ink);padding:4px;min-height:32px}' +
    '.file{display:inline-flex;gap:5px;align-items:center;font:500 12px var(--fm);background:var(--soft);padding:2px 7px}.file button{border:0;background:none;cursor:pointer;font-size:15px;color:var(--ink)}' +
    '.ajan{display:flex;align-items:center;gap:6px;padding:6px 12px;border-top:2px solid var(--ink);font:600 11px/1.2 var(--f);color:var(--mut)}.ajan svg{flex:none}' +
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
    'button:focus-visible,a:focus-visible,textarea:focus-visible,select:focus-visible,label:focus-within{outline:3px solid var(--acc);outline-offset:2px}' +
    '@media (max-width:480px){.fab{right:12px;bottom:12px}.fab small{display:none}.panel{right:8px;left:8px;width:auto;bottom:74px;height:calc(100vh - 90px)}}' +
    '@media (prefers-reduced-motion:no-preference){.panel.open{animation:up .18s ease-out}@keyframes up{from{opacity:0;transform:translateY(8px)}}}';

  var ICON = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="' + ACC + '"/><path d="M9 26c3-9 8-13 11-13s8 4 11 13" fill="none" stroke="#fff" stroke-width="3"/><circle cx="20" cy="12" r="3.5" fill="#fff"/></svg>';
  var host = document.createElement('div'); host.id = 'manav-ai'; document.body.appendChild(host);
  var R = host.attachShadow({ mode: 'open' });
  try { var sh = new CSSStyleSheet(); sh.replaceSync(CSS); R.adoptedStyleSheets = [sh]; } catch (e) {}
  R.innerHTML =
    '<button class="fab" aria-expanded="false" aria-controls="p">' + ICON + '<span>Ask Manav AI<small>Any language · voice · files</small></span></button>' +
    '<section class="panel" id="p" role="dialog" aria-label="Manav AI, ' + BRAND + '">' +
    '<div class="head"><div><b>Manav AI</b><span>' + esc(BRAND) + ' · ' + esc(PAGE) + '</span></div>' + (HOW ? '<a href="' + esc(HOW) + '">How it works</a>' : '') + '<button class="x" aria-label="Close">×</button></div>' +
    '<div class="log" aria-live="polite"></div><div class="chips"></div>' +
    '<form class="comp"><div class="opts fl"></div><div class="row"><label class="sr" for="q">Your inquiry</label>' +
    '<textarea id="q" rows="1" placeholder="Type or speak…"></textarea>' +
    '<button type="button" class="ib mic" aria-label="Speak your inquiry" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
    '<label class="ib" aria-label="Attach a file"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg><input type="file" class="sr up" multiple></label>' +
    '<button type="submit" class="ib send" aria-label="Send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12l16-8-6 16-2-7z"/></svg></button></div>' +
    '<div class="opts"><label for="lg">Language</label><select id="lg"></select><span class="st" aria-live="polite"></span></div></form>' + (meta('manav-ajan') ? '<div class="ajan"><svg viewBox="0 0 44 44" width="18" height="18" aria-hidden="true"><defs><linearGradient id="ajg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e08a1e"/><stop offset="1" stop-color="#0d6670"/></linearGradient></defs><rect x="2" y="4" width="40" height="15" rx="7.5" fill="url(#ajg)"/><rect x="2" y="25" width="40" height="15" rx="7.5" fill="url(#ajg)" opacity=".7"/></svg><span>Ajan SNS ecosystem</span></div>' : '') + '</section>';

  function $(s) { return R.querySelector(s); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var fab = $('.fab'), P = $('.panel'), log = $('.log'), q = $('#q'), lg = $('#lg'), st = $('.st');
  LANGS.forEach(function (l) { var o = el('option', null, l[1]); o.value = l[0]; lg.appendChild(o); });
  try { var saved = localStorage.getItem('manav-lang'); if (saved != null) lg.value = saved; } catch (e) {}
  lg.onchange = function () { try { localStorage.setItem('manav-lang', lg.value); } catch (e) {} };

  var turns = [], files = [], started = false, busy = false;
  function say(who, txt) { var m = el('div', 'm ' + who, txt); log.appendChild(m); log.scrollTop = log.scrollHeight; return m; }
  function renderChips(list) { var c = $('.chips'); c.innerHTML = ''; list.slice(0, 3).forEach(function (t) { var b = el('button', 'chip', t); b.type = 'button'; b.onclick = function () { q.value = t; send(); }; c.appendChild(b); }); }
  function open(o) {
    P.classList.toggle('open', o); fab.setAttribute('aria-expanded', o);
    if (o && !started) { started = true; say('bot', 'Namaste and welcome to ' + BRAND + '. I am Manav AI. Tell me what you need, in any language. You can type, speak or attach a drawing or a BOM.'); renderChips(chips); }
    if (o) q.focus(); else fab.focus();
  }
  fab.onclick = function () { open(!P.classList.contains('open')); };
  /* Keep the button clear of the privacy (cookie) banner while it shows. */
  var ck = document.querySelector('.cookie');
  function lift() {
    var off = 0; if (ck && !ck.hidden && ck.offsetHeight) off = ck.offsetHeight + 16;
    fab.style.setProperty('transform', off ? 'translateY(-' + off + 'px)' : 'none');
  }
  if (ck && window.MutationObserver) { new MutationObserver(lift).observe(ck, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] }); }
  window.addEventListener('resize', lift); setTimeout(lift, 400);
  $('.x').onclick = function () { open(false); };
  P.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  $('form').onsubmit = function (e) { e.preventDefault(); send(); };

  $('.up').onchange = function (e) { Array.prototype.forEach.call(e.target.files, function (f) { files.push(f); }); e.target.value = ''; renderFiles(); };
  function renderFiles() { var b = $('.fl'); b.innerHTML = ''; files.forEach(function (f, i) { var s = el('span', 'file', f.name); var x = el('button', null, '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + f.name); x.onclick = function () { files.splice(i, 1); renderFiles(); }; s.appendChild(x); b.appendChild(s); }); }

  /* Voice: the browser's own speech recognition, where it exists (Chrome, Edge, Safari). */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, mic = $('.mic');
  if (SR) {
    mic.hidden = false;
    mic.onclick = function () {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.interimResults = true; rec.continuous = false;
      if (lg.value) rec.lang = lg.value; else if (navigator.language) rec.lang = navigator.language;
      var base = q.value.trim();
      rec.onresult = function (ev) { var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; q.value = (base ? base + ' ' : '') + t; };
      rec.onerror = function (ev) { st.textContent = ev.error === 'not-allowed' ? 'Microphone not allowed. Please type.' : ''; };
      rec.onend = function () { rec = null; mic.classList.remove('on'); if (!st.textContent || /Listening/.test(st.textContent)) st.textContent = ''; };
      try { rec.start(); mic.classList.add('on'); st.textContent = 'Listening… tap the mic to stop'; } catch (e) { rec = null; }
    };
  }

  function send() {
    if (busy) return;
    var t = q.value.trim(); if (!t && !files.length) return;
    var names = files.map(function (f) { return f.name; });
    say('me', t + (names.length ? '\n📎 ' + names.join(', ') : ''));
    turns.push({ role: 'user', content: t + (names.length ? '\n[Attached: ' + names.join(', ') + ']' : '') });
    q.value = ''; var sent = files; files = []; renderFiles();
    if (live === null) {
      busy = true;
      fetch(APP + '/api/manav/ping', { credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : {}; }).then(function (d) { live = d && d.ok === true; }, function () { live = false; })
        .then(function () { busy = false; if (live) online(names); else offline(t, names); });
    } else if (live) online(names); else offline(t, names);
  }

  function online(names) {
    busy = true; var w = say('sys', 'Manav AI is reading your message…');
    fetch(APP + '/api/manav/chat', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page: PAGE, file: file, url: location.href, site: meta('manav-site'), language: lg.value, turns: turns.slice(-16), files: names }) })
      .then(function (r) { if (!r.ok && r.status !== 429 && r.status !== 422) throw new Error(r.status); return r.json(); })
      .then(function (d) {
        w.remove(); var reply = String(d.reply || ''); say('bot', reply); turns.push({ role: 'assistant', content: reply });
        if (Array.isArray(d.chips) && d.chips.length) renderChips(d.chips.map(String));
      })
      .catch(function () { w.remove(); offline(turns[turns.length - 1].content, names); })
      .then(function () { busy = false; });
  }

  function offline(t, names) {
    var body = 'Page: ' + location.href + '\nLanguage: ' + (lg.options[lg.selectedIndex].text) + '\n\n' +
      turns.filter(function (x) { return x.role === 'user'; }).map(function (x) { return x.content; }).join('\n\n') +
      (names.length ? '\n\nFiles to attach: ' + names.join(', ') : '') + '\n\nMy name and country:\n';
    var m = say('bot', 'Thank you, I have noted your question. Our live desk opens here soon. Until then, ' + (DESK ? 'tap "Email it to our desk": your mail app opens with everything filled in' : 'tap "Use the contact form" and paste your text (use "Copy text")') +
      (names.length ? '. Please attach your files there' : '') + '. A person replies, in your language.');
    var a = el('div', 'act');
    if (DESK) {
      var mail = el('a', 'solid', 'Email it to our desk');
      mail.href = 'mailto:' + DESK + '?subject=' + encodeURIComponent('Manav AI question · ' + PAGE) + '&body=' + encodeURIComponent(body);
      a.appendChild(mail);
    }
    var cp = el('button', null, 'Copy text'); cp.type = 'button';
    cp.onclick = function () { var done = function () { cp.textContent = 'Copied'; }; try { navigator.clipboard.writeText(body).then(done, function () {}); } catch (e) {} };
    var form = el('a', DESK ? null : 'solid', 'Use the contact form'); form.href = CONTACT;
    a.appendChild(cp); a.appendChild(form); m.appendChild(a); log.scrollTop = log.scrollHeight;
  }
})();
