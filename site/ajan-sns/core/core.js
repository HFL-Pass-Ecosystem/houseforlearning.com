// Ajan SNS core page. Chat, voice and documents. Voice uses the speech features built into the visitor's own browser or phone.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var log = $('log'), msg = $('msg'), files = [], history = [], studio = '', busy = false;
  var TEXT = /\.(txt|md|csv|tsv|json|html?|xml)$/i;

  function add(who, text, extra) {
    var d = document.createElement('div'); d.className = 'm ' + who; d.textContent = text;
    if (extra && extra.sources && extra.sources.length) { var o = document.createElement('ol'); extra.sources.forEach(function (s) { var li = document.createElement('li'), a = document.createElement('a'); a.href = s.url; a.textContent = s.title; li.appendChild(a); o.appendChild(li); }); d.appendChild(o); }
    if (extra && extra.meta) { var s = document.createElement('small'); s.textContent = extra.meta; d.appendChild(s); }
    if (who === 'bot') {
      var a = document.createElement('div'); a.className = 'acts';
      [['Copy', function () { navigator.clipboard && navigator.clipboard.writeText(text); }], ['Download', function () { var b = new Blob([text], { type: 'text/plain' }), u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'ajan-sns-output.txt'; l.click(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000); }], ['Read aloud', function () { say(text, true); }]].forEach(function (x) { var b = document.createElement('button'); b.type = 'button'; b.textContent = x[0]; b.onclick = x[1]; a.appendChild(b); });
      d.appendChild(a);
    }
    log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }

  // ----- studios -----
  fetch('/api/ajan').then(function (r) { return r.json(); }).then(function (j) {
    var box = $('studios'); (j.studios || []).forEach(function (s) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.textContent = s.name; b.title = s.blurb;
      b.onclick = function () { studio = studio === s.id ? '' : s.id; [].forEach.call(box.children, function (c) { c.setAttribute('aria-checked', String(c === b && !!studio)); }); };
      box.appendChild(b);
    });
  }).catch(function () { $('status').textContent = 'The desk is not reachable right now. You can still type, and we will try again when you send.'; });

  // ----- documents -----
  $('pick').onchange = function (e) {
    [].forEach.call(e.target.files, function (f) {
      if (files.length >= 5) return;
      if (f.size > 3.5e6) { add('bot', f.name + ' is larger than 3.5 MB. Please send a smaller copy or the important pages.'); return; }
      var r = new FileReader();
      r.onload = function () { files.push(TEXT.test(f.name) ? { name: f.name, text: String(r.result) } : { name: f.name, base64: String(r.result).split(',')[1] || '' }); drawFiles(); };
      if (TEXT.test(f.name)) r.readAsText(f); else r.readAsDataURL(f);
    }); e.target.value = '';
  };
  function drawFiles() { var u = $('files'); u.innerHTML = ''; files.forEach(function (f, i) { var li = document.createElement('li'); li.textContent = f.name + ' '; var b = document.createElement('button'); b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', 'Remove ' + f.name); b.onclick = function () { files.splice(i, 1); drawFiles(); }; li.appendChild(b); u.appendChild(li); }); }

  // ----- voice -----
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, rec = null, listening = false;
  function say(t, force) {
    if (!('speechSynthesis' in window) || (!force && !$('speak').checked)) return;
    speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(t.slice(0, 1200)); u.lang = $('lang').value; speechSynthesis.speak(u);
  }
  $('mic').onclick = function () {
    if (!SR) { add('bot', 'Voice input is not offered by this browser. You can type instead, or use Chrome, Edge or Safari for voice.'); return; }
    if (listening && rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = $('lang').value; rec.interimResults = true; rec.continuous = false;
    var base = msg.value ? msg.value + ' ' : '';
    rec.onstart = function () { listening = true; $('mic').setAttribute('aria-pressed', 'true'); $('status').textContent = 'Listening…'; };
    rec.onresult = function (e) { var t = ''; for (var i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; msg.value = base + t; };
    rec.onerror = function (e) { add('bot', e.error === 'not-allowed' ? 'The microphone is switched off for this page. Allow it in your browser settings, or type instead.' : 'I could not hear that. Please try again or type.'); };
    rec.onend = function () { listening = false; $('mic').setAttribute('aria-pressed', 'false'); $('status').textContent = 'One desk. Talk, type or send a document.'; if (msg.value.trim()) send(); };
    try { rec.start(); } catch (e) { /* already started */ }
  };

  // ----- handoff offer (disabled by default; offered only after an unresolved answer) -----
  var OFFER = { enabled: window.AJAN_HANDOFF_OFFER === true };
  function offerAfter(unresolved) {
    if (!OFFER.enabled) return;
    var d = add('bot', unresolved ? 'I could not fully answer that. If you would like a person on our team to look at your question, you can ask us. We cannot promise a reply time.' : 'If this did not help, you can ask our team.');
    var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Ask a person'; b.onclick = function () { window.location.href = '../ask-a-person/'; }; d.appendChild(b);
  }

  // ----- send -----
  function send() {
    if (busy) return; var text = msg.value.trim(); if (!text && !files.length) return;
    busy = true; add('me', text || '(documents)'); history.push({ role: 'user', text: text }); msg.value = ''; msg.style.height = '';
    var wait = add('bot', 'Working on it…'), payload = { message: text, studio: studio, history: history.slice(-6), files: files }; files = []; drawFiles();
    fetch('/api/ajan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (x) {
        wait.remove(); if (!x.ok) { add('bot', x.j.error || 'Something went wrong. Please try again.'); return; }
        var j = x.j; add('bot', j.reply, { sources: j.output ? [] : j.sources, meta: (j.notes || []).join(' ') || undefined }); history.push({ role: 'bot', text: j.reply }); say(j.reply); offerAfter(j.engine === 'ajan-rules' && !j.studio && !(j.sources && j.sources.length));
      }).catch(function () { wait.remove(); add('bot', 'I could not reach the desk. Please check your connection and try again.'); })
      .then(function () { busy = false; });
  }
  $('f').onsubmit = function (e) { e.preventDefault(); send(); };
  msg.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  msg.oninput = function () { msg.style.height = 'auto'; msg.style.height = Math.min(msg.scrollHeight, 160) + 'px'; };
  add('bot', 'Hello, I am the Ajan SNS desk. Ask a question, press the microphone and speak, or add a document and tell me what to make from it: a summary, an action plan, a quotation, a study plan, a checklist or a reply letter.');
})();
