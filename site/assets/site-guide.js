/* Site guide: a "how to use this site" tour (30, 60 or 90 seconds) and a site map drawn from this page's own menu.
   - The map and the tour pictures are read from the menu on the page each time, so they change when the menu changes.
   - Tour steps whose place is no longer in the menu are skipped, never shown wrong.
   - A "Find my way" button stands in the services bar on every page (one-bar.js loads this file); a page without the bar gets a small button of its own. The site's AI assistant gets a "Learn how to use our platform" line.
   - If a visitor seems lost (clicks that do nothing, going back and forth, opening menus without choosing),
     a small offer appears once per visit.
   No dependencies, no cookies, no network calls. Styles come from site-guide.css next to this file (no inline styles, CSP-safe).
   The settings for this site are the JSON between SG-CONFIG and SG-END at the end of this file;
   tools/check_site_guide.py reads the same JSON to flag menu changes. */
(function () {
  'use strict';
  if (window.SiteGuide) return;
  var ME = document.currentScript && document.currentScript.src || '';
  var CSS = ME.replace(/site-guide[^/]*\.js(\?.*)?$/, 'site-guide.css');
  var CFG = {}, MODEL = null, ui = {}, tour = null;
  var OPEN = '#/find-my-way';  /* the home page with the map open */
  var SS = window.sessionStorage, LS = window.localStorage;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- small helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var COUNT = '[data-count], .count, .badge, .sr-only, .sr, .visually-hidden';
  function txt(e) {
    if (!e) return '';
    var o = [], w = document.createTreeWalker(e, 4), n;
    while ((n = w.nextNode())) if (!(n.parentElement && n.parentElement.closest(COUNT) && e.contains(n.parentElement.closest(COUNT)) && n.parentElement.closest(COUNT) !== e)) o.push(n.nodeValue);
    var t = o.join(e.children.length ? ' ' : '');
    if (!t.trim() && e.getAttribute) t = e.getAttribute('aria-label') || e.getAttribute('title') || '';
    return String(t).replace(/[▾▼›»→←]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function sget(k) { try { return SS.getItem(k); } catch (_) { return null; } }
  function sset(k, v) { try { SS.setItem(k, v); } catch (_) { } }
  function lget(k) { try { return LS.getItem(k); } catch (_) { return null; } }
  function lset(k, v) { try { LS.setItem(k, v); } catch (_) { } }
  function norm(s) { return String(s || '').toLowerCase().replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
  function path(href) { try { var u = new URL(href, location.href); return u.origin === location.origin ? u.pathname.replace(/\/index\.html$/, '/') : u.href; } catch (_) { return href; } }
  function here(href) {  /* a link to one part of a page, such as shop.html?type=service, is this page only with that part open */
    if (path(href) !== path(location.href)) return false;
    var q = new URL(href, location.href).search; return !q || q === location.search;
  }
  function svg(d, cls) { var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (cls) s.setAttribute('class', cls); d.split('|').forEach(function (p) { var e = document.createElementNS(ns, 'path'); e.setAttribute('d', p); s.appendChild(e); }); return s; }
  var IC = {
    map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z|M9 4v14|M15 6v14',
    play: 'M8 5v14l11-7z', pause: 'M8 5v14|M16 5v14', next: 'M9 6l6 6-6 6', prev: 'M15 6l-6 6 6 6',
    close: 'M6 6l12 12|M18 6 6 18', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z|M20 20l-4-4',
    pointer: 'M5 3l13 7-6 1.5L9.5 18z', here: 'M12 21s-6-5.6-6-10a6 6 0 0 1 12 0c0 4.4-6 10-6 10Z|M12 9.5h.01'
  };

  /* ---------- read the menu on this page ---------- */
  function isTrigger(e) {
    if (e.hasAttribute('data-lang-toggle') || e.hasAttribute('data-menu-toggle')) return false;
    var n = e.nextElementSibling;
    if (!n || n.tagName === 'A' || !n.querySelector('a')) return false;
    return e.tagName === 'SUMMARY' || (e.tagName === 'BUTTON' && (e.hasAttribute('aria-expanded') || e.hasAttribute('aria-haspopup') || /dd|sub|more|drop/i.test(e.className || '')));
  }
  function groupOf(e) {
    for (var i = 0; i < e.children.length; i++) if (isTrigger(e.children[i])) return e.children[i];
    return null;
  }
  function heading(a, stop) {
    for (var p = a; p && p !== stop; p = p.parentElement) {
      var s = p.previousElementSibling;
      if (s && /^(P|H2|H3|H4|H5|H6|STRONG|B)$/.test(s.tagName) && !s.querySelector('a')) return txt(s);
    }
    return '';
  }
  function linkInfo(a) {
    var cls = (a.className || '') + ' ' + (a.parentElement && a.parentElement.className || '');
    return { type: 'link', label: txt(a), href: a.getAttribute('href') || '', el: a, action: /\bbtn\b|button|cta/.test(cls) };
  }
  function walk(node, out) {
    Array.prototype.forEach.call(node.children, function (c) {
      if (c.tagName === 'A') { if (txt(c)) out.push(linkInfo(c)); return; }
      if (c.hasAttribute('data-lang-toggle') || /\blang\b/.test(c.className || '') && /SELECT|BUTTON/.test(c.tagName)) { out.push({ type: 'lang', label: 'Language', el: c }); return; }
      if (/^(INPUT|LABEL|SELECT|SCRIPT|STYLE|SVG)$/i.test(c.tagName)) return;
      var t = groupOf(c);
      if (t && c.querySelector('a')) {
        var cols = [], byH = {};
        $$('a', c).forEach(function (a) {
          if (!txt(a) || $$('a', c).indexOf(a) !== $$('a', c).map(function (x) { return x.getAttribute('href'); }).indexOf(a.getAttribute('href'))) return;
          var h = heading(a, c);
          if (!byH[h]) { byH[h] = { h: h, links: [] }; cols.push(byH[h]); }
          byH[h].links.push(linkInfo(a));
        });
        out.push({ type: 'group', label: txt(t), el: c, trigger: t, cols: cols });
        return;
      }
      walk(c, out);
    });
  }
  function readMenu() {
    var nav = null;
    (CFG.nav || 'nav[aria-label="Main"]').split(',').some(function (s) { nav = $(s.trim()); return !!nav; });
    var items = [];
    if (nav) walk(nav, items);
    (CFG.extra || []).forEach(function (s) {
      $$(s).forEach(function (e) {
        if (nav && nav.contains(e)) return;
        var got = []; if (e.tagName === 'A') { if (txt(e)) got.push(linkInfo(e)); } else walk(e, got);
        got.forEach(function (g) { if (g.type === 'link') g.action = true; if (!items.some(function (x) { return x.href && x.href === g.href; })) items.push(g); });
      });
    });
    var foot = [];
    $$(CFG.footer || 'footer nav, footer .foot-col, footer .cols, footer .flinks').forEach(function (f) { $$('a', f).forEach(function (a) { if (txt(a) && !foot.some(function (x) { return x.href === a.getAttribute('href'); })) foot.push(linkInfo(a)); }); });
    var toggle = $(CFG.menuButton || '[data-menu-toggle], .menu-btn, .burger, label.burger, [aria-controls="nav"], [aria-controls="site-nav"]');
    return {
      nav: nav, toggle: toggle, foot: foot,
      main: items.filter(function (i) { return (i.type === 'group') || (i.type === 'link' && !i.action); }),
      actions: items.filter(function (i) { return i.type === 'link' && i.action; }),
      lang: items.filter(function (i) { return i.type === 'lang'; })[0] || (function () { var l = $('[data-lang-toggle]'); return l ? { type: 'lang', label: 'Language', el: l } : null; })(),
      trail: $(CFG.trail || '.trail, .navstrip, [data-hist], [data-nav="back"]'),
      crumbs: $('nav[aria-label="You are here"], nav[aria-label="Breadcrumb"], .crumbs'),
      search: $(CFG.search || 'form[role="search"], header a[href*="search"]')
    };
  }
  function allLinks(m) {
    var out = [];
    m.main.forEach(function (i) { if (i.type === 'link') out.push({ l: i, g: null }); });
    m.actions.forEach(function (l) { out.push({ l: l, g: null, act: true }); });
    m.main.forEach(function (i) { if (i.type === 'group') i.cols.forEach(function (c) { c.links.forEach(function (l) { out.push({ l: l, g: i, h: c.h }); }); }); });
    return out;
  }
  function hrefMatch(a, want) { var h = norm(a.href).replace(/^\.?\//, '').replace(/^(\.\.\/)+/, ''); want = norm(want).replace(/^\.?\//, ''); return h === want || path(a.href) === path(want) || h.replace(/\/$/, '') === want.replace(/\/$/, ''); }
  /* Resolve a step's place on the page. Returns null when the menu no longer has it. */
  function resolve(key) {
    if (!key || key === 'intro' || key === 'end') return { kind: key || 'intro' };
    var m = MODEL, i = key.indexOf(':'), k = i < 0 ? key : key.slice(0, i), v = i < 0 ? '' : key.slice(i + 1);
    if (k === 'menu') return m.main.length ? { kind: 'menu', el: m.nav } : null;
    if (k === 'group' || k === 'item') {
      var it = m.main.filter(function (x) { return norm(x.label) === norm(v); })[0] || m.main.filter(function (x) { return norm(x.label).indexOf(norm(v)) === 0; })[0];
      return it ? { kind: it.type === 'group' ? 'group' : 'item', item: it, el: it.trigger || it.el } : null;
    }
    if (k === 'href') {
      var hit = allLinks(m).filter(function (x) { return hrefMatch(x.l, v); })[0];
      if (!hit) return null;
      return hit.g ? { kind: 'sub', item: hit.g, link: hit.l, el: hit.g.trigger } : hit.act ? { kind: 'action', link: hit.l, el: hit.l.el } : { kind: 'item', item: hit.l, el: hit.l.el };
    }
    if (k === 'lang') return m.lang ? { kind: 'lang', el: m.lang.el } : null;
    if (k === 'search') return m.search ? { kind: 'search', el: m.search } : null;
    if (k === 'trail') return m.trail ? { kind: 'trail', el: m.trail } : null;
    if (k === 'crumbs') return m.crumbs ? { kind: 'crumbs', el: m.crumbs } : null;
    if (k === 'footer') return m.foot.length ? { kind: 'footer', el: $('footer') } : null;
    if (k === 'assistant') { var h = assistantHost(); return h ? { kind: 'assistant', el: h.fab } : null; }
    if (k === 'guide') return { kind: 'guide', el: ui.btn };
    return null;
  }

  /* ---------- the site's AI assistant (if any) ---------- */
  function assistantHost() {
    var hosts = $$('body > *').filter(function (e) { return e.shadowRoot && e.shadowRoot.querySelector('.panel') && e.shadowRoot.querySelector('.fab'); });
    if (!hosts.length) return null;
    var r = hosts[0].shadowRoot; return { host: hosts[0], root: r, fab: r.querySelector('.fab'), panel: r.querySelector('.panel') };
  }
  function hookAssistant() {
    var a = assistantHost(); if (!a || a.root.querySelector('.sg-learn')) return !!a;
    var link = mk('link'); link.rel = 'stylesheet'; link.href = CSS; a.root.appendChild(link);
    var b = mk('button', 'sg-learn'); b.type = 'button';
    b.appendChild(svg(IC.map)); var lt = mk('span'); lt.appendChild(mk('b', null, (CFG.buttonLabel || 'The Way') + ': ')); lt.appendChild(document.createTextNode(CFG.learnLine || 'learn how to use our platform')); b.appendChild(lt);
    b.appendChild(mk('small', null, '30 s · 60 s · 90 s'));
    b.addEventListener('click', function () { open('tour', 30); });
    var head = a.root.querySelector('.panel .head');
    if (head && head.parentNode) head.parentNode.insertBefore(b, head.nextSibling); else a.panel.insertBefore(b, a.panel.firstChild);
    /* A visitor asking the assistant where things are gets the tour offered. */
    var q = a.root.querySelector('textarea, input[type="text"]');
    if (q) q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && /\b(where|how do i|how to|find|navigat|lost|confus|can'?t see|cannot see|menu|which page|go to)\b/i.test(q.value)) { b.classList.add('sg-learn-hot'); }
    });
    return true;
  }
  function sideOfAssistant() {
    var a = assistantHost(); if (!a || !a.fab) return CFG.side === 'left' ? 'right' : CFG.side === 'right' ? 'left' : null;
    var r = a.fab.getBoundingClientRect(); return r.left + r.width / 2 < innerWidth / 2 ? 'left' : 'right';
  }

  /* ---------- the "Find my way" button: in the services bar, or on its own where a page has no bar ---------- */
  function addButton() {
    var bar = document.getElementById('one-bar'), away = !MODEL.nav && !CFG.always, b = mk(away ? 'a' : 'button', bar ? 'guide' : 'sg-btn'), name = CFG.barLabel || 'Find my way';
    if (away) b.href = (bar.querySelector('a').href).split('#')[0] + OPEN;  /* no site menu here to draw a map from */
    else { b.type = 'button'; b.setAttribute('aria-haspopup', 'dialog'); b.addEventListener('click', function () { open('map'); }); }
    b.setAttribute('aria-label', name + ': a map of this site, help with what you came to do, and a short tour');
    ui.btn = b; ui.inBar = !!bar;
    if (bar) {
      var s = svg(''); s.firstChild.setAttribute('d', 'M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z');
      b.appendChild(s); b.appendChild(mk('span', 'sg-long', name)); b.appendChild(mk('span', 'sg-short', 'Map'));
      bar.insertBefore(b, bar.querySelector('.more'));
      bar.dispatchEvent(new Event('one-bar-fit'));  /* only the bar hears this: it makes room for the button */
      tight(); addEventListener('resize', tight); addEventListener('load', tight);
    } else {
      b.appendChild(svg(IC.map)); b.appendChild(mk('span', 'sg-btn-t', name)); document.body.appendChild(b);
    }
    placeButton(); lift();
    var n = 0, iv = setInterval(function () { lift(); if (++n > 40) clearInterval(iv); }, 1500);
    addEventListener('resize', lift); document.addEventListener('click', function () { setTimeout(lift, 400); }, true);
  }
  /* Long words on a narrow phone (Portuguese, French): "All services" goes on two lines, so that no name in the bar is cut. */
  function tight() {
    var bar = document.getElementById('one-bar');
    bar.classList.remove('tight');
    if (innerWidth < 840 && $$('#one-bar>a>span,#one-bar>button>span').some(function (s) { return s.offsetWidth && s.scrollWidth > s.offsetWidth; })) bar.classList.add('tight');
  }
  /* Sit above a full-width bar fixed at the bottom of the screen (a cookie notice, for example). */
  function lift() {
    if (!ui.btn) return;
    var y = innerHeight - 4, bar = 0;
    [8, innerWidth / 2, innerWidth - 8].forEach(function (x) {
      (document.elementsFromPoint ? document.elementsFromPoint(x, y) : []).forEach(function (e) {
        if (e === ui.btn || ui.btn.contains(e) || (ui.nudge && ui.nudge.contains(e)) || e === document.body || e === document.documentElement) return;
        for (var p = e; p && p !== document.body; p = p.parentElement) {
          var cs = getComputedStyle(p);
          if ((cs.position === 'fixed' || cs.position === 'sticky') && p.getBoundingClientRect().width > innerWidth * 0.6) { var r = p.getBoundingClientRect(); if (r.bottom >= innerHeight - 6 && r.height < innerHeight * 0.5) bar = Math.max(bar, innerHeight - r.top); break; }
        }
      });
    });
    var base = innerWidth <= 480 ? 12 : 20;
    if (!ui.inBar) ui.btn.style.bottom = (bar ? bar + 10 : base) + 'px';
  }
  function placeButton() {
    var s = sideOfAssistant();
    var side = CFG.buttonSide || (s === 'left' ? 'right' : 'left');
    ui.btn.classList.toggle('sg-right', side === 'right'); ui.btn.classList.toggle('sg-left', side !== 'right');
  }

  /* ---------- the dialog ---------- */
  function build() {
    if (ui.dlg) return;
    var d = mk('div', 'sg-dlg'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'sg-title'); d.hidden = true;
    var box = mk('div', 'sg-box');
    var top = mk('div', 'sg-top');
    var brand = mk('div', 'sg-brand');
    if (CFG.logo) { var im = mk('img', 'sg-logo'); im.src = CFG.logo.charAt(0) === '/' || /^https?:/.test(CFG.logo) ? CFG.logo : ME.replace(/[^/]*$/, '') + CFG.logo; im.alt = ''; brand.appendChild(im); }
    var bt = mk('div'); bt.appendChild(mk('span', 'sg-k', CFG.buttonLabel || 'The Way')); var h = mk('h2', 'sg-title', 'How to use ' + CFG.name); h.id = 'sg-title'; bt.appendChild(h);
    bt.appendChild(mk('p', 'sg-who', CFG.who || '')); brand.appendChild(bt); top.appendChild(brand);
    var x = mk('button', 'sg-x'); x.type = 'button'; x.setAttribute('aria-label', 'Close the site guide'); x.appendChild(svg(IC.close)); x.addEventListener('click', close); top.appendChild(x);
    box.appendChild(top);
    var tabs = mk('div', 'sg-tabs'); tabs.setAttribute('role', 'tablist');
    [['tour', 'Show me around'], ['help', 'Help me'], ['map', 'Where am I?']].filter(function (t) { return t[0] !== 'help' || (CFG.ways || []).length; }).forEach(function (t) {
      var b = mk('button', 'sg-tab', t[1]); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.tab = t[0];
      b.addEventListener('click', function () { show(t[0]); }); tabs.appendChild(b);
    });
    box.appendChild(tabs);
    ui.tour = mk('div', 'sg-pane sg-tourpane'); ui.help = mk('div', 'sg-pane sg-helppane'); ui.map = mk('div', 'sg-pane sg-mappane');
    box.appendChild(ui.tour); box.appendChild(ui.help); box.appendChild(ui.map);
    d.appendChild(box);
    d.addEventListener('click', function (e) { if (e.target === d) close(); });
    d.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (tour && ui.cur === 'tour' && e.key === 'ArrowRight' && !/INPUT/.test(e.target.tagName)) step(1);
      else if (tour && ui.cur === 'tour' && e.key === 'ArrowLeft' && !/INPUT/.test(e.target.tagName)) step(-1);
      else if (e.key === 'Tab') { var f = $$('button, a[href], input', box).filter(function (n) { return n.offsetParent; }); if (!f.length) return; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
    });
    document.body.appendChild(d); ui.dlg = d; ui.box = box; ui.tabs = tabs;
  }
  function open(which, len) {
    MODEL = readMenu(); build(); hideNudge();
    ui.last = document.activeElement; ui.dlg.hidden = false; document.documentElement.classList.add('sg-open');
    if (len) ui.len = len;
    show(which || 'tour');
    setTimeout(function () { var f = $('.sg-tab[aria-selected="true"]', ui.dlg); (f || ui.dlg).focus(); }, 30);
  }
  function close() {
    if (!ui.dlg || ui.dlg.hidden) return;
    stopTour(); ui.dlg.hidden = true; document.documentElement.classList.remove('sg-open');
    lset('sg-seen-' + CFG.site, '1');
    if (ui.last && ui.last.focus) try { ui.last.focus(); } catch (_) { }
  }
  function show(which) {
    ui.cur = which;
    $$('.sg-tab', ui.tabs).forEach(function (t) { var on = t.dataset.tab === which; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
    ui.tour.hidden = which !== 'tour'; ui.help.hidden = which !== 'help'; ui.map.hidden = which !== 'map';
    if (which === 'tour') startTour(ui.len || 30); else { stopTour(); if (which === 'help') drawHelp(); else drawMap(); }
  }

  /* ---------- the tour ---------- */
  function steps(len) {
    return (CFG.steps || []).filter(function (s) { return (s.at || 30) <= len; })
      .map(function (s) { var r = resolve(s.k); return r ? { s: s, r: r } : null; }).filter(Boolean);
  }
  function startTour(len) {
    stopTour(); ui.len = len;
    var list = steps(len); if (!list.length) { show('map'); return; }
    tour = { list: list, i: 0, len: len, per: Math.max(4200, Math.round(len * 1000 / list.length)), playing: !reduce, t0: 0, left: 0 };
    var p = ui.tour; p.textContent = '';
    var lens = mk('div', 'sg-lens'); lens.appendChild(mk('span', 'sg-lens-k', 'Tour length'));
    var prev = -1; [30, 60, 90].filter(function (n) { var c = steps(n).length; var keep = c !== prev; prev = c; return keep; }).forEach(function (n) { var b = mk('button', 'sg-len', n + ' s'); b.type = 'button'; b.setAttribute('aria-pressed', n === len ? 'true' : 'false'); b.addEventListener('click', function () { startTour(n); }); lens.appendChild(b); });
    if (lens.children.length > 2) p.appendChild(lens);
    var bars = mk('div', 'sg-bars'); list.forEach(function (_, n) { var b = mk('button', 'sg-seg'); b.type = 'button'; b.setAttribute('aria-label', 'Step ' + (n + 1)); b.appendChild(mk('i')); b.addEventListener('click', function () { go(n); }); bars.appendChild(b); });
    p.appendChild(bars);
    var stage = mk('div', 'sg-stage'); p.appendChild(stage);
    var cap = mk('div', 'sg-cap'); cap.setAttribute('aria-live', 'polite'); p.appendChild(cap);
    var ctl = mk('div', 'sg-ctl');
    var pv = mk('button', 'sg-c'); pv.type = 'button'; pv.setAttribute('aria-label', 'Previous step'); pv.appendChild(svg(IC.prev)); pv.addEventListener('click', function () { step(-1); });
    var pl = mk('button', 'sg-c sg-play'); pl.type = 'button'; pl.addEventListener('click', function () { tour.playing ? pause() : play(); });
    var nx = mk('button', 'sg-c'); nx.type = 'button'; nx.setAttribute('aria-label', 'Next step'); nx.appendChild(svg(IC.next)); nx.addEventListener('click', function () { step(1); });
    var showme = mk('button', 'sg-showme', 'Show me on this page'); showme.type = 'button'; showme.addEventListener('click', function () { var r = tour.list[tour.i].r; close(); spotlight(r); });
    var tomap = mk('button', 'sg-link', 'Where am I? Site map'); tomap.type = 'button'; tomap.addEventListener('click', function () { show('map'); });
    ctl.appendChild(pv); ctl.appendChild(pl); ctl.appendChild(nx); ctl.appendChild(showme); ctl.appendChild(tomap);
    p.appendChild(ctl);
    tour.stage = stage; tour.cap = cap; tour.bars = bars; tour.pl = pl; tour.showme = showme;
    go(0);
  }
  function stopTour() { if (tour) { clearTimeout(tour.timer); cancelAnimationFrame(tour.raf); } tour = null; }
  function setPlay() { var pl = tour.pl; pl.textContent = ''; pl.appendChild(svg(tour.playing ? IC.pause : IC.play)); pl.setAttribute('aria-label', tour.playing ? 'Pause' : 'Play'); }
  function play() { if (!tour) return; if (tour.i >= tour.list.length - 1 && tour.left <= 0) { tour.playing = true; go(0); return; } tour.playing = true; setPlay(); run(tour.left || tour.per); }
  function pause() { if (!tour) return; tour.playing = false; clearTimeout(tour.timer); cancelAnimationFrame(tour.raf); tour.left = Math.max(0, tour.per - (Date.now() - tour.t0)); setPlay(); }
  function step(d) { if (!tour) return; var n = tour.i + d; if (n < 0 || n >= tour.list.length) return; go(n); }
  function run(ms) {
    clearTimeout(tour.timer); cancelAnimationFrame(tour.raf);
    tour.t0 = Date.now() - (tour.per - ms);
    var seg = tour.bars.children[tour.i].firstChild;
    (function tick() { if (!tour) return; var f = Math.min(1, (Date.now() - tour.t0) / tour.per); seg.style.width = (f * 100).toFixed(1) + '%'; if (f < 1) tour.raf = requestAnimationFrame(tick); })();
    tour.timer = setTimeout(function () { if (!tour) return; if (tour.i < tour.list.length - 1) go(tour.i + 1); else { tour.playing = false; tour.left = 0; setPlay(); lset('sg-seen-' + CFG.site, '1'); } }, ms);
  }
  function go(n) {
    var t = tour; t.i = n; t.left = 0;
    Array.prototype.forEach.call(t.bars.children, function (b, k) { b.firstChild.style.width = k < n ? '100%' : '0%'; b.classList.toggle('on', k === n); });
    var it = t.list[n];
    drawStage(t.stage, it.r);
    t.cap.textContent = '';
    t.cap.appendChild(mk('span', 'sg-k', 'Step ' + (n + 1) + ' of ' + t.list.length));
    t.cap.appendChild(mk('h3', null, it.s.t));
    t.cap.appendChild(mk('p', null, it.s.d));
    t.showme.hidden = !it.r.el || it.r.kind === 'guide';
    setPlay();
    if (t.playing) run(t.per);
  }

  /* ---------- drawing: the wireframe ---------- */
  function phone() { return innerWidth < 760; }
  function chip(label, cls) { var c = mk('span', 'sg-w-i' + (cls ? ' ' + cls : ''), label); return c; }
  function drawStage(stage, r) {
    stage.textContent = '';
    var m = MODEL, mob = phone(), w = mk('div', 'sg-w ' + (mob ? 'sg-w-phone' : 'sg-w-desk'));
    w.setAttribute('aria-hidden', 'true');
    var bar = mk('div', 'sg-w-bar'); bar.appendChild(mk('i')); bar.appendChild(mk('i')); bar.appendChild(mk('i')); bar.appendChild(mk('span', 'sg-w-url', CFG.domain || location.hostname.replace(/^www\./, ''))); w.appendChild(bar);
    var head = mk('div', 'sg-w-head'); var logo = mk('span', 'sg-w-logo', CFG.short || CFG.name); head.appendChild(logo);
    var hot = null, hotItem = null, drop = null, msearch = null;
    var focusItem = r.item || null, sheet = mob || !!CFG.menuAlways;
    if (!mob && !CFG.menuAlways) {
      var nav = mk('span', 'sg-w-nav'), max = CFG.maxTop || 7, list = m.main.slice();
      var shown = list.slice(0, max);
      if (focusItem && shown.indexOf(focusItem) < 0 && list.indexOf(focusItem) >= 0) shown[max - 1] = focusItem;
      shown.forEach(function (it) {
        var c = chip(it.label + (it.type === 'group' ? ' ▾' : ''), it.type === 'group' ? 'sg-w-g' : '');
        if ((it.type === 'link' && here(it.href)) || (it.type === 'group' && it.cols.some(function (col) { return col.links.some(function (l) { return here(l.href); }); }))) c.classList.add('sg-w-here');
        if (it === focusItem) { hot = c; hotItem = it; }
        nav.appendChild(c);
      });
      if (list.length > shown.length) nav.appendChild(chip('+' + (list.length - shown.length), 'sg-w-more'));
      head.appendChild(nav);
      var acts = mk('span', 'sg-w-acts');
      if (m.search && m.search.tagName === 'FORM') { var se = chip('Search…', 'sg-w-search'); acts.appendChild(se); if (r.kind === 'search') hot = se; }
      if (m.lang) { var lg = chip('Language', 'sg-w-lang'); acts.appendChild(lg); if (r.kind === 'lang') hot = lg; }
      m.actions.slice(0, 3).forEach(function (a) { var c = chip(a.label, 'sg-w-act'); if (r.link === a) hot = c; acts.appendChild(c); });
      head.appendChild(acts);
      if (r.kind === 'menu') hot = nav;
    } else {
      if (!mob) { var acts0 = mk('span', 'sg-w-acts sg-w-acts-l'); m.actions.slice(0, 4).forEach(function (a) { var c = chip(a.label, 'sg-w-act'); if (r.link === a) hot = c; acts0.appendChild(c); }); if (m.search && m.search.tagName === 'FORM') { var se0 = chip('Search…', 'sg-w-search'); acts0.appendChild(se0); if (r.kind === 'search') hot = se0; } head.appendChild(acts0); }
      var mb = chip('☰ Menu', 'sg-w-menu'); head.appendChild(mb);
      if (/^(menu|group|item|sub|lang)$/.test(r.kind) || (mob && r.kind === 'action')) hot = mb;
      if (mob && m.search && m.search.tagName === 'FORM') { var se2 = mk('div', 'sg-w-msearch', 'Search…'); msearch = se2; if (r.kind === 'search') hot = se2; }
    }
    w.appendChild(head); if (msearch) w.appendChild(msearch);
    var trail = null;
    if (m.trail || m.crumbs) { trail = mk('div', 'sg-w-trail', (m.trail ? '← Back   Forward →   ' : '') + (m.crumbs ? 'Home / This page' : '')); w.appendChild(trail); if (r.kind === 'trail' || r.kind === 'crumbs') hot = trail; }
    var body = mk('div', 'sg-w-body');
    body.appendChild(mk('div', 'sg-w-hero')); var row = mk('div', 'sg-w-cards'); row.appendChild(mk('i')); row.appendChild(mk('i')); row.appendChild(mk('i')); body.appendChild(row);
    w.appendChild(body);
    var foot = mk('div', 'sg-w-foot', m.foot.slice(0, mob ? 3 : 6).map(function (l) { return l.label; }).join('  ·  ')); w.appendChild(foot);
    if (r.kind === 'footer') hot = foot;
    var aiSide = sideOfAssistant(), gSide = ui.btn && ui.btn.classList.contains('sg-right') ? 'right' : 'left';
    if (assistantHost()) { var ai = chip(mob ? 'AI' : 'Ask ' + (CFG.assistant || 'AI'), 'sg-w-fab sg-w-ai sg-w-' + (aiSide || (gSide === 'left' ? 'right' : 'left'))); w.appendChild(ai); if (r.kind === 'assistant') hot = ai; }
    var gd = chip(CFG.barLabel || 'Find my way', 'sg-w-fab sg-w-guide sg-w-' + gSide); w.appendChild(gd); if (r.kind === 'guide') hot = gd;
    /* open menu: desktop dropdown, phone sheet */
    if (sheet && (/^(menu|group|item|sub|lang)$/.test(r.kind) || (mob && r.kind === 'action'))) {
      drop = mk('div', 'sg-w-sheet' + (mob ? '' : ' sg-w-sheet-d'));
      m.main.slice(0, 9).forEach(function (it) { var c = chip(it.label + (it.type === 'group' ? '  ▾' : ''), 'sg-w-row'); drop.appendChild(c); if (it === focusItem) { hot = c; } if (it === focusItem && r.kind === 'sub') { it.cols[0] && subRows(drop, it, r.link); hot = drop.lastHot || c; } });
      if (m.main.length > 9) drop.appendChild(chip('+ ' + (m.main.length - 9) + ' more', 'sg-w-row sg-w-dim'));
      if (r.kind === 'action' || r.kind === 'lang') { var a2 = chip(r.kind === 'lang' ? 'Language' : r.link.label, 'sg-w-row sg-w-act'); drop.appendChild(a2); hot = a2; }
      if (r.kind === 'menu') { drop.classList.add('sg-w-outline'); hot = mb; }
      w.appendChild(drop);
    } else if (!mob && (r.kind === 'group' || r.kind === 'sub') && hotItem) {
      drop = mk('div', 'sg-w-drop'); subRows(drop, hotItem, r.link); if (r.kind === 'sub' && drop.lastHot) hot = drop.lastHot; w.appendChild(drop);
    }
    var cur = mk('span', 'sg-w-cursor'); cur.appendChild(svg(IC.pointer)); w.appendChild(cur);
    if (r.kind === 'intro' || r.kind === 'end') { var big = mk('div', 'sg-w-intro'); big.appendChild(mk('b', null, CFG.name)); big.appendChild(mk('span', null, r.kind === 'intro' ? (CFG.tagline || CFG.who || '') : 'You can open this guide again at any time.')); body.textContent = ''; body.appendChild(big); cur.hidden = true; }
    stage.appendChild(w);
    /* place the ring and move the pointer to it */
    requestAnimationFrame(function () {
      if (sheet && drop && drop.classList.contains('sg-w-sheet')) drop.style.top = (msearch ? msearch.offsetTop + msearch.offsetHeight + 4 : head.offsetTop + head.offsetHeight) + 'px';
      if (drop && !sheet && hotItem) { var hi = $$('.sg-w-nav .sg-w-i', w).filter(function (c) { return c.textContent.indexOf(hotItem.label) === 0; })[0]; if (hi) { hi.classList.add('sg-w-open'); var wr = w.getBoundingClientRect(), cr = hi.getBoundingClientRect(); drop.style.left = Math.max(6, Math.min(cr.left - wr.left, wr.width - drop.offsetWidth - 6)) + 'px'; drop.style.top = (cr.bottom - wr.top + 4) + 'px'; } }
      if (!hot) { cur.style.left = '50%'; cur.style.top = '55%'; return; }
      hot.classList.add('sg-w-hot');
      if (hot.scrollIntoView && drop && drop.contains(hot)) { var dr = drop.getBoundingClientRect(), hr2 = hot.getBoundingClientRect(); if (hr2.bottom > dr.bottom) drop.scrollTop += hr2.bottom - dr.bottom + 8; }
      var W = w.getBoundingClientRect(), H = hot.getBoundingClientRect();
      cur.style.left = '50%'; cur.style.top = '60%';
      setTimeout(function () { cur.classList.add('sg-w-move'); cur.style.left = (H.left - W.left + H.width * 0.6) + 'px'; cur.style.top = (H.top - W.top + H.height * 0.55) + 'px'; }, reduce ? 0 : 350);
    });
  }
  function subRows(box, g, want) {
    var n = 0, lim = phone() ? 6 : 9;
    g.cols.forEach(function (col) {
      if (n >= lim && !(want && col.links.indexOf(want) >= 0)) return;
      if (col.h && g.cols.length > 1) box.appendChild(mk('span', 'sg-w-h', col.h));
      col.links.forEach(function (l) {
        if (n >= lim && l !== want) return;
        var c = chip(l.label, 'sg-w-row sg-w-sub' + (here(l.href) ? ' sg-w-here' : '')); box.appendChild(c); n++;
        if (l === want) box.lastHot = c;
      });
    });
  }

  /* ---------- "Help me": what the visitor came to do, linked to pages that are in the menu ---------- */
  function findLink(href) { var hit = allLinks(MODEL).filter(function (x) { return hrefMatch(x.l, href); })[0]; return hit ? hit.l : null; }
  function drawHelp() {
    var p = ui.help; p.textContent = '';
    p.appendChild(mk('p', 'sg-k', 'What would you like to do?'));
    var grid = mk('div', 'sg-ways');
    (CFG.ways || []).forEach(function (w) {
      var links = (w.links || []).map(function (x) { var h = typeof x === 'string' ? x : x.href, l = findLink(h); return l ? { label: (x.label || l.label), href: l.href } : (x.label ? { label: x.label, href: h } : null); }).filter(Boolean);
      if (!links.length) return;
      var c = mk('section', 'sg-way'); c.appendChild(mk('h3', null, w.t)); if (w.d) c.appendChild(mk('p', null, w.d));
      var ul = mk('ul'); links.forEach(function (l) { var li = mk('li'), a = mk('a', null, l.label); a.href = l.href; li.appendChild(a); ul.appendChild(li); }); c.appendChild(ul);
      grid.appendChild(c);
    });
    p.appendChild(grid);
    var more = mk('p', 'sg-help'); more.textContent = 'Not here? ' + (assistantHost() ? 'Ask ' + (CFG.assistant || 'our assistant') + ', or open' : 'Open') + ' Where am I? to see every page in the menu.'; p.appendChild(more);
  }
  function crumbs() {
    var m = MODEL, out = [{ label: 'Home', href: CFG.home || '/' }], hit = null;
    if (here(CFG.home || '/')) return out;
    m.main.forEach(function (i) { if (i.type === 'link' && here(i.href)) hit = [{ label: i.label }]; else if (i.type === 'group') i.cols.forEach(function (c) { c.links.forEach(function (l) { if (!hit && here(l.href)) hit = [{ label: i.label }].concat(c.h && i.cols.length > 1 ? [{ label: c.h }] : []).concat([{ label: l.label }]); }); }); });
    if (!hit) m.actions.concat(m.foot).forEach(function (l) { if (!hit && here(l.href)) hit = [{ label: l.label }]; });
    if (hit && /^home$/i.test(hit[hit.length - 1].label)) hit = null;  /* the front page of a part of the site with its own menu */
    if (!hit) { var t = (document.title || '').split(/ [|·–-] /)[0].trim(); hit = t ? [{ label: t }] : []; }
    return out.concat(hit);
  }

  /* ---------- the site map (always current) ---------- */
  function drawMap() {
    var p = ui.map; p.textContent = '';
    var m = MODEL;
    var bc = mk('nav', 'sg-crumbs'); bc.setAttribute('aria-label', 'Where you are');
    bc.appendChild(svg(IC.here));
    crumbs().forEach(function (c, i, all) { if (i) bc.appendChild(mk('span', 'sg-sep', '›')); if (c.href && i < all.length - 1) { var a = mk('a', null, c.label); a.href = c.href; bc.appendChild(a); } else bc.appendChild(mk('b', null, c.label)); });
    p.appendChild(bc);
    var f = mk('div', 'sg-find'); var lab = mk('label', 'sg-sr', 'Find a page'); lab.htmlFor = 'sg-q';
    var q = mk('input', 'sg-q'); q.id = 'sg-q'; q.type = 'search'; q.placeholder = 'Find a page, for example: ' + (CFG.findHint || 'contact'); q.autocomplete = 'off';
    f.appendChild(svg(IC.search)); f.appendChild(lab); f.appendChild(q); p.appendChild(f);
    var top = mk('div', 'sg-mtop');
    top.appendChild(mk('p', 'sg-k', 'The menu at the top of every page'));
    var strip = mk('div', 'sg-mstrip');
    var lg = mk('span', 'sg-mlogo', CFG.short || CFG.name); strip.appendChild(lg);
    m.main.forEach(function (it, n) {
      var a = it.type === 'group' ? mk('a', 'sg-mi sg-mg', it.label + ' ▾') : mk('a', 'sg-mi', it.label);
      a.href = it.type === 'group' ? '#sg-g' + n : it.href; if (it.type !== 'group' && here(it.href)) a.classList.add('sg-here');
      if (it.type === 'group') a.addEventListener('click', function (e) { e.preventDefault(); var t = $('#sg-g' + n, p); if (t) { t.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); t.classList.add('sg-flash'); setTimeout(function () { t.classList.remove('sg-flash'); }, 1200); } });
      strip.appendChild(a);
    });
    m.actions.forEach(function (it) { var a = mk('a', 'sg-mi sg-ma', it.label); a.href = it.href; strip.appendChild(a); });
    top.appendChild(strip);
    var helpers = mk('p', 'sg-help');
    var bits = [];
    if (m.toggle) bits.push('On a phone, all of this is under the Menu button.');
    if (m.trail) bits.push('Back and Forward under the menu retrace your steps.');
    if (m.lang) bits.push('Language changes the words on every page.');
    if (assistantHost()) bits.push((CFG.assistant || 'The assistant') + ' answers questions in any language.');
    helpers.textContent = bits.join(' '); top.appendChild(helpers);
    p.appendChild(top);
    var grid = mk('div', 'sg-grid');
    var cards = [];
    var loose = m.main.filter(function (i) { return i.type === 'link'; });
    if (loose.length) cards.push({ id: 'sg-top', label: 'Main pages', cols: [{ h: '', links: loose }] });
    m.main.forEach(function (it, n) { if (it.type === 'group') cards.push({ id: 'sg-g' + n, label: it.label, cols: it.cols }); });
    if (m.actions.length || m.foot.length) cards.push({ id: 'sg-foot', label: 'Also on every page', cols: [{ h: 'Buttons', links: m.actions }, { h: 'Bottom of the page', links: m.foot }].filter(function (c) { return c.links.length; }) });
    cards.forEach(function (c) {
      var card = mk('section', 'sg-card'); card.id = c.id;
      var hh = mk('h3', null, c.label); var cnt = c.cols.reduce(function (s, x) { return s + x.links.length; }, 0); hh.appendChild(mk('small', null, cnt + (cnt === 1 ? ' page' : ' pages'))); card.appendChild(hh);
      c.cols.forEach(function (col) {
        if (col.h) card.appendChild(mk('h4', null, col.h));
        var ul = mk('ul');
        col.links.forEach(function (l) { var li = mk('li'), a = mk('a', null, l.label); a.href = l.href; if (here(l.href)) { a.classList.add('sg-here'); a.setAttribute('aria-current', 'page'); var y = mk('em', null, 'You are here'); a.appendChild(y); } li.appendChild(a); ul.appendChild(li); });
        card.appendChild(ul);
      });
      grid.appendChild(card);
    });
    p.appendChild(grid);
    var none = mk('p', 'sg-none', 'No page in the menu matches. Try another word, or ask ' + (CFG.assistant || 'us') + '.'); none.hidden = true; p.appendChild(none);
    q.addEventListener('input', function () {
      var v = norm(q.value), any = false;
      $$('.sg-card', grid).forEach(function (card) {
        var hit = false;
        $$('li', card).forEach(function (li) { var ok = !v || norm(li.textContent).indexOf(v) >= 0 || norm(card.firstChild.textContent).indexOf(v) >= 0; li.hidden = !ok; hit = hit || ok; });
        $$('h4', card).forEach(function (h4) { var ul = h4.nextElementSibling; h4.hidden = ul && !$$('li', ul).some(function (li) { return !li.hidden; }); });
        card.hidden = !hit; any = any || hit;
      });
      top.hidden = !!v; none.hidden = any;
    });
  }

  /* ---------- "show me on this page" ---------- */
  function spotlight(r) {
    var el = r.el;
    if (r.kind === 'assistant') { var a = assistantHost(); el = a && a.fab; }
    if (el && !el.offsetParent && getComputedStyle(el).position !== 'fixed' && MODEL.toggle) el = MODEL.toggle;
    if (!el) return;
    var top = el.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight - 60) el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    var ring = mk('div', 'sg-ring'); document.body.appendChild(ring);
    var lab = mk('div', 'sg-ring-l', tour ? '' : '');
    function place() { var b = el.getBoundingClientRect(); ring.style.left = (b.left - 6) + 'px'; ring.style.top = (b.top - 6) + 'px'; ring.style.width = (b.width + 12) + 'px'; ring.style.height = (b.height + 12) + 'px'; }
    place(); var iv = setInterval(place, 60);
    setTimeout(function () { clearInterval(iv); ring.remove(); }, 3600);
  }

  /* ---------- noticing a lost visitor ---------- */
  function lostWatch() {
    if (CFG.nudge === false || lget('sg-nonudge-' + CFG.site)) return;
    var KEY = 'sg-trail-' + CFG.site, now = Date.now(), trail = [];
    try { trail = JSON.parse(sget(KEY) || '[]'); } catch (_) { }
    trail = trail.filter(function (x) { return now - x.t < 120000; }); trail.push({ p: location.pathname, t: now }); trail = trail.slice(-8); sset(KEY, JSON.stringify(trail));
    var recent = trail.filter(function (x) { return now - x.t < 75000; }), seen = {}, back = 0;
    recent.forEach(function (x, i) { if (seen[x.p] != null && i - seen[x.p] > 1) back++; seen[x.p] = i; });
    if (/not found|404/i.test(document.title) || $('body.e404, .page-404')) return later(1500, 'notfound');
    if (back >= 2 || recent.length >= 6) later(2500, 'bounce');
    var clicks = [];
    document.addEventListener('click', function (e) {
      if (ui.dlg && !ui.dlg.hidden) return;
      var t = e.target;
      if (t.closest && t.closest('a,button,input,select,textarea,label,summary,details,[role="button"],[onclick],[tabindex]:not([tabindex="-1"]),video,audio,.sg-btn,.sg-nudge')) return;
      if (getSelection && String(getSelection()).length) return;
      var n = Date.now(); clicks = clicks.filter(function (c) { return n - c < 6000; }); clicks.push(n);
      if (clicks.length >= 3) { clicks = []; nudge('dead'); }
    }, true);
    var opens = [];
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[aria-expanded], summary');
      if (!t || (ui.dlg && ui.dlg.contains(t)) || t.closest('.sg-btn, #one-bar')) return;
      var n = Date.now(); opens = opens.filter(function (c) { return n - c < 25000; }); opens.push(n);
      if (opens.length >= 5) { opens = []; nudge('menus'); }
    }, true);
  }
  function later(ms, why) { setTimeout(function () { nudge(why); }, ms); }
  function nudge(why) {
    if (ui.nudge || sget('sg-nudged-' + CFG.site) || (ui.dlg && !ui.dlg.hidden) || lget('sg-nonudge-' + CFG.site)) return;
    if (asking()) return holdNudge(why);
    var a = assistantHost(); if (a) { var l = a.root.querySelector('.sg-learn'); if (l) l.classList.add('sg-learn-hot'); }
    var n = mk('div', 'sg-nudge'); n.setAttribute('role', 'status');
    var who = CFG.assistant && a ? CFG.assistant + ' · ' + (CFG.buttonLabel || 'The Way') : (CFG.buttonLabel || 'The Way');
    n.appendChild(mk('b', null, who));
    n.appendChild(mk('p', null, why === 'notfound' ? 'This page is not here. The site map shows every page in the menu, or take the 30-second tour.' : 'Finding your way? This short tour shows how ' + CFG.name + ' works, and the site map lists every page.'));
    var row = mk('div', 'sg-nrow');
    var b1 = mk('button', 'sg-nb', 'Play the 30 s tour'); b1.type = 'button'; b1.addEventListener('click', function () { open('tour', 30); });
    var b2 = mk('button', 'sg-nb sg-nb2', (CFG.ways || []).length ? 'Help me' : 'Where am I?'); b2.type = 'button'; b2.addEventListener('click', function () { open((CFG.ways || []).length ? 'help' : 'map'); });
    var b3 = mk('button', 'sg-nx'); b3.type = 'button'; b3.setAttribute('aria-label', 'No thanks'); b3.appendChild(svg(IC.close));
    b3.addEventListener('click', function () { var k = 'sg-nodis-' + CFG.site, c = +(lget(k) || 0) + 1; lset(k, c); if (c >= 2) lset('sg-nonudge-' + CFG.site, '1'); hideNudge(); });
    row.appendChild(b1); row.appendChild(b2); n.appendChild(row); n.appendChild(b3);
    n.setAttribute('data-one-still', '');  /* the services bar leaves it alone: it finds its own free place */
    n.style.visibility = 'hidden'; document.body.appendChild(n);
    if (!settleNudge(n)) { n.remove(); return holdNudge(why); }
    n.style.visibility = ''; ui.nudge = n; sset('sg-nudged-' + CFG.site, why);
    requestAnimationFrame(function () { n.classList.add('sg-in'); });
    ui.nudgeT = setTimeout(hideNudge, 20000);
    ui.nudgeI = setInterval(function () { if (asking() || !settleNudge(n)) hideNudge(); }, 500);
  }
  function hideNudge() { if (ui.nudge) { ui.nudge.remove(); ui.nudge = null; clearTimeout(ui.nudgeT); clearInterval(ui.nudgeI); } }
  /* Not now: the privacy question is open, or there is no free place. Look again every two seconds, for three minutes at most. */
  function holdNudge(why) {
    if (ui.hold) return;
    ui.held = (ui.held || 0) + 1;
    if (ui.held <= 90) ui.hold = setTimeout(function () { ui.hold = null; nudge(why); }, 2000);
  }
  function each(scope, sel) { return [].slice.call(scope.querySelectorAll(sel)); }
  function shown(e) { var r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0; }
  /* Is the cookie or privacy question on the screen? */
  function asking() {
    return each(document, '[data-cookie-banner],.cookie,[class*="cookie-"],[id*="cookie"],[class*="consent"],[id*="consent"],[role="dialog"][aria-label*="rivacy"],[role="dialog"][aria-label*="ookie"]').some(function (e) {
      return getComputedStyle(e).position === 'fixed' && e.querySelector('button') && shown(e) && e.getBoundingClientRect().height > 60;
    });
  }
  /* The places of everything fixed to the screen, also inside the assistant. */
  function fixedBoxes(own) {
    var out = [];
    (function walk(scope) {
      each(scope, '*').forEach(function (e) {
        if (e.shadowRoot) walk(e.shadowRoot);
        if (own.contains(e)) return;
        var cs = getComputedStyle(e);
        if ((cs.position !== 'fixed' && cs.position !== 'sticky') || !shown(e)) return;
        var parts = cs.pointerEvents !== 'none' ? [e] : each(e, 'a,button,input').filter(function (x) { return getComputedStyle(x).pointerEvents !== 'none' && shown(x); });
        parts.forEach(function (x) { out.push(x.getBoundingClientRect()); });
      });
    })(document.body);
    return out;
  }
  /* The lowest place, left or right, where the offer covers nothing fixed: not the bar, the assistant, nor a notice. */
  function settleNudge(n) {
    var w = n.offsetWidth, h = n.offsetHeight, gap = 10, boxes = fixedBoxes(n), from = 0, to = innerWidth, best = null;
    boxes.forEach(function (b) {  /* a sidebar takes its width away */
      if (b.height < innerHeight * 0.8 || b.width > innerWidth * 0.4) return;
      if (b.left <= 1) from = Math.max(from, b.right);
      if (b.right >= innerWidth - 1) to = Math.min(to, b.left);
    });
    [from + gap, to - gap - w].forEach(function (x) {
      var y = innerHeight - gap, inWay = [1];
      while (inWay.length && y - h > gap) {
        inWay = boxes.filter(function (b) { return b.left < x + w && b.right > x && b.top < y && b.bottom > y - h; });
        if (inWay.length) y = Math.min.apply(null, inWay.map(function (b) { return b.top; })) - gap;
      }
      if (!inWay.length && (!best || y > best.y)) best = { x: x, y: y };
    });
    if (!best) return false;
    n.style.left = Math.round(best.x) + 'px'; n.style.bottom = Math.round(innerHeight - best.y) + 'px';
    return true;
  }

  /* ---------- start ---------- */
  function brand() {
    var r = document.documentElement.style, c = CFG.colors || {};
    [['--sg-ink', c.ink], ['--sg-acc', c.acc], ['--sg-soft', c.soft], ['--sg-on', c.on], ['--sg-paper', c.paper], ['--sg-font', CFG.font], ['--sg-radius', CFG.radius]].forEach(function (p) { if (p[1]) r.setProperty(p[0], p[1]); });
  }
  function init(cfg) {
    CFG = cfg || {};
    if (CFG.skip && new RegExp(CFG.skip).test(location.pathname)) return;
    if (!document.querySelector('link[href$="site-guide.css"]')) { var l = mk('link'); l.rel = 'stylesheet'; l.href = CSS; document.head.appendChild(l); }
    MODEL = readMenu();
    if (!MODEL.nav && !CFG.always) { if (document.getElementById('one-bar')) addButton(); return; }  /* an app screen or a form: the button leads to the map on the home page */
    brand(); addButton();
    if (location.hash === OPEN) open('map');
    var tries = 0; (function hook() { if (!hookAssistant() && ++tries < 20) setTimeout(hook, 500); else placeButton(); })();
    lostWatch();
    addEventListener('resize', function () { if (tour && ui.cur === 'tour') go(tour.i); });
    window.SiteGuide = { open: open, close: close, tour: function (n) { open('tour', n || 30); }, map: function () { open('map'); }, menu: function () { return readMenu(); } };
  }
  function boot() { init(CONFIG); }
  var CONFIG = /*SG-CONFIG*/{
 "site": "hfl",
 "name": "House for Learning",
 "short": "House for Learning",
 "domain": "houseforlearning.com",
 "who": "For learners, teams and institutions: short technical courses, blended learning and career pathways.",
 "tagline": "Short units, pathways and live classes that train the head, the heart and the hands.",
 "assistant": "Loka",
 "barLabel": "Find my way",
 "colors": {
  "ink": "#1d3550",
  "acc": "#d0732f",
  "soft": "#f3f0e6",
  "on": "#ffffff",
  "paper": "#ffffff"
 },
 "font": "\"Literata\",Georgia,serif",
 "nav": "#site-nav",
 "findHint": "pathways",
 "steps": [
  {
   "k": "intro",
   "at": 30,
   "t": "Welcome to House for Learning",
   "d": "Short technical courses, blended learning and career pathways. Here is how to find your way in under a minute."
  },
  {
   "k": "group:Learn",
   "at": 30,
   "t": "Looking for a course? Open Learn",
   "d": "The course catalogue, all courses, learning tracks and career pathways are under Learn."
  },
  {
   "k": "href:join.html",
   "at": 30,
   "t": "Ready to start? Join",
   "d": "Create your account in five short steps. Your learning record saves every step."
  },
  {
   "k": "assistant",
   "at": 30,
   "t": "Ask Loka, in any language",
   "d": "Type or speak your question. Loka points you to the right course, page or person."
  },
  {
   "k": "guide",
   "at": 30,
   "t": "Lost? Find my way is always here",
   "d": "Press Find my way in the services bar (Map on a phone) to see where you are, search every page in the menu, or play this tour again."
  },
  {
   "k": "href:catalogue.html",
   "at": 60,
   "t": "The catalogue in one place",
   "d": "Nine subject families and short units of 5 to 90 minutes, with who each is for."
  },
  {
   "k": "href:career-pathways.html",
   "at": 60,
   "t": "Plan a career, not just a course",
   "d": "Career pathways show the courses that lead to a role, step by step."
  },
  {
   "k": "group:Organisations",
   "at": 60,
   "t": "Training a team or an institution?",
   "d": "Organisations covers team programmes, technical academies, sectors and how to partner with us."
  },
  {
   "k": "href:login.html",
   "at": 60,
   "t": "Members log in here",
   "d": "See your own page: your plan and your learning record."
  },
  {
   "k": "group:Membership",
   "at": 90,
   "t": "How membership works",
   "d": "Membership explains joining, credits, credentials and payments."
  },
  {
   "k": "group:Products",
   "at": 90,
   "t": "Studio, platform and marketplace",
   "d": "Products lists every offer, including the Studio and the marketplace."
  },
  {
   "k": "group:Help",
   "at": 90,
   "t": "Need help? Open Help",
   "d": "Support, questions and answers, safety and contact. A person is always one step away."
  },
  {
   "k": "lang",
   "at": 90,
   "t": "Read in your language",
   "d": "Language changes the words on every page."
  }
 ],
 "ways": [
  {
   "t": "Find my sector",
   "d": "Training for your sector or segment.",
   "links": [
    "sectors.html",
    "training-by-segment.html",
    "academies.html"
   ]
  },
  {
   "t": "Find my level",
   "d": "Tracks and pathways from first steps to advanced.",
   "links": [
    "learning-tracks.html",
    "pathways.html",
    "career-pathways.html"
   ]
  },
  {
   "t": "Help me buy",
   "d": "Membership, joining and payments.",
   "links": [
    "membership.html",
    "join.html",
    "payments.html",
    "products.html"
   ]
  },
  {
   "t": "Help me learn",
   "d": "Courses, the catalogue and live sessions.",
   "links": [
    "catalogue.html",
    "courses.html",
    "webinars.html",
    "how-learning-works.html"
   ]
  },
  {
   "t": "Help me create",
   "d": "Author and build in the Studio.",
   "links": [
    "studio/index.html",
    "platform.html"
   ]
  },
  {
   "t": "Help me work",
   "d": "Workplace, services and partnering.",
   "links": [
    "workplace.html",
    "services.html",
    "partner.html"
   ]
  }
 ]
}/*SG-END*/;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
