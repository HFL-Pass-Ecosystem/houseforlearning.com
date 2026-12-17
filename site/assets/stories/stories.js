/* House for Learning: story reader (Read, Listen, Watch, Hybrid). Listening and watching use the visitor's own device voice; nothing is sent anywhere. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); };
  function get(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  /* ---------- Books: Read, Listen, Watch, Hybrid ---------- */
  var sh = document.getElementById('story'); if (!sh) return; var id = 'story-' + sh.getAttribute('data-id');
  var host = document.createElement('section'); host.className = 'bk'; host.setAttribute('aria-label', 'Read, listen to or watch this book');
  host.innerHTML = '<h2>Read it, listen to it, or watch it</h2><p>Every book here comes in four ways. Pick one. You can change at any time.</p>'
    + '<div class="tabs" role="group" aria-label="Format"><button type="button" data-m="read" aria-pressed="false">Read</button><button type="button" data-m="listen" aria-pressed="false">Listen</button><button type="button" data-m="watch" aria-pressed="false">Watch</button><button type="button" data-m="hybrid" aria-pressed="false">Hybrid: read, listen and answer</button></div>'
    + '<div class="bar" id="bkbar"><p class="st" role="status" id="bkst"></p><div class="tr" aria-hidden="true"><i id="bkpg"></i></div><div class="ct"><button type="button" class="b" id="bkpp">Pause</button><button type="button" class="b x" id="bkstop">Stop <kbd>Esc</kbd></button><label>Speed <select id="bksp"><option value="0.85">Slower</option><option value="1" selected>Normal</option><option value="1.2">Faster</option><option value="1.5">Fastest</option></select></label><button type="button" class="b" id="bkprev">Back</button><button type="button" class="b" id="bknext">Next</button><span class="hint">Press Esc, tap the text, or scroll to take control.</span></div></div>'
    + '<div class="body" id="bkbody"><p>Choose a format above.</p></div>';
  sh.appendChild(host);
  var B = null, key = 'hpm-book-' + id, S = get(key, {done: {}, note: ''}), mode = '', speaking = false, paused = false, cur = {c: 0, p: 0}, timer = null, fs = 17;
  var tts = window.speechSynthesis, ok = !!(tts && window.SpeechSynthesisUtterance);
  function status(t) { $('#bkst').textContent = t; }
  function bar(p) { $('#bkpg').style.width = p + '%'; }
  function total() { var n = 0; B.chapters.forEach(function (c) { n += c.t.length; }); return n; }
  function idx() { var n = 0, i; for (i = 0; i < cur.c; i++) n += B.chapters[i].t.length; return n + cur.p; }
  function halt(msg) { speaking = false; paused = false; clearTimeout(timer); if (ok) tts.cancel(); $('#bkpp').textContent = 'Pause'; if (msg) status(msg); $$('.say', host).forEach(function (x) { x.classList.remove('say'); }); }
  function speak(text, done) {
    if (!ok) { timer = setTimeout(done, Math.max(2500, text.length * 55)); return; }
    var u = new SpeechSynthesisUtterance(text); u.lang = document.documentElement.lang || 'en'; u.rate = +$('#bksp').value; u.onend = function () { if (speaking && !paused) done(); }; u.onerror = function () { if (speaking && !paused) done(); }; tts.cancel(); tts.speak(u);
  }
  function chap(i) { return B.chapters[i]; }
  function mark() { $$('.say', host).forEach(function (x) { x.classList.remove('say'); }); var p = $('#p-' + cur.c + '-' + cur.p); if (p) { p.classList.add('say'); var r = p.getBoundingClientRect(), top = $('#bkbar').offsetHeight + 16; if (r.top < top || r.bottom > innerHeight - 20) scrollTo({top: scrollY + r.top - top - 40, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); } }
  function go() {
    if (!speaking) return; var c = chap(cur.c); if (!c) { halt('Finished. ' + B.chapters.length + ' chapters.'); bar(100); return; }
    var t = c.t[cur.p]; status((mode === 'watch' ? 'Watching' : 'Listening') + ': chapter ' + (cur.c + 1) + ' of ' + B.chapters.length + ', ' + c.h); bar(Math.round(idx() / total() * 100));
    if (mode === 'watch') slide(); else mark();
    speak(c.h === t ? t : t, function () { cur.p++; if (cur.p >= c.t.length) { cur.c++; cur.p = 0; } if (cur.c >= B.chapters.length) { halt('Finished. ' + B.chapters.length + ' chapters. Press a format to start again.'); bar(100); return; } go(); });
  }
  function slide() { var c = chap(cur.c), s = $('#bkslide'); if (!s) return; s.innerHTML = (c.img ? '<img src="' + esc(c.img) + '" alt="' + esc(c.v || c.h) + '" style="width:100%;border-radius:10px;margin-bottom:12px">' : '') + '<small>Chapter ' + (cur.c + 1) + ' of ' + B.chapters.length + '</small><h3>' + esc(c.h) + '</h3><p>' + esc(c.t[cur.p]) + '</p>' + ''; }
  function start(from) { if (from) cur = from; halt(); speaking = true; $('#bkbar').classList.add('on'); go(); }
  function stopAll(msg) { halt(msg || 'Stopped at chapter ' + (cur.c + 1) + ' of ' + (B ? B.chapters.length : 0) + '. Press a button to continue.'); }
  function chapHtml(i, hyb) {
    var c = chap(i), h = '<div class="ch" id="c-' + i + '"><h3>' + (i + 1) + '. ' + esc(c.h) + '</h3>' + (c.img ? '<img src="' + esc(c.img) + '" srcset="' + esc(c.img.replace('-1440', '-720')) + ' 720w, ' + esc(c.img) + ' 1440w" sizes="(max-width:760px) 100vw, 640px" alt="' + esc(c.v || c.h) + '" width="1440" height="810" loading="lazy" decoding="async" style="max-width:100%;height:auto;border-radius:10px;display:block;margin:4px 0 10px">' : '') + c.t.map(function (t, k) { return '<p id="p-' + i + '-' + k + '">' + esc(t) + '</p>'; }).join('') + (!c.img && c.v ? '<p class="note"><i>Picture: ' + esc(c.v) + '</i></p>' : '');
    if (hyb) { h += (c.q ? '<div class="q"><b>Check yourself.</b> ' + esc(c.q) + '<br><label><input type="checkbox" data-done="' + i + '"' + (S.done[i] ? ' checked' : '') + '> I have done this</label> <button type="button" class="b" data-hint="' + i + '">Show a hint</button><span id="hn-' + i + '" hidden> ' + esc(c.hint || '') + '</span></div>' : '')
      + '<button type="button" class="b" data-listenfrom="' + i + '">Listen from here</button> <button type="button" class="b" data-watchfrom="' + i + '">Watch this chapter</button> <a class="btn ghost" href="contact.html?topic=' + encodeURIComponent('Ask about the book "' + B.title + '", chapter ' + (i + 1) + ': ' + c.h) + '">Ask us about this chapter</a>'; }
    return h + '</div>';
  }
  function render(m) {
    if (!B) return; halt(); mode = m; $$('.tabs button', host).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-m') === m ? 'true' : 'false'); }); var body = $('#bkbody'); host.style.setProperty('--bkfs', fs + 'px');
    var pre = '<p class="note"><b>' + esc(B.status) + '</b> ' + esc(B.note) + '</p>';
    if (m === 'read') { body.innerHTML = '<p><button type="button" class="b" data-fs="-1">Smaller text</button> <button type="button" class="b" data-fs="1">Larger text</button></p>' + B.chapters.map(function (c, i) { return chapHtml(i, false); }).join('') + pre; $('#bkbar').classList.remove('on'); }
    else if (m === 'listen') { body.innerHTML = '<p>' + (ok ? 'Press Listen. Your device reads the book aloud. Nothing is sent anywhere.' : 'This browser cannot read aloud. Please use Read, or open this page in another browser.') + '</p><p><button type="button" class="b" id="bkgo"' + (ok ? '' : ' disabled') + '>Listen from the start</button></p>' + B.chapters.map(function (c, i) { return chapHtml(i, false); }).join('') + pre; $('#bkbar').classList.remove('on'); }
    else if (m === 'watch') { body.innerHTML = '<div class="slide" id="bkslide" aria-live="polite"><small>Watch</small><h3>' + esc(B.title) + '</h3><p>Press the button. The book turns into slides with a spoken voice. You can stop at any time.</p></div><p style="margin-top:12px"><button type="button" class="b" id="bkgo">Watch from the start</button> <a class="btn ghost" href="contact.html?topic=' + encodeURIComponent('A full video version of the book "' + B.title + '"') + '">Ask for a full video</a></p>' + pre; $('#bkbar').classList.remove('on'); }
    else { body.innerHTML = '<p>Read, listen and answer. Each chapter ends with a check yourself step. Your answers stay on this device.</p><p><button type="button" class="b" data-fs="-1">Smaller text</button> <button type="button" class="b" data-fs="1">Larger text</button> <button type="button" class="b" id="bkgo"' + (ok ? '' : ' disabled') + '>Listen from the start</button></p>' + B.chapters.map(function (c, i) { return chapHtml(i, true); }).join('') + '<h3>My note</h3><textarea id="bknote" aria-label="My note" placeholder="One sentence: what will I do first?">' + esc(S.note || '') + '</textarea>' + pre; $('#bkbar').classList.remove('on'); }
  }
  function open(m) { if (B) return render(m); status('Loading the book…'); fetch('assets/stories/books/' + id + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) { B = d; render(m); }).catch(function () { $('#bkbody').innerHTML = '<p>The book text could not be loaded just now. Please try again.</p>'; }); }
  host.addEventListener('click', function (e) {
    var t = e.target, b;
    if ((b = t.closest('[data-m]'))) open(b.getAttribute('data-m'));
    else if (t.closest('#bkgo')) start({c: 0, p: 0});
    else if ((b = t.closest('[data-listenfrom]'))) { mode = 'listen'; start({c: +b.getAttribute('data-listenfrom'), p: 0}); }
    else if ((b = t.closest('[data-watchfrom]'))) { render('watch'); start({c: +b.getAttribute('data-watchfrom'), p: 0}); }
    else if (t.closest('#bkstop')) stopAll();
    else if (t.closest('#bkpp')) { if (!speaking) return; if (paused) { paused = false; $('#bkpp').textContent = 'Pause'; if (ok && tts.paused) tts.resume(); else go(); } else { paused = true; $('#bkpp').textContent = 'Resume'; if (ok) tts.pause(); status('Paused at chapter ' + (cur.c + 1) + '.'); } }
    else if (t.closest('#bknext')) { if (B && cur.c < B.chapters.length - 1) { if (ok) tts.cancel(); cur = {c: cur.c + 1, p: 0}; if (!speaking) start(cur); else go(); } }
    else if (t.closest('#bkprev')) { if (B && cur.c > 0) { if (ok) tts.cancel(); cur = {c: cur.c - 1, p: 0}; if (!speaking) start(cur); else go(); } }
    else if ((b = t.closest('[data-fs]'))) { fs = Math.max(14, Math.min(28, fs + 2 * +b.getAttribute('data-fs'))); host.style.setProperty('--bkfs', fs + 'px'); }
    else if ((b = t.closest('[data-hint]'))) { var h = $('#hn-' + b.getAttribute('data-hint')); h.hidden = !h.hidden; }
    else if (speaking && t.closest('.ch p')) stopAll('You took control at chapter ' + (cur.c + 1) + '. Press a button to continue.');
  });
  host.addEventListener('change', function (e) { var d = e.target.getAttribute('data-done'); if (d != null) { S.done[d] = e.target.checked; put(key, S); } });
  host.addEventListener('input', function (e) { if (e.target.id === 'bknote') { S.note = e.target.value; put(key, S); } });
  $('#bksp').addEventListener('change', function () { if (speaking && !paused) go(); });
  document.addEventListener('keydown', function (e) { if (speaking && e.key === 'Escape') stopAll(); });
  addEventListener('wheel', function () { if (speaking && mode !== 'watch') stopAll('You took control at chapter ' + (cur.c + 1) + '. Press a button to continue.'); }, {passive: true});
  addEventListener('touchmove', function () { if (speaking && mode !== 'watch') stopAll('You took control at chapter ' + (cur.c + 1) + '. Press a button to continue.'); }, {passive: true});
  addEventListener('pagehide', function () { if (ok) tts.cancel(); });
})();
