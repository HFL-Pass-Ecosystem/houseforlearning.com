/* On-screen AI assistant for this site (one named assistant per site; this file carries only this site's assistant).
   Floating "Ask <name>" button on every page, plus an "Ask <name>" button on each card or offer, which opens the window
   about that item. Type or speak in any language, attach files, send.
   - Answers first from this site's own short answer list (in the browser, nothing sent anywhere).
   - When <meta name="app-url"> names this site's own server and it answers GET <api>/ping, the message goes there.
   - Otherwise the window prepares the inquiry for the desk: an email the visitor's own mail app sends, or the contact
     page with the text already filled in. Nothing is lost and nothing pretends to be sent. Files are named, not uploaded.
   No inline <style> or style attributes (CSP): the window lives in a shadow root with a constructed stylesheet.
   Settings for this site are at the end of this file (CFG). */
(function (CFG) {
  if (document.getElementById('site-assist')) return;
  var ME = (document.currentScript && document.currentScript.src) || '';
  function meta(n) { var m = document.querySelector('meta[name="' + n + '"]'); return m ? (m.getAttribute('content') || '') : ''; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  if (meta('assist-bottom')) CFG.bottom = +meta('assist-bottom'); /* keeps clear of the voice button */
  var NAME = CFG.name, APP = meta('app-url').replace(/\/$/, ''), live = (CFG.apiPath && (APP || CFG.sameOrigin)) ? null : false;
  var path = location.pathname;
  var TAG = typeof CFG.tag === 'function' ? CFG.tag(path) : (CFG.tag || '');
  var PAGE = (document.title.split('|')[0] || CFG.site).trim();
  var DRAFT = 'site-assist-draft';

  /* Contact page: if the visitor came from the window, put their words into the first empty message box. */
  try {
    var d = sessionStorage.getItem(DRAFT);
    if (d && CFG.contact && path.indexOf(CFG.contact.replace(/\.html$/, '').replace(/\/$/, '')) === 0) {
      var ta = document.querySelector('main textarea, form textarea');
      if (ta && !ta.value) { ta.value = d; sessionStorage.removeItem(DRAFT); }
    }
  } catch (e) {}

  var LANGS = [['', 'Any language'], ['en-GB', 'English'], ['hi-IN', 'हिन्दी'], ['ar-AE', 'العربية'], ['zh-CN', '中文 (简体)'], ['zh-TW', '中文 (繁體)'], ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['pt-BR', 'Português'], ['ru-RU', 'Русский'], ['ta-IN', 'தமிழ்'], ['te-IN', 'తెలుగు'], ['kn-IN', 'ಕನ್ನಡ'], ['mr-IN', 'मराठी'], ['bn-IN', 'বাংলা'], ['ml-IN', 'മലയാളം'], ['gu-IN', 'ગુજરાતી'], ['ur-PK', 'اردو'], ['id-ID', 'Bahasa Indonesia'], ['vi-VN', 'Tiếng Việt'], ['tr-TR', 'Türkçe'], ['sw-KE', 'Kiswahili'], ['af-ZA', 'Afrikaans'], ['sq-AL', 'Shqip'], ['am-ET', 'አማርኛ'], ['hy-AM', 'Հայերեն'], ['as-IN', 'অসমীয়া'], ['az-AZ', 'Azərbaycanca'], ['eu-ES', 'Euskara'], ['be-BY', 'Беларуская'], ['bs-BA', 'Bosanski'], ['bg-BG', 'Български'], ['my-MM', 'မြန်မာ'], ['ca-ES', 'Català'], ['ceb-PH', 'Cebuano'], ['ny-MW', 'Chichewa'], ['co-FR', 'Corsu'], ['hr-HR', 'Hrvatski'], ['cs-CZ', 'Čeština'], ['da-DK', 'Dansk'], ['dv-MV', 'ދިވެހި'], ['nl-NL', 'Nederlands'], ['eo', 'Esperanto'], ['et-EE', 'Eesti'], ['fil-PH', 'Filipino'], ['fi-FI', 'Suomi'], ['fy-NL', 'Frysk'], ['gl-ES', 'Galego'], ['ka-GE', 'ქართული'], ['el-GR', 'Ελληνικά'], ['gn-PY', "Avañe'ẽ"], ['ha-NG', 'Hausa'], ['haw-US', 'ʻŌlelo Hawaiʻi'], ['he-IL', 'עברית'], ['hmn', 'Hmoob'], ['hu-HU', 'Magyar'], ['is-IS', 'Íslenska'], ['ig-NG', 'Igbo'], ['ga-IE', 'Gaeilge'], ['it-IT', 'Italiano'], ['jv-ID', 'Basa Jawa'], ['kk-KZ', 'Қазақша'], ['km-KH', 'ខ្មែរ'], ['rw-RW', 'Kinyarwanda'], ['kok-IN', 'कोंकणी'], ['ku-TR', 'Kurdî'], ['ky-KG', 'Кыргызча'], ['lo-LA', 'ລາວ'], ['la', 'Latina'], ['lv-LV', 'Latviešu'], ['ln-CD', 'Lingála'], ['lt-LT', 'Lietuvių'], ['lb-LU', 'Lëtzebuergesch'], ['mk-MK', 'Македонски'], ['mg-MG', 'Malagasy'], ['ms-MY', 'Bahasa Melayu'], ['mt-MT', 'Malti'], ['mi-NZ', 'Te Reo Māori'], ['mn-MN', 'Монгол'], ['ne-NP', 'नेपाली'], ['nb-NO', 'Norsk'], ['or-IN', 'ଓଡ଼ିଆ'], ['om-ET', 'Afaan Oromoo'], ['ps-AF', 'پښتو'], ['fa-IR', 'فارسی'], ['pl-PL', 'Polski'], ['pa-IN', 'ਪੰਜਾਬੀ'], ['qu-PE', 'Runasimi'], ['ro-RO', 'Română'], ['sm-WS', 'Gagana Samoa'], ['sa-IN', 'संस्कृतम्'], ['gd-GB', 'Gàidhlig'], ['sr-RS', 'Српски'], ['st-LS', 'Sesotho'], ['sn-ZW', 'chiShona'], ['sd-PK', 'سنڌي'], ['si-LK', 'සිංහල'], ['sk-SK', 'Slovenčina'], ['sl-SI', 'Slovenščina'], ['so-SO', 'Soomaali'], ['su-ID', 'Basa Sunda'], ['sv-SE', 'Svenska'], ['tg-TJ', 'Тоҷикӣ'], ['tt-RU', 'Татарча'], ['th-TH', 'ไทย'], ['ti-ET', 'ትግርኛ'], ['ts-ZA', 'Xitsonga'], ['tk-TM', 'Türkmençe'], ['uk-UA', 'Українська'], ['ug-CN', 'ئۇيغۇرچە'], ['uz-UZ', 'Oʻzbekcha'], ['cy-GB', 'Cymraeg'], ['xh-ZA', 'isiXhosa'], ['yi', 'Yiddish'], ['yo-NG', 'Yorùbá'], ['zu-ZA', 'isiZulu'], ['tn-ZA', 'Setswana'], ['wo-SN', 'Wolof'], ['ak-GH', 'Twi'], ['bho-IN', 'भोजपुरी'], ['doi-IN', 'डोगरी'], ['mai-IN', 'मैथिली'], ['mni-IN', 'ꯃꯤꯇꯩꯂꯣꯟ'], ['lus-IN', 'Mizo'], ['brx-IN', 'बड़ो'], ['sat-IN', 'ᱥᱟᱱᱛᱟᱲᱤ'], ['ks-IN', 'کٲشُر'], ['tcy-IN', 'ತುಳು'], ['ht-HT', 'Kreyòl ayisyen'], ['fo-FO', 'Føroyskt'], ['lg-UG', 'Luganda'], ['ee-GH', 'Eʋegbe'], ['ay-BO', 'Aymar aru'], ['ckb-IQ', 'کوردیی ناوەندی'], ['ti-ER', 'ትግርኛ (Eritrea)'], ['bm-ML', 'Bamanankan'], ['rn-BI', 'Ikirundi'], ['mfe-MU', 'Kreol Morisien'], ['ps-PK', 'پښتو (Pakistan)'], ['nn-NO', 'Nynorsk']];
  var C = CFG.colors;
  var CSS = '*{box-sizing:border-box}:host{--ink:' + C.ink + ';--bg:#fff;--soft:' + C.soft + ';--acc:' + C.acc + ';--on:' + (C.on || '#fff') + ';--mut:#59626d;--f:' + CFG.font + '}' +
    '.fab{position:fixed;' + (CFG.left ? 'left' : 'right') + ':20px;bottom:' + (CFG.bottom || 20) + 'px;z-index:2147483000;display:flex;align-items:center;gap:10px;min-height:54px;padding:7px 16px 7px 7px;background:var(--ink);color:#fff;border:0;border-radius:' + (CFG.radius || '12px') + ';cursor:pointer;font:700 14px/1.1 var(--f);text-align:left;box-shadow:inset 0 -4px 0 var(--acc),0 6px 22px rgba(0,0,0,.25)}' +
    '.fab .ic{width:38px;height:38px;flex:none;display:block}.fab .ic svg{width:38px;height:38px;display:block}.fab b{display:block;font-size:15px;letter-spacing:.02em}.fab em{display:block;font:600 11px var(--f);font-style:normal;opacity:.9;margin-top:2px}.fab small{display:block;font:500 10.5px var(--f);opacity:.85;margin-top:2px}.fab i{display:block;font:600 10.5px var(--f);font-style:normal;opacity:.75;letter-spacing:.04em}' +
    '.fab:hover{filter:brightness(1.12)}' +
    '.panel{position:fixed;' + (CFG.left ? 'left' : 'right') + ':20px;bottom:' + ((CFG.bottom || 20) + 66) + 'px;z-index:2147483001;width:min(410px,calc(100vw - 32px));height:min(640px,calc(100vh - 110px));display:none;flex-direction:column;background:var(--bg);color:var(--ink);border:2px solid var(--ink);border-radius:' + (CFG.radius || '12px') + ';overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.28);font:15px/1.45 var(--f)}' +
    '.panel.open{display:flex}.head{display:flex;align-items:center;gap:10px;padding:10px 12px;background:var(--ink);color:#fff}.head .ic svg{width:34px;height:34px;display:block}.head b{display:block;font:700 16px/1.15 var(--f)}.head span{font-size:12px;opacity:.85}' +
    '.head .aj{margin-left:auto;background:#fff;border-radius:50%;padding:2px;flex:none}.head .aj+a{margin-left:8px}.head .aj+.x{margin-left:0}' +
    '.head a{color:#fff;font-size:12px;margin-left:auto;white-space:nowrap}.x{background:none;border:0;color:#fff;font-size:26px;line-height:1;cursor:pointer;width:38px;height:38px}' +
    '.log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:9px;min-height:0}' +
    '.m{max-width:88%;padding:8px 11px;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:10px}.m.bot{background:var(--soft);border-left:3px solid var(--acc);align-self:flex-start}.m.me{background:var(--ink);color:#fff;align-self:flex-end}.m.sys{align-self:center;font-size:13px;color:var(--mut);text-align:center}' +
    '.act{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.act a,.act button{font:600 13px var(--f);border:2px solid var(--ink);background:#fff;color:var(--ink);padding:6px 10px;cursor:pointer;text-decoration:none;min-height:36px;display:inline-flex;align-items:center;border-radius:8px}.act .solid{background:var(--acc);border-color:var(--acc);color:var(--on)}' +
    '.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}.chip{font:500 12.5px var(--f);border:1.5px solid var(--ink);background:#fff;color:var(--ink);padding:5px 10px;cursor:pointer;min-height:34px;border-radius:999px;text-align:left}.chip:hover{background:var(--ink);color:#fff}' +
    '.comp{border-top:2px solid var(--ink);padding:8px;display:flex;flex-direction:column;gap:6px}.row{display:flex;gap:6px;align-items:flex-end}' +
    'textarea{flex:1;min-width:0;resize:none;font:15px/1.4 var(--f);color:var(--ink);background:#fff;border:1.5px solid var(--ink);border-radius:8px;padding:8px 9px;min-height:44px;max-height:120px}' +
    '.ib{width:44px;height:44px;flex:none;display:grid;place-items:center;border:1.5px solid var(--ink);border-radius:8px;background:#fff;color:var(--ink);cursor:pointer}.ib svg{width:20px;height:20px}.ib.on{background:var(--acc);border-color:var(--acc);color:var(--on)}.send{background:var(--ink);color:#fff}' +
    '.opts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px;color:var(--mut)}select{font:13px var(--f);color:var(--ink);background:#fff;border:1.5px solid var(--ink);border-radius:6px;padding:4px;min-height:32px}' +
    '.file{display:inline-flex;gap:5px;align-items:center;font:500 12px var(--f);background:var(--soft);padding:2px 7px;border-radius:6px}.file button{border:0;background:none;cursor:pointer;font-size:15px;color:var(--ink)}' +
    '.note{font-size:11.5px;color:var(--mut);margin:0}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
    'button:focus-visible,a:focus-visible,textarea:focus-visible,select:focus-visible,label:focus-within{outline:3px solid var(--acc);outline-offset:2px}' +
    '@media (max-width:480px){.fab{' + (CFG.left ? 'left' : 'right') + ':12px;bottom:12px}.fab small,.fab em,.fab i{display:none}.panel{right:8px;left:8px;width:auto;bottom:76px;height:calc(100vh - 92px)}}' +
    '@media print{.fab,.panel{display:none!important}}' +
    '@media (prefers-reduced-motion:no-preference){.panel.open{animation:up .18s ease-out}@keyframes up{from{opacity:0;transform:translateY(8px)}}}';

  var host = el('div'); host.id = 'site-assist'; document.body.appendChild(host);
  var R = host.attachShadow({ mode: 'open' });
  try { var sh = new CSSStyleSheet(); sh.replaceSync(CSS); R.adoptedStyleSheets = [sh]; } catch (e) { var st0 = document.createElement('style'); st0.textContent = CSS; R.appendChild(st0); }
  var wrap = el('div');
  wrap.innerHTML =
    '<button class="fab" type="button" aria-expanded="false" aria-controls="p"><span class="ic">' + CFG.icon + '</span><span>' +
      '<b>Ask ' + esc(NAME) + '</b><em>' + (NAME === 'Manav AI' ? esc(CFG.site) : 'Manav AI') + '</em><small>Any language · voice · files · contact</small></span></button>' +
    '<section class="panel" id="p" role="dialog" aria-label="' + esc(NAME) + ', ' + esc(CFG.site) + '">' +
    '<div class="head"><span class="ic">' + CFG.icon + '</span><div><b>' + esc(NAME) + '</b><span>Manav AI · ' + esc(CFG.site) + (TAG ? ' · ' + esc(TAG) : '') + '</span></div>' +
    '<img class="aj" src="' + esc(ME.replace(/assist\.js.*$/, 'ajan-sns-mark.png')) + '" alt="" width="30" height="30">' +
      (CFG.how ? '<a href="' + esc(CFG.how) + '">How it works</a>' : '') + '<button class="x" type="button" aria-label="Close">×</button></div>' +
    '<div class="log" aria-live="polite"></div><div class="chips"></div>' +
    '<form class="comp"><div class="opts fl"></div><div class="row"><label class="sr" for="q">Your message</label>' +
    '<textarea id="q" rows="1" placeholder="Type or speak, in any language…"></textarea>' +
    '<button type="button" class="ib mic" aria-label="Speak your message" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
    '<label class="ib" aria-label="Attach a file"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11l-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/></svg><input type="file" class="sr up" multiple></label>' +
    '<button type="submit" class="ib send" aria-label="Send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12l16-8-6 16-2-7z"/></svg></button></div>' +
    '<div class="opts"><label for="lg">Language</label><select id="lg"></select><span class="st" aria-live="polite"></span></div>' +
    '<p class="note">' + esc(CFG.foot) + '</p></form></section>';
  while (wrap.firstChild) R.appendChild(wrap.firstChild);

  function $(s) { return R.querySelector(s); }
  var fab = $('.fab'), P = $('.panel'), log = $('.log'), q = $('#q'), lg = $('#lg'), st = $('.st');
  LANGS.forEach(function (l) { var o = el('option', null, l[1]); o.value = l[0]; lg.appendChild(o); });
  try { var saved = localStorage.getItem('site-assist-lang'); if (saved != null) lg.value = saved; } catch (e) {}
  lg.onchange = function () { try { localStorage.setItem('site-assist-lang', lg.value); } catch (e) {} };

  var turns = [], files = [], started = false, busy = false;
  function say(who, txt) { var m = el('div', 'm ' + who, txt); log.appendChild(m); log.scrollTop = log.scrollHeight; return m; }
  function links(m, list) {
    if (!list || !list.length) return;
    var a = el('div', 'act');
    list.forEach(function (x, i) { var k = el('a', i ? null : 'solid', x.label); k.href = x.href; a.appendChild(k); });
    m.appendChild(a); log.scrollTop = log.scrollHeight;
  }
  function chips(list) {
    var c = $('.chips'); c.innerHTML = '';
    list.slice(0, 4).forEach(function (t) {
      var txt = typeof t === 'string' ? t : t.t, b = el('button', 'chip', txt); b.type = 'button';
      b.onclick = function () { q.value = txt; send(); }; c.appendChild(b);
    });
  }
  function open(o) {
    P.classList.toggle('open', o); fab.setAttribute('aria-expanded', o ? 'true' : 'false');
    if (o) loadSafe();
    if (o && !started) { started = true; say('bot', CFG.greet); chips(CFG.chips); }
    if (o) q.focus(); else fab.focus();
  }
  fab.onclick = function () { open(!P.classList.contains('open')); };
  $('.x').onclick = function () { open(false); };
  P.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
  q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  $('form').onsubmit = function (e) { e.preventDefault(); send(); };

  /* The "Ask <name>" buttons on cards call this: the window opens about that item, with questions to tap. */
  var API = { open: function () { open(true); }, ask: function (topic) {
    open(true);
    var t = String(topic || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    q.value = 'About ' + t + ': ';
    chips((CFG.topicChips || ['What is {t}, and is it right for me?', 'How do I get started with {t}?', 'Please have a person contact me about {t}.'])
      .map(function (s) { return s.replace(/\{t\}/g, t); }));
    try { q.setSelectionRange(q.value.length, q.value.length); } catch (e) {}
  } };
  window[CFG.global || 'SiteAssist'] = API;

  $('.up').onchange = function (e) { Array.prototype.forEach.call(e.target.files, function (f) { files.push(f); }); e.target.value = ''; renderFiles(); };
  function renderFiles() {
    var b = $('.fl'); b.innerHTML = '';
    files.forEach(function (f, i) { var s = el('span', 'file', f.name), x = el('button', null, '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + f.name); x.onclick = function () { files.splice(i, 1); renderFiles(); }; s.appendChild(x); b.appendChild(s); });
  }

  /* Voice: the browser's own speech recognition, where it exists (Chrome, Edge, Safari). */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, mic = $('.mic');
  if (SR) {
    mic.hidden = false;
    mic.onclick = function () {
      if (rec) { rec.stop(); return; }
      rec = new SR(); rec.interimResults = true; rec.continuous = false;
      rec.lang = lg.value || navigator.language || 'en-GB';
      var base = q.value.trim();
      rec.onresult = function (ev) { var t = ''; for (var i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; q.value = (base ? base + ' ' : '') + t; };
      rec.onerror = function (ev) { st.textContent = ev.error === 'not-allowed' ? 'Microphone not allowed. Please type.' : ''; };
      rec.onend = function () { rec = null; mic.classList.remove('on'); if (/Listening/.test(st.textContent)) st.textContent = ''; };
      try { rec.start(); mic.classList.add('on'); st.textContent = 'Listening… tap the mic to stop'; } catch (e) { rec = null; }
    };
  }

  /* This site's own short answers: word stems matched at the start of a word. */
  function local(t) {
    var s = t.toLowerCase(), best = null, score = 0;
    (CFG.answers || []).forEach(function (a) {
      var n = 0; a.k.forEach(function (k) { if (new RegExp('(^|[^a-z])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(s)) n++; });
      if (n > score) { score = n; best = a; }
    });
    return best;
  }

  /* Somebody may be hurt, in danger or thinking of suicide: safety.js gives the answer here, before anything is sent. Such a
     message is left out of everything that goes to the desk. */
  var NET = 'If somebody is hurt or in danger, or you feel you cannot go on, do not wait for us: call your local emergency number now, or go to someone near you.';
  var care = false, safe = '', waits = [];
  function safeNow(s) { if (safe !== 'wait') return; safe = s; waits.splice(0).forEach(function (f) { f(); }); }
  function loadSafe() {
    if (safe) return; safe = 'wait';
    if (window.SiteSafety) return safeNow('here');
    var s = document.createElement('script'); s.charset = 'utf-8'; s.src = ME.replace(/assist\.js.*$/, 'safety.js');
    s.onload = function () { safeNow('here'); }; s.onerror = function () { safeNow('none'); }; setTimeout(function () { safeNow('none'); }, 6000);
    document.head.appendChild(s);
  }
  function whenSafe(f) { loadSafe(); if (safe === 'wait') waits.push(f); else f(); }
  function guard(t) {
    var S = window.SiteSafety, h = S && S.check(t), x = h ? h.text : (S && care ? S.after(t) : '');
    care = !!h && h.kind !== 'emergency';
    if (x) { var m = say('bot', x); log.scrollTop = m.offsetTop - log.offsetTop - 8; /* its first line stays in view */ chips([]); }
    return !!x;
  }

  function send() {
    if (busy) return;
    var t = q.value.trim(); if (!t && !files.length) return;
    var names = files.map(function (f) { return f.name; });
    say('me', t + (names.length ? '\n📎 ' + names.join(', ') : ''));
    q.value = ''; files = []; renderFiles();
    busy = true; whenSafe(function () { busy = false; if (!guard(t)) pass(t, names); });
  }
  function pass(t, names) {
    turns.push({ role: 'user', content: t + (names.length ? '\n[Attached: ' + names.join(', ') + ']' : '') });
    if (live === null) {
      busy = true;
      fetch(APP + CFG.apiPath + '/ping', { credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : {}; }).then(function (d) { live = !!(d && d.ok === true); }, function () { live = false; })
        .then(function () { busy = false; route(t, names); });
    } else route(t, names);
  }
  function route(t, names) {
    if (live) return online(t, names);
    var a = names.length ? null : /(^|[^a-z])iso([^a-z]|$)/i.test(t) ? { a: 'We do not claim an ISO 9001 or other ISO certificate. If you need a standard, a certificate or a test report, name it in your request, and the written answer says which documents come with it.' } : local(t);
    if (a) { var m = say('bot', a.a); links(m, a.links); turns.push({ role: 'assistant', content: a.a }); desk(names, true); return; }
    if (CFG.onAsk && !names.length && CFG.onAsk(t, function (txt, l) { var m2 = say('bot', txt); links(m2, l); turns.push({ role: 'assistant', content: txt }); })) { desk(names, true); return; }
    desk(names, false);
  }
  function online(t, names) {
    busy = true; var w = say('sys', NAME + ' is reading your message…');
    fetch(APP + CFG.apiPath + '/chat', { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ site: CFG.id, page: PAGE, file: path.split('/').pop() || 'index.html', url: location.href, language: lg.value, turns: turns.slice(-16), files: names }) })
      .then(function (r) { if (!r.ok && r.status !== 429 && r.status !== 422) throw new Error(r.status); return r.json(); })
      .then(function (d) { w.remove(); var reply = String(d.reply || ''); say('bot', reply); turns.push({ role: 'assistant', content: reply }); if (Array.isArray(d.chips) && d.chips.length) chips(d.chips.map(String)); })
      .catch(function () { w.remove(); live = false; route(t, names); })
      .then(function () { busy = false; });
  }
  function desk(names, small) {
    var body = 'Desk: ' + PAGE + '\nPage: ' + location.href + '\nLanguage: ' + lg.options[lg.selectedIndex].text + '\n\n' +
      turns.filter(function (x) { return x.role === 'user'; }).map(function (x) { return x.content; }).join('\n\n') +
      (names.length ? '\n\nFiles to attach: ' + names.join(', ') : '') + '\n\nMy name, organisation, country and email:\n';
    var m = say(small ? 'sys' : 'bot', small ? 'Want a person to follow this up? Nothing has been sent yet: send it with a button below.' :
      'I do not have a ready answer here, and nothing has been sent yet. To reach our desk, use a button below and press Send there' +
      (names.length ? ', with your files attached' : '') + '. We aim to reply within one working day.\n\n' + NET);
    var a = el('div', 'act');
    if (CFG.mail) {
      var mail = el('a', 'solid', 'Email it to our desk');
      mail.href = 'mailto:' + CFG.mail + '?subject=' + encodeURIComponent(NAME + ' inquiry · ' + PAGE) + '&body=' + encodeURIComponent(body);
      a.appendChild(mail);
    }
    if (CFG.contact) {
      var form = el('a', CFG.mail ? null : 'solid', 'Send with the contact form'); form.href = CFG.contact;
      form.onclick = function () { try { sessionStorage.setItem(DRAFT, body); } catch (e) {} };
      a.appendChild(form);
    }
    var cp = el('button', null, 'Copy text'); cp.type = 'button';
    cp.onclick = function () { try { navigator.clipboard.writeText(body).then(function () { cp.textContent = 'Copied'; }, function () {}); } catch (e) {} };
    a.appendChild(cp); m.appendChild(a); log.scrollTop = log.scrollHeight;
  }

  /* Keep the button clear of a privacy (cookie) banner while it shows. */
  function lift() {
    var off = 0, me = fab.getBoundingClientRect(), rest = parseFloat(getComputedStyle(fab).bottom) || 0;
    /* On phones the services bar stands at the foot of the screen and the privacy banner stands on top of it. */
    var bar = document.getElementById('one-bar'), b = bar && bar.getBoundingClientRect(), foot = b && b.height < window.innerHeight / 2 ? window.innerHeight - b.top : 0;
    Array.prototype.forEach.call(document.querySelectorAll(CFG.cookie || '.cookie, .cookie-banner, #cookie-banner, .consent, [data-cookie-banner]'), function (c) {
      var r = c.getBoundingClientRect(), cs = getComputedStyle(c);
      if (!c.hidden && cs.display !== 'none' && cs.visibility !== 'hidden' && r.height && r.bottom >= window.innerHeight - foot - 24 && (cs.position === 'fixed' || cs.position === 'sticky') && r.left < me.right && r.right > me.left) off = Math.max(off, window.innerHeight - r.top - rest + 12);
    });
    fab.style.transform = off ? 'translateY(-' + off + 'px)' : 'none';
    /* The window always fits, so that its top and its close button stay on the screen. Where the banner leaves less than 270px, as on a
       phone held sideways, an open window stands over the banner until it is closed. */
    var room = window.innerHeight - (parseFloat(getComputedStyle(P).bottom) || 0) - 8, up = Math.max(0, Math.min(off, room - 270));
    P.style.transform = up ? 'translateY(-' + up + 'px)' : 'none'; P.style.maxHeight = Math.floor(room - up) + 'px';
  }
  setTimeout(lift, 500); setInterval(lift, 1500); window.addEventListener('resize', lift);

  /* "Ask <name>" on every card or offer on the page. Styled through the CSSOM (allowed under the CSP). */
  function cardTitle(li) {
    var n = li.querySelector(CFG.cardTitle || 'h2, h3, h4, strong, b');
    return n ? n.textContent.replace(/\s+/g, ' ').trim() : (li.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  }
  function addCards(root) {
    if (!CFG.cards) return;
    Array.prototype.forEach.call((root || document).querySelectorAll(CFG.cards), function (li) {
      if (li.querySelector('.ask-ai, .am-btn') || li.offsetWidth < 150) return;
      var b = el('button', 'ask-ai'); b.type = 'button';
      var s = b.style; s.display = 'inline-flex'; s.alignItems = 'center'; s.gap = '6px'; s.marginTop = '10px'; s.padding = '6px 12px'; s.minHeight = '34px';
      s.border = '1.5px solid ' + C.acc; s.borderRadius = '999px'; s.background = '#fff'; s.color = C.ink; s.font = '600 13px/1.1 ' + CFG.font; s.cursor = 'pointer'; s.position = 'relative'; s.zIndex = '2';
      var ic = el('span'); ic.innerHTML = CFG.icon; ic.setAttribute('aria-hidden', 'true'); var svg = ic.firstChild; if (svg && svg.style) { svg.style.width = '20px'; svg.style.height = '20px'; svg.style.display = 'block'; }
      b.appendChild(ic); b.appendChild(document.createTextNode('Ask ' + NAME));
      var title = cardTitle(li); b.setAttribute('aria-label', 'Ask ' + NAME + ' about ' + title);
      b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); API.ask(title); });
      li.appendChild(b);
    });
  }
  function cardsGo() {
    addCards(); setTimeout(addCards, 700);
    if (window.MutationObserver && CFG.cards) { var tm = null; new MutationObserver(function () { clearTimeout(tm); tm = setTimeout(addCards, 120); }).observe(document.querySelector('main') || document.body, { childList: true, subtree: true }); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cardsGo); else cardsGo();
})({
  id: 'hfl', name: 'Ajan Loka', site: 'House for Learning', global: 'LokaAI', bottom: 76,
  font: '"Literata",Georgia,serif', radius: '16px',
  colors: { ink: '#1d3550', acc: '#d0732f', soft: '#f3f0e6', on: '#fff' },
  icon: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="20" fill="#f3f0e6"/><path d="M10 13c0-2 2-3 4-3h12c2 0 4 1 4 3v9c0 2-2 3-4 3h-8l-6 5v-5c-1 0-2-1-2-3z" fill="#d0732f"/></svg>',
  greet: "Hi, I'm Ajan Loka, the House for Learning AI assistant. Tell me what you want to learn or where you want your career to go, in any language, and I'll point you to a path. You can type, speak or attach a file.",
  chips: ['Find a course for me', 'Show me career pathways', 'What is blended learning?', 'How do I sign up?'],
  topicChips: ['Is {t} right for me?', 'How long does {t} take, and what does it lead to?', 'Please have a person contact me about {t}.'],
  answers: [
    { k: ['course', 'find a', 'learn', 'study', 'module'], a: 'Tell me the subject, your level and how much time you have each week. You can also browse every course and pathway yourself.', links: [{ label: 'Find your path', href: 'pathways.html' }, { label: 'Courses', href: 'courses.html' }] },
    { k: ['career', 'pathway', 'job', 'work', 'earn'], a: 'Every course stacks into a career pathway: learn, practise, get certified, then earn as a trainer, author or professional.', links: [{ label: 'Career pathways', href: 'pathways.html' }] },
    { k: ['blended', '70', 'how learning works', 'method'], a: 'Blended learning mixes three things: 70% practice on real tasks, 20% digital study, and 10% time with a facilitator. You learn by doing, with help when you need it.' },
    { k: ['sign up', 'join', 'register', 'account', 'member', 'login', 'log in'], a: 'Joining is free. You choose what we may remember about you, and every choice starts switched off.', links: [{ label: 'Members login', href: 'https://hfl-pass.com/members' }] },
    { k: ['yoga', 'wellness', 'health'], a: 'Yoga and wellness courses run at home, in school or at work.', links: [{ label: 'Yoga', href: 'yoga.html' }] },
    { k: ['staff', 'directly', 'outside', 'scam', 'fraud'], a: "Please arrange everything with us through this website and the contact details shown on it. We only recognise what is agreed here, so anything arranged or paid outside the website, with our staff, channels or suppliers, is at your own risk. If someone contacts you claiming to act for us elsewhere, please tell us.", links: [{ label: 'Open the contact page', href: 'contact.html' }] },
    { k: ['person', 'human', 'someone', 'call me', 'speak to', 'talk to', 'contact'], a: 'Of course. Send your message with a button below, with your name, country and email.', links: [{ label: 'Contact', href: 'contact.html' }] }
  ],
  cards: 'li.card, article.card, .course-card, .path-card',
  contact: 'contact.html',
  foot: 'Ajan Loka is an AI assistant. A person reads every message sent to our desk. No prices or payments in chat. In an emergency, call your local emergency number.'
});

