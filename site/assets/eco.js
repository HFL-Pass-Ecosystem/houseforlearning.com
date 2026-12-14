/* Short screens: Previous and Next buttons move the strip; swiping and the arrow keys also work (plain scrolling). */
(function () {
  document.querySelectorAll('[data-screens]').forEach(function (box) {
    var strip = box.querySelector('.screens');
    function step(d) { strip.scrollBy({ left: d * strip.clientWidth, behavior: 'smooth' }); }
    box.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-sc]') : null;
      if (b) step(b.getAttribute('data-sc') === 'next' ? 1 : -1);
    });
    strip.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
  });
})();

/* The short clips carry no sound track, so the screens are read aloud by the browser's own voice (14 Dec 2026). */
(function () {
  'use strict';
  var video = document.querySelector('video source[src*="assets/clips/"]'), box = document.querySelector('[data-screens]');
  if (!video || !box || !window.speechSynthesis) return;
  video = video.parentNode;
  var b = document.createElement('button'); b.type = 'button'; b.className = 'btn';
  b.style.cssText = 'margin:8px 0;padding:8px 16px;border:1px solid #16324f;border-radius:8px;background:#fff;color:#16324f;cursor:pointer';
  function label(on) { b.textContent = on ? 'Stop sound' : 'Listen'; b.setAttribute('aria-pressed', on); }
  function stop() { speechSynthesis.cancel(); label(false); }
  function read() {
    stop();
    var lang = document.documentElement.lang || 'en';
    function score(v) {
      return (v.lang.slice(0, 2) === lang.slice(0, 2) ? 100 : -100) + (/natural|neural/i.test(v.name) ? 40 : 0) + (/online|google|premium|enhanced/i.test(v.name) ? 20 : 0) + (/-IN/i.test(v.lang) ? 5 : 0);
    }
    var voice = speechSynthesis.getVoices().slice().sort(function (a, c) { return score(c) - score(a); })[0];
    var parts = [].map.call(box.querySelectorAll('.sc'), function (s) {
      return [s.querySelector('h3'), s.querySelector('h3 ~ p')].map(function (x) { return x ? x.textContent : ''; }).join('. ');
    });
    if (lang.slice(0, 2) === 'en') parts.push('That was the short version. The full course takes you further, one clear step at a time. Come in: open the full course, sign in free, and keep growing with us.');
    parts.forEach(function (t, i) {
      var u = new SpeechSynthesisUtterance(t); u.lang = lang; if (voice) u.voice = voice; u.rate = 0.95;
      if (i === parts.length - 1) u.onend = function () { label(false); };
      speechSynthesis.speak(u);
    });
    label(true);
  }
  label(false);
  b.addEventListener('click', function () { if (b.getAttribute('aria-pressed') === 'true') stop(); else read(); });
  video.addEventListener('play', read);
  window.addEventListener('pagehide', function () { speechSynthesis.cancel(); });
  box.parentNode.insertBefore(b, box);
  [['courses.html', 'Open the full course'], ['join.html', 'Sign in free']].forEach(function (l) {
    var x = document.createElement('a'); x.href = l[0]; x.textContent = l[1]; x.style.cssText = 'margin:8px 0 8px 10px;display:inline-block;font-weight:700';
    box.parentNode.insertBefore(x, box);
  });
  speechSynthesis.getVoices();
})();
