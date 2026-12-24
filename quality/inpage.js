/* Runs inside every page before the page's own scripts. Finds controls, watches for effects, checks that controls can be reached. */
(function () {
  'use strict';
  if (window.__qc || window.top !== window) return;
  var Q = window.__qc = {};
  var effects = [], ambient = new WeakMap(), learning = false, armed = false, wake = null;
  function note(kind) { if (!armed) return; effects.push(kind); if (wake) { wake(); wake = null; } }
  Q.note = note;

  /* Calls that do something outside the page's own content. */
  function wrap(obj, name, kind, result) {
    if (!obj || typeof obj[name] !== 'function') return;
    var old = obj[name];
    try { obj[name] = function () { note(kind); return result === undefined ? old.apply(this, arguments) : (typeof result === 'function' ? result() : result); }; } catch (e) { }
  }
  wrap(window, 'open', 'opens a window', function () { return null; });
  wrap(window, 'print', 'prints', function () { });
  if (navigator.clipboard) wrap(Object.getPrototypeOf(navigator.clipboard), 'writeText', 'copies', function () { return Promise.resolve(); });
  wrap(document, 'execCommand', 'copies', function () { return true; });
  try { Object.defineProperty(navigator, 'share', { configurable: true, value: function () { note('shares'); return Promise.resolve(); } }); } catch (e) { }
  wrap(window.HTMLMediaElement && HTMLMediaElement.prototype, 'play', 'plays');
  wrap(window.HTMLMediaElement && HTMLMediaElement.prototype, 'pause', 'pauses');
  wrap(window.speechSynthesis && Object.getPrototypeOf(speechSynthesis), 'speak', 'speaks', function () { });
  wrap(window.speechSynthesis && Object.getPrototypeOf(speechSynthesis), 'cancel', 'stops speech', function () { });
  ['webkitSpeechRecognition', 'SpeechRecognition'].forEach(function (n) { if (window[n]) wrap(window[n].prototype, 'start', 'listens', function () { }); });
  wrap(navigator.geolocation && Object.getPrototypeOf(navigator.geolocation), 'getCurrentPosition', 'asks for place', function () { });
  wrap(navigator.mediaDevices && Object.getPrototypeOf(navigator.mediaDevices), 'getUserMedia', 'asks for microphone', function () { return Promise.reject(new DOMException('no', 'NotAllowedError')); });
  wrap(window.Element && Element.prototype, 'requestFullscreen', 'fills the screen', function () { return Promise.resolve(); });
  wrap(window.Element && Element.prototype, 'scrollIntoView', 'moves the page');
  wrap(Storage.prototype, 'setItem', 'remembers');
  wrap(Storage.prototype, 'removeItem', 'forgets');
  wrap(history, 'pushState', 'changes the address');
  wrap(history, 'replaceState', 'changes the address');
  wrap(window, 'fetch', 'asks the server');
  wrap(XMLHttpRequest.prototype, 'send', 'asks the server');
  addEventListener('hashchange', function () { note('changes the address'); });
  addEventListener('scroll', function () { note('moves the page'); }, true);
  addEventListener('invalid', function () { note('shows what is missing'); }, true);
  addEventListener('toggle', function () { note('opens or closes'); }, true);

  var roots = [];
  var MO = new MutationObserver(function (list) {
    for (var i = 0; i < list.length; i++) {
      var m = list[i], t = m.target;
      var key = m.type === 'attributes' ? m.attributeName : m.type, was = ambient.get(t);
      /* What moves by itself (clocks, sliders, tickers) is learned while nothing is pressed, and never counts as an effect. */
      if (learning) { ambient.set(t, (was || '') + ' ' + key + ' '); continue; }
      if (!armed) continue;
      if (was && was.indexOf(' ' + key + ' ') >= 0) continue;
      if (key !== 'childList' && t.parentNode && (ambient.get(t.parentNode) || '').indexOf(' childList ') >= 0) continue;
      if (m.type === 'attributes' && m.oldValue === t.getAttribute(m.attributeName)) continue;
      note('changes the page');
    }
  });
  function watch(root) { MO.observe(root, { subtree: true, childList: true, attributes: true, attributeOldValue: true, characterData: true }); }
  watch(document);
  var attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (o) { var r = attach.call(this, o); roots.push(r); watch(r); return r; };

  Q.arm = function () { MO.takeRecords(); learning = false; armed = true; effects = []; };
  Q.rest = function () { armed = false; };
  Q.learn = function (ms) { MO.takeRecords(); armed = false; learning = true; return new Promise(function (r) { setTimeout(function () { learning = false; r(); }, ms); }); };
  Q.wait = function (ms) {
    return new Promise(function (done) {
      function end() { done(effects.slice(0, 5)); }
      if (effects.length) return requestAnimationFrame(end);
      var t = setTimeout(function () { wake = null; end(); }, ms);
      wake = function () { clearTimeout(t); requestAnimationFrame(end); };
    });
  };

  var SEL = 'a[href],button,summary,input:not([type=hidden]),select,textarea,label[for],[role=button],[role=tab],[role=switch],[role=checkbox],[role=radio],[role=menuitem],[role=option],[role=link],[role=slider],[onclick],[contenteditable=true],[tabindex="0"]';
  function each(fn) {
    [document].concat(roots).forEach(function (r) { if (r !== document && !r.host.isConnected) return; Array.prototype.forEach.call(r.querySelectorAll(SEL), function (e) { fn(e, r); }); });
  }
  function path(e) {
    var p = [];
    for (var n = e; n && n.nodeType === 1; n = n.parentElement) {
      if (n.id && !/\d{4,}/.test(n.id) && n.getRootNode().querySelectorAll('#' + CSS.escape(n.id)).length === 1) { p.unshift('#' + CSS.escape(n.id)); break; }
      var i = 1, s = n; while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      p.unshift(n.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
    }
    var r = e.getRootNode();
    return (r.host ? path(r.host) + ' >>> ' : '') + p.join('>');
  }
  function find(sel) {
    var parts = sel.split(' >>> '), root = document, e = null;
    for (var i = 0; i < parts.length; i++) {
      if (i) { root = null; for (var j = 0; j < roots.length; j++) if (roots[j].host === e) root = roots[j]; if (!root) return null; }
      try { e = root.querySelector(parts[i]); } catch (x) { return null; }
      if (!e) return null;
    }
    return e;
  }
  Q.find = find;
  function visible(e) {
    if (e.closest && e.closest('[inert]')) return false;
    if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) return false;
    var b = e.getBoundingClientRect();
    if (b.width < 3 || b.height < 3) return false;
    if (b.right + scrollX <= 0 || b.bottom + scrollY <= 0) { /* parked off the page for screen readers, unless a panel around it was only scrolled */
      for (var q = e.parentElement, moved = false; q && q !== document.body && !moved; q = q.parentElement) moved = q.scrollTop > 0 || q.scrollLeft !== 0;
      if (!moved) return false;
    }
    var s = getComputedStyle(e);
    if (s.clipPath !== 'none' && /inset\((50|100)%/.test(s.clipPath)) return false;
    if (s.clip !== 'auto' && b.width < 5) return false;
    return true;
  }
  function name(e) {
    var t = e.getAttribute('aria-label') || (e.innerText || '').trim() || e.getAttribute('title') || e.getAttribute('placeholder') || (e.labels && e.labels[0] && e.labels[0].innerText) || e.getAttribute('name') || (e.querySelector && e.querySelector('img[alt]') && e.querySelector('img[alt]').alt) || '';
    return t.replace(/\s+/g, ' ').trim().slice(0, 70);
  }
  function kind(e) {
    var t = e.tagName.toLowerCase(), r = e.getAttribute('role');
    if (t === 'a') { var h = e.getAttribute('href') || ''; return /^#|^javascript:/i.test(h) || (e.hash && e.href.split('#')[0] === location.href.split('#')[0]) ? 'jump' : 'link'; }
    if (t === 'input') { var y = e.type; return /checkbox|radio/.test(y) ? 'tick' : /submit|button|reset|image/.test(y) ? (y === 'submit' || y === 'image' ? 'submit' : 'button') : y === 'range' ? 'slider' : y === 'file' ? 'file' : 'field'; }
    if (t === 'button') return e.type === 'submit' && e.form ? 'submit' : 'button';
    if (t === 'select') return 'select'; if (t === 'textarea' || e.isContentEditable) return 'field';
    if (t === 'summary') return 'button'; if (t === 'label') return 'label';
    if (r === 'slider') return 'slider';
    return r || e.hasAttribute('onclick') ? 'button' : 'focus';
  }
  function state(e) {
    var d = e.tagName === 'SUMMARY' && e.parentElement;
    return [e.getAttribute('aria-pressed'), e.getAttribute('aria-expanded'), e.getAttribute('aria-checked'), e.getAttribute('aria-selected'), e.checked, d && d.open].join('|');
  }
  Q.collect = function () {
    var out = [];
    each(function (e) {
      var k = kind(e); if (k === 'focus' || k === 'label') return;
      out.push({ sel: path(e), kind: k, name: name(e), vis: visible(e), off: !!(e.disabled || e.getAttribute('aria-disabled') === 'true' || (e.closest && e.closest('fieldset[disabled]'))), href: e.tagName === 'A' ? e.href : '',
        toggle: e.tagName === 'SUMMARY' || e.hasAttribute('aria-pressed') || e.hasAttribute('aria-expanded') || e.getAttribute('role') === 'switch' || e.type === 'checkbox', state: state(e),
        on: /true/.test([e.getAttribute('aria-pressed'), e.getAttribute('aria-selected'), e.getAttribute('aria-checked')].join()) || (e.getAttribute('aria-current') || 'false') !== 'false' || /(^|\s|-)(active|selected|current|on|is-on)(\s|$)/.test(e.className && e.className.baseVal === undefined ? e.className : '') || (e.type === 'radio' && e.checked),
        form: !!e.form });
    });
    return out;
  };
  Q.state = function (sel) { var e = find(sel); return e ? state(e) : null; };
  Q.sig = function () {
    var h = 0, n = 0;
    function add(s) { for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; }
    each(function (e) { var k = kind(e); if (k === 'focus' || k === 'label' || !visible(e)) return; n++; add(k + state(e) + (e.value || '').slice(0, 20)); });
    [document.documentElement, document.body].forEach(function (e) { add(String(e.className).split(/\s+/).sort().join(' ') + (e.dataset ? JSON.stringify(e.dataset) : '')); });
    add(location.hash);
    return n + ':' + h;
  };
  /* Look and mode attributes of the whole page; a press that changes these has switched a mode. */
  Q.look = function () { return [document.documentElement, document.body].map(function (e) { return Array.prototype.map.call(e.attributes, function (a) { return a.name === 'style' ? '' : a.name + '=' + a.value.split(/\s+/).sort().join(' '); }).sort().join(); }).join('/'); };

  function top(x, y) { var e = document.elementFromPoint(x, y); while (e) { var r = null; for (var i = 0; i < roots.length; i++) if (roots[i].host === e) r = roots[i]; var d = r && r.elementFromPoint(x, y); if (!d || d === e) break; e = d; } return e; }
  function holds(e, t) { for (var n = t; n; n = n.parentNode || n.host) if (n === e) return true; if (e.labels) for (var i = 0; i < e.labels.length; i++) if (e.labels[i].contains(t)) return true; return false; }
  function tell(e) { if (!e) return 'nothing'; var c = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : ''; return e.tagName.toLowerCase() + (e.id ? '#' + e.id : c); }
  /* The privacy question covers part of the page until it is answered. That is its job, so what lies under it is not a fault. */
  function asks(t) { for (var n = t; n; n = n.parentNode || n.host) if (n.nodeType === 1 && /(^|[-_ ])(cookie|consent|site-privacy|privacy-bar)/i.test((typeof n.className === 'string' ? n.className : '') + ' ' + n.id) && n !== document.body && n !== document.documentElement) return true; return false; }
  /* The window or panel that a covering element belongs to: its outermost ancestor fixed to the screen. */
  function panel(t) { var p = null; for (var n = t; n && n.nodeType; n = n.parentNode || n.host) if (n.nodeType === 1 && getComputedStyle(n).position === 'fixed') p = n; return p; }
  /* Where can this control be pressed? Returns a point that lands on it, or what lies on top of it. */
  Q.reach = function (sel, scroll) {
    var e = typeof sel === 'string' ? find(sel) : sel;
    if (!e) return { gone: true };
    if (!visible(e)) return { hidden: true };
    var was = armed; armed = false;
    function inView() { var b = e.getBoundingClientRect(); return b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth; }
    if (scroll !== false && !inView()) e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    var cover = null, over = null, overs = [], res = null, bar = false;
    function look() {
        var boxes = Array.prototype.slice.call(e.getClientRects()).filter(function (b) { return b.width > 2 && b.height > 2; });
      if (!boxes.length) boxes = [e.getBoundingClientRect()];
      var spots = [[.5, .5], [.25, .5], [.75, .5], [.5, .25], [.5, .75], [.1, .5], [.9, .5]];
      for (var b = 0; b < boxes.length && !res; b++) for (var i = 0; i < spots.length; i++) {
        var x = boxes[b].left + boxes[b].width * spots[i][0], y = boxes[b].top + boxes[b].height * spots[i][1];
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        var t = top(x, y);
        if (t && holds(e, t)) { res = { x: x, y: y, centre: b === 0 && i === 0, by: cover }; break; }
        if (t && asks(t) && !asks(e)) bar = true;
        if (!cover) { cover = tell(t); over = t; }
        if (t && overs.indexOf(t) < 0) overs.push(t);
      }
    }
    look();
    /* A bar fixed to the edge of the screen may lie over it here. A person scrolls on, so try the other places before calling it covered. */
    if (!res && scroll !== false) ['center', 'start', 'end'].some(function (at) { e.scrollIntoView({ block: at, inline: 'center', behavior: 'instant' }); look(); return res; });
    /* Three places can all be taken: a header, a small floating button half-way down and a bar at the bottom. So a few places in between count too. */
    if (!res && scroll !== false) [.2, .35, .65, .8].some(function (at) { var b = e.getBoundingClientRect(); scrollBy({ top: b.top + b.height / 2 - innerHeight * at, behavior: 'instant' }); look(); return res; });
    armed = was;
    return res || { covered: cover || 'the edge of the screen', bar: bar, over: over, overs: overs };
  };
  /* Every visible control, none pressed: which are covered? */
  /* With `from`, what is covered only by the panel that `from` itself sits in is left out: an open panel lies over the page until it is closed. */
  Q.reachAll = function (from) {
    var own = from && find(from);
    var sx = scrollX, sy = scrollY, bad = [], n = 0;
    each(function (e) {
      var k = kind(e); if (k === 'focus' || k === 'label' || !visible(e) || e.disabled) return;
      n++; var r = Q.reach(e); if (r.covered && !r.bar && !/^leave this (field )?empty/i.test(name(e))) { var pn = panel(r.over); if (own && (r.overs || []).some(function (t) { var q = panel(t); return q && holds(q, own); })) return; /* free again once that panel is closed */ var b = pn && pn.getBoundingClientRect(); bad.push({ sel: path(e), name: name(e), by: r.covered, full: !!b && b.width > innerWidth * .9 && b.height > innerHeight * .9 }); }
    });
    scrollTo({ left: sx, top: sy, behavior: 'instant' });
    return { n: n, bad: bad };
  };
  /* Does a real press arrive at the control while a mode is on? Our listener is last on the way in, and stops the press there. */
  var got = null, trap = null;
  Q.trap = function (on) {
    if (on && !trap) { trap = function (ev) { got = ev.composedPath ? ev.composedPath()[0] : ev.target; ev.preventDefault(); ev.stopImmediatePropagation(); }; document.addEventListener('click', trap, true); }
    if (!on && trap) { document.removeEventListener('click', trap, true); trap = null; }
    got = null;
  };
  Q.landed = function (sel) { var e = find(sel), t = got; got = null; if (!t) return 'nowhere'; return holds(e, t) ? '' : tell(t); };
  Q.floaters = function () {
    var out = [];
    Array.prototype.forEach.call(document.querySelectorAll('body *'), function (e) {
      var s = getComputedStyle(e); if (s.pointerEvents !== 'none' || s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .1 || (s.position !== 'fixed' && s.position !== 'absolute')) return;
      var b = e.getBoundingClientRect(); if (b.width < 4 || b.width > 160 || b.height > 160 || b.height < 4) return;
      out.push({ sel: path(e), x: b.left, y: b.top, w: b.width, h: b.height, moved: e.getAttribute('data-one-moved') || '' });
    });
    return out;
  };

  Q.look1 = function (hosting) {
    var text = document.body ? document.body.innerText : '', out = [];
    var d = document.documentElement, w = document.scrollingElement || d;
    var bar = document.getElementById('one-bar'), bb = bar && bar.getBoundingClientRect();
    var ph = text.match(/lorem ipsum|\bTODO\b|\bTBD\b|\bFIXME\b|\[(insert|placeholder|your|name|date|link|url)[^\]]*\]|\{\{[^}]*\}\}|\bundefined\b|\[object Object\]|\bNaN\b/gi);
    var hx = new RegExp('[a-z0-9.-]*\\.(' + hosting + ')\\b', 'gi');
    var links = [];
    Array.prototype.forEach.call(document.querySelectorAll('a[href],form[action]'), function (a) { var u = a.href || a.action; if (typeof u === 'string' && hx.test(u)) links.push(u); hx.lastIndex = 0; });
    return { title: document.title, h1: document.querySelectorAll('h1').length, words: text.split(/\s+/).length,
      over: w.scrollWidth - d.clientWidth, placeholders: ph ? Array.from(new Set(ph)).slice(0, 5) : [], nulls: (text.match(/\bnull\b/g) || []).length, hostText: Array.from(new Set(text.match(hx) || [])).slice(0, 5), hostLinks: Array.from(new Set(links)).slice(0, 5),
      bar: bar ? (bb.width > 20 && bb.height > 20 && getComputedStyle(bar).position === 'fixed' ? 'shown' : 'hidden') : 'none',
      ids: Array.prototype.map.call(document.querySelectorAll('[id],a[name]'), function (e) { return e.id || e.name; }),
      links: Array.from(new Set(Array.prototype.map.call(document.querySelectorAll('a[href]'), function (a) { return a.href; }))) };
  };
})();
