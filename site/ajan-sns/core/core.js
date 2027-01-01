// Ajan SNS core page. Chat, voice and documents.
// Voice uses the speech features built into the visitor's own browser or phone; this page sends only the words to the desk.
// Documents are sent as they are (not changed in the browser) and are read by the desk's own readers.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var log = $('log'), msg = $('msg'), hint = $('hint'), files = [], history = [], studio = '', busy = false, toldVoice = false;
  var limits = { files: 5, bytes: 10000000 }, READY = 'One desk. Talk, type or send a document.', NEW_TAB = 'Each link opens in a new tab, so your conversation stays here.';
  var NOTHING = 'Nothing to send yet. Type a question, speak, or add a document.', STILL = 'One moment. The desk is still working on your last message.';
  var NOCOPY = 'Copying is not allowed here. Select the text, or use Download.', NOSAY = 'This device could not read that aloud.', SAYOFF = '"Read answers aloud" is now off.';
  var mb = function () { return Math.floor(limits.bytes / 1000000); };
  // The line above the message box. A press that can do nothing says why there, so no button ever seems dead; it clears as soon as there is something to send.
  function show(e) { if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest' }); }
  function tell(t) { if (hint.textContent !== t) hint.textContent = t; if (t) { show($('f')); show(hint); } } // on a very short screen the line and the message box are brought into view

  // Links come from our own desk. Even so, only a link to this site or an https link is ever made clickable.
  function safeUrl(u) { if (typeof u !== 'string') return ''; if (u.charAt(0) === '/' && u.charAt(1) !== '/') return u; return /^https:\/\/[^\s]+$/i.test(u) ? u : ''; }
  function fullUrl(u) { try { return new URL(u, location.href).href; } catch (e) { return u; } }
  function linkList(items, ordered) {
    var box = document.createElement(ordered ? 'ol' : 'ul'), n = 0;
    (items || []).forEach(function (s) {
      var u = safeUrl(s && s.url); if (!u || !s.title) return;
      var li = document.createElement('li'), a = document.createElement('a'); a.href = u; a.textContent = String(s.title);
      a.target = '_blank'; a.rel = 'noopener'; // every link opens in a new tab: followed in this tab, the conversation would be gone when the visitor came back
      li.appendChild(a); box.appendChild(li); n++;
    });
    return n ? box : null;
  }
  function withLinks(text, items) { // the answer as plain text, for Copy and Download: the links are written out in full
    var lines = []; (items || []).forEach(function (s) { var u = safeUrl(s && s.url); if (u && s.title) lines.push(s.title + ': ' + fullUrl(u)); });
    return lines.length ? text + '\n\nLinks\n' + lines.join('\n') : text;
  }
  function add(who, text, extra) {
    var d = document.createElement('div'), read = null; d.className = 'm ' + who; d.textContent = text; extra = extra || {};
    var src = linkList(extra.sources, true), lk = linkList(extra.links, false);
    if (src || lk) { var t = document.createElement('p'); t.className = 'tabs'; t.textContent = NEW_TAB; d.appendChild(t); } // said before the links, so nobody is surprised by the new tab
    if (src) d.appendChild(src);
    if (lk) { lk.className = 'links'; d.appendChild(lk); }
    if (extra.meta) { var s = document.createElement('small'); s.textContent = extra.meta; d.appendChild(s); }
    if (who === 'bot' && !extra.plain) {
      var a = document.createElement('div'), full = withLinks(text, (extra.links || []).concat(extra.sources || [])); a.className = 'acts';
      [['Copy', function (b) { copy(full, b); }], ['Download', function () { var b = new Blob([full], { type: 'text/plain' }), u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'ajan-sns-output.txt'; l.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); }], ['Read aloud', function (b) { if (sayBtn === b) hush(); else say(text, b, true); }]].forEach(function (x) {
        if (x[0] === 'Read aloud' && !canSay) return; // a browser that cannot speak is not offered the button
        var b = document.createElement('button'); b.type = 'button'; b.textContent = x[0]; b.onclick = function () { x[1](b); }; a.appendChild(b); if (x[0] === 'Read aloud') read = b;
      });
      d.appendChild(a);
    }
    log.appendChild(d); log.scrollTop = log.scrollHeight;
    if (extra.aloud && $('speak').checked) say(text, read, false);
    return d;
  }
  // Copy says "Copied" on the button itself for two seconds, so the press is never silent; a browser that refuses is named in the line above the message box
  function copy(t, b) {
    function done(ok) { if (!ok) { tell(NOCOPY); return; } b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 2000); if (hint.textContent === NOCOPY) tell(''); }
    function old() { // for browsers without the newer way of copying
      var x = document.createElement('textarea'), ok = false; x.value = t; x.setAttribute('readonly', ''); x.style.position = 'fixed'; x.style.top = '0'; x.style.opacity = '0'; document.body.appendChild(x);
      try { x.select(); ok = document.execCommand('copy') === true; } catch (e) { ok = false; }
      x.remove(); if (b.focus) b.focus(); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { done(true); }, old); else old();
  }
  function note(text) { return add('bot', text, { plain: true }); }

  // ----- a copy of this page made by an outside service -----
  // A translation service can show a copy of this page under its own address, and the site's own Language menu opens one.
  // In such a copy, what a visitor writes would pass through that service, or would not reach the desk at all. So there the
  // page asks the desk nothing and sends nothing, takes no words and no documents, says why, and offers the way back.
  // It knows a copy by the address it is shown under, or by the mark such a service leaves: a base address that is elsewhere.
  var COPY_HOSTS = /(^|\.)(translate\.goog|translate\.googleusercontent\.com|translatetheweb\.com|translatoruser-int\.com|microsofttranslator\.com|baiducontent\.com|fanyi\.baidu\.com|z5h64q92x9\.net|turbopages\.org|papago\.naver\.net)$|^translate\.(google|yandex)\./;
  var AWAY = 'This is a copy of the page made by an outside service, such as a translation service. The desk does not work in such a copy, so that nothing you write passes through that service.', AWAY_SHORT = 'The desk works on the original page only.', ADDRESS = 'Please open this address in a new tab: ';
  var away = (function () {
    var host = String(location.hostname || '').toLowerCase(), base = '', home = '', m, u;
    try { base = String(document.baseURI || ''); if (!base || new URL(base).origin === new URL(location.href).origin) base = ''; } catch (e) { base = ''; }
    if (!COPY_HOSTS.test(host) && !base) return null; // the page itself
    if (base) home = base; // such a service writes the address of the page itself into its copy
    else if ((m = /^(.+)\.translate\.goog$/.exec(host))) home = 'https://' + m[1].replace(/--/g, '\u0000').replace(/-/g, '.').replace(/\u0000/g, '-') + (location.pathname || '/') + (location.search || ''); // or it is worked out from the copy's own address, the way the site's Language menu does it
    try { u = new URL(home); u.hash = ''; u.search = u.search.replace(/^\?/, '').split('&').filter(function (q) { return q && q.indexOf('_x_tr_') !== 0; }).join('&'); home = u.protocol === 'https:' && !COPY_HOSTS.test(u.hostname) ? u.href : ''; } catch (e) { home = ''; }
    return { home: home };
  })();
  function awayNote() { // said once in the conversation, with the way back as a button (a plain link would be turned into a link to another copy)
    // The button opens the page itself in the whole tab: such a service often shows its copy inside a frame of its own page, and the page itself
    // does not open inside another site's frame. A frame that may not leave is given the address in words instead, so the button is never dead.
    var d = note(AWAY + (away.home ? '' : ' Please open the page itself on our website.')), row, b;
    if (away.home) { row = document.createElement('div'); row.className = 'acts'; b = document.createElement('button'); b.type = 'button'; b.textContent = 'Open the original page'; b.onclick = function () { try { (window.top || window).location.href = away.home; } catch (e) { row.textContent = ADDRESS + away.home; } }; row.appendChild(b); d.appendChild(row); show(b); if (window.addEventListener) window.addEventListener('load', function () { show(b); }); } // on a very short screen the button is what must be seen: now, and again once the site's privacy bar, which comes after this script, has taken its room
    $('status').textContent = AWAY_SHORT; msg.placeholder = 'Original page only'; document.body.classList.add('away');
    [msg, $('mic'), $('send'), $('pick'), $('speak'), $('lang')].forEach(function (e) { e.disabled = true; }); // nothing can be written or added there
  }

  // ----- what the desk offers -----
  if (!away) fetch('/api/ajan').then(function (r) { return r.json(); }).then(function (j) {
    if (j.limits && j.limits.bytes > 0) limits = { files: j.limits.files || 5, bytes: j.limits.bytes };
    var box = $('studios'); (j.studios || []).forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.textContent = s.name; b.title = s.blurb;
      b.onclick = function () { studio = studio === s.id ? '' : s.id; [].forEach.call(box.children, function (c) { c.setAttribute('aria-checked', String(c === b && !!studio)); }); };
      box.appendChild(b);
    });
  }).catch(function () { $('status').textContent = 'The desk is not reachable right now. You can still type, and we will try again when you send.'; });

  // ----- documents -----
  function take(list) {
    if (away) { tell(AWAY_SHORT); return; }
    [].forEach.call(list || [], function (f) {
      if (!f || typeof f.size !== 'number') return;
      if (files.length >= limits.files) { note('Up to ' + limits.files + ' documents can go in one message. Send ' + f.name + ' in your next message.'); return; }
      var total = files.reduce(function (a, x) { return a + x.size; }, 0);
      if (f.size === 0) { note(f.name + ' is empty.'); return; }
      if (total + f.size > limits.bytes - 20000) { note(files.length ? f.name + ' would take this message over ' + mb() + ' MB. Send it in a message of its own.' : f.name + ' is larger than ' + mb() + ' MB. Please send a smaller copy, or the pages that matter.'); return; }
      files.push(f);
    });
    drawFiles();
  }
  $('pick').onchange = function (e) { take(e.target.files); e.target.value = ''; };
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); document.body.classList.add('drop'); } });
  document.addEventListener('dragleave', function () { document.body.classList.remove('drop'); });
  document.addEventListener('drop', function (e) { document.body.classList.remove('drop'); if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); take(e.dataTransfer.files); } });
  function drawFiles() { var u = $('files'); u.textContent = ''; files.forEach(function (f, i) { var li = document.createElement('li'); li.textContent = f.name + ' '; var b = document.createElement('button'); b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', 'Remove ' + f.name); b.onclick = function () { files.splice(i, 1); drawFiles(); }; li.appendChild(b); u.appendChild(li); }); if (files.length) tell(''); }

  // ----- voice -----
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, listening = false;
  // Reading aloud uses the voices of the visitor's own device. The answer being read shows "Stop reading". A device that cannot read says so.
  var canSay = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function', saying = null, sayBtn = null, warmed = false;
  function unmark() { saying = null; if (sayBtn) { sayBtn.textContent = 'Read aloud'; sayBtn = null; } }
  function hush() { unmark(); if (canSay) speechSynthesis.cancel(); } // stop reading, and give the answer its "Read aloud" button back
  function warm() { // some phones let a page speak on its own only after it has spoken once on a press: the first Send does that, without a sound
    if (!canSay || warmed || !$('speak').checked) return; warmed = true;
    try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) { /* nothing to prepare */ }
  }
  function say(t, b, asked) { // asked: the visitor pressed "Read aloud". Otherwise it is a new answer, read because the box is ticked.
    if (!canSay) return; hush();
    var u = new SpeechSynthesisUtterance(String(t).replace(/https?:\/\/\S+/g, 'link').replace(/[•☐]/g, ' ').slice(0, 1200));
    var mark = function () { if (saying === u && b) { sayBtn = b; b.textContent = 'Stop reading'; } };
    u.lang = $('lang').value; saying = u; u.onstart = mark; u.onend = function () { if (saying === u) unmark(); };
    u.onerror = function (e) {
      if (saying !== u) return; unmark(); if (e && (e.error === 'canceled' || e.error === 'interrupted')) return; // stopped, not failed
      if (asked) tell(NOSAY); else if ($('speak').checked) { $('speak').checked = false; tell(NOSAY + ' ' + SAYOFF); } // said once: the box is then off, as the device cannot do it
    };
    if (asked) mark(); // a press shows at once; a new answer shows "Stop reading" when the voice really starts
    speechSynthesis.speak(u);
  }
  if (!canSay) { $('speak').checked = false; $('speak').disabled = true; $('speak-no').textContent = ' (not offered by this browser)'; }
  $('speak').onchange = function () { // unticked while an answer is being read, the reading stops at once; either way the page says what will happen
    var on = $('speak').checked; if (!on) hush(); $('status').textContent = on ? 'Answers will be read aloud.' : 'Answers will not be read aloud.';
  };
  $('lang').onchange = function () { // the chooser sets the language of the microphone and of read-aloud only, so the page says so when it is used
    var sel = $('lang'), o = sel.options && sel.options[sel.selectedIndex], name = o ? o.textContent : sel.value;
    $('status').textContent = 'Voice language: ' + name + '. The microphone and read-aloud use it.' + (/^en/i.test(sel.value) ? '' : ' It does not translate the answers.');
  };
  $('mic').onclick = function () {
    if (away) { tell(AWAY_SHORT); return; }
    if (!SR) { note('Voice input is not offered by this browser. You can type instead, or use Chrome, Edge or Safari for voice.'); return; }
    if (listening && rec) { rec.stop(); return; }
    hush(); // a reading stops before the microphone opens, so the desk never hears itself
    if (!toldVoice) { toldVoice = true; note('Your own browser or phone turns your speech into text, and some browsers send the sound to their maker\'s speech service to do that. This page sends only the words to the desk.'); }
    rec = new SR(); rec.lang = $('lang').value; rec.interimResults = true; rec.continuous = false;
    var base = msg.value ? msg.value + ' ' : '';
    rec.onstart = function () { listening = true; $('mic').setAttribute('aria-pressed', 'true'); $('status').textContent = 'Listening…'; };
    rec.onresult = function (e) { var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; msg.value = base + t; if (t) tell(''); };
    rec.onerror = function (e) { note(e.error === 'not-allowed' ? 'The microphone is switched off for this page. Allow it in your browser settings, or type instead.' : 'I could not hear that. Please try again or type.'); };
    rec.onend = function () { listening = false; $('mic').setAttribute('aria-pressed', 'false'); $('status').textContent = READY; if (msg.value.trim()) send(); };
    try { rec.start(); } catch (e) { /* already started */ }
  };

  // ----- send -----
  function readNote(j) {
    var parts = []; (j.read || []).forEach(function (f) { if (f && f.name && f.text > 0) parts.push(f.name + ' (' + f.kind + (f.pages ? ', ' + f.pages + (f.pages === 1 ? ' page' : ' pages') : '') + ')'); });
    return (parts.length ? 'Read: ' + parts.join(', ') + '. ' : '') + (j.notes || []).join(' ');
  }
  function send() {
    if (away) { tell(AWAY_SHORT); return; }
    if (busy) { tell(STILL); return; }
    var text = msg.value.trim(); if (!text && !files.length) { tell(NOTHING); msg.focus(); return; }
    tell(''); hush(); warm(); busy = true; var sent = files; files = []; drawFiles();
    add('me', text || (sent.length === 1 ? sent[0].name : sent.length + ' documents')); history.push({ role: 'user', text: text }); msg.value = ''; msg.style.height = '';
    var wait = add('bot', sent.length ? 'Reading what you sent…' : 'Working on it…', { plain: true }), req;
    if (sent.length) {
      var fd = new FormData(); fd.append('message', text); if (studio) fd.append('studio', studio); fd.append('history', JSON.stringify(history.slice(-6)));
      sent.forEach(function (f) { fd.append('files', f, f.name); }); req = { method: 'POST', body: fd };
    } else req = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text, studio: studio, history: history.slice(-6) }) };
    fetch('/api/ajan', req)
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) { /* not our answer */ } return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (x) {
        wait.remove();
        if (!x.ok || !x.j || typeof x.j.reply !== 'string') { note((x.j && typeof x.j.error === 'string' && x.j.error) || (x.status === 413 ? 'That is too large for one message. Please send a smaller file, or the pages that matter.' : 'Something went wrong. Please try again.')); return; }
        var j = x.j; add('bot', j.reply, { sources: j.output ? [] : j.sources, links: j.links, meta: readNote(j) || undefined, aloud: true }); history.push({ role: 'bot', text: String(j.reply).slice(0, 2000) });
      }).catch(function () { wait.remove(); note('I could not reach the desk. Please check your connection and try again.'); })
      .then(function () { busy = false; if (hint.textContent === STILL) tell(''); });
  }
  $('f').onsubmit = function (e) { e.preventDefault(); send(); };
  msg.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  msg.oninput = function () { tell(''); msg.style.height = 'auto'; msg.style.height = Math.min(msg.scrollHeight, 160) + 'px'; };
  if (away) awayNote(); else note('Hello, I am the Ajan SNS desk. Ask a question, press the microphone and speak, or add a document and tell me what to make from it: a summary, an action plan, a quotation, a study plan, a checklist or a reply letter. You can also ask which courses lead to a career, or where a course leads.');
})();
