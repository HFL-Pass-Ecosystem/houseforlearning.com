/* Find my way, House for Learning member area: the "You are here" strip, the map and the guided way.
   Words: way-data.json. Pages and links: way-map.js, made by tools/make_way_map.py. Runs on every member page; keeps only the chosen place, for this tab. */
(function () {
  'use strict';
  var W = window.HFL_WAY, d = document, BASE = '/member-home/', MAP = BASE + 'way/', KEY = 'hfl.way', NS = 'http://www.w3.org/2000/svg';
  if (!W) return;
  var ICONS = {
    here: 'M12 22s7-7.5 7-13a7 7 0 00-14 0c0 5.500 7 13 7 13zM12 11.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', finish: 'M5 22V4M5 4h13l-3 4.500 3 4.500H5', done: 'M5 12.500l4.500 4.500L19 7.500', next: 'M5 12h14M13 6l6 6-6 6',
    map: 'M9 4L3 6.500v13L9 17l6 2.500 6-2.500v-13L15 6.500 9 4zM9 4v13M15 6.500v13', person: 'M12 11a4 4 0 100-8 4 4 0 000 8M4 21c1-8 15-8 16 0', team: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7M2 20c1-7 13-7 14 0M16 4.500a3.500 3.500 0 010 6.500M18.500 14c2 1 3 3 3.500 6',
    learn: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5', calendar: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5', ask: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5', award: 'M12 14a5 5 0 100-10 5 5 0 000 10M9 13l-1.500 8 4.500-2.500 4.500 2.500L15 13',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', search: 'M10.500 17a6.500 6.500 0 100-13 6.500 6.500 0 000 13M15.500 15.500L21 21', cart: 'M3 4h3l2.500 11h9L20 7H7M9.500 20a1 1 0 100-2 1 1 0 000 2M17 20a1 1 0 100-2 1 1 0 000 2', pay: 'M3 6h18v12H3zM3 10h18M7 15h4',
    pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', check: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5', tool: 'M14 7a4 4 0 015-3l-2.500 2.500 1 1L20 5a4 4 0 01-5 5L7 18a2 2 0 01-3-3z', chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
    box: 'M3 7.500L12 3l9 4.500v9L12 21l-9-4.500zM3 7.500l9 4.500 9-4.500M12 12v9', truck: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6 19a2 2 0 100-4 2 2 0 000 4M18 19a2 2 0 100-4 2 2 0 000 4', door: 'M6 3h12v18H6zM15 12h.01M3 21h18', star: 'M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z',
    card: 'M3 5h18v14H3zM8 12a2 2 0 100-4 2 2 0 000 4M5.500 16c.5-3 4.500-3 5 0M14 10h4M14 14h4', home: 'M3 11l9-8 9 8M6 9v12h12V9', mic: 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4' };
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function icon(n) { return '<svg class="wf-i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[n] + '"/></svg>'; }
  function name(p) { return W.pages[p].n; }
  function known(p) { return Object.prototype.hasOwnProperty.call(W.pages, p) ? p : ''; }
  function goal(v) {  // the chosen place; blocked storage only means that the guide does not follow
    try { if (v === undefined) return known(sessionStorage.getItem(KEY)); if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch (x) { return ''; }
  }
  function here() {
    var p = location.pathname.replace(/index\.html$/, ''), v = window.HFLHome && window.HFLHome.view();
    return known(p === BASE && v && v !== 'home' ? BASE + '#/' + v : p);
  }

  // the shortest way over links that are really there: [[address, words to press, in the menu?], ...]; [] when already there, null when there is none
  function way(from, to) {
    var back = {}, line = [from], i, out = [];
    back[from] = 1;
    if (from === to) return out;
    for (i = 0; i < line.length; i++) {
      var p = line[i], menu = p === BASE || p.indexOf('#') > 0 ? W.menu : {}, links = W.pages[p].l;
      var list = Object.keys(menu).map(function (q) { return [q, menu[q], true]; }).concat(Object.keys(links).map(function (q) { return [q, links[q], false]; }));
      for (var j = 0; j < list.length; j++) {
        var q = list[j][0];
        if (back[q]) continue;
        back[q] = [p, list[j]]; line.push(q);
        if (q === to) { while (back[q] !== 1) { out.unshift(back[q][1]); q = back[q][0]; } return out; }
      }
    }
    return null;
  }

  // ---- the strip ----
  function place(at) {
    for (var i = 0; i < W.data.processes.length; i++) for (var n = 0; n < W.data.processes[i].steps.length; n++)
      if (W.data.processes[i].steps[n].at.indexOf(at.slice(BASE.length)) >= 0) return [W.data.processes[i], n];
  }
  function zone(at) { return W.data.zones.filter(function (z) { return z.at.indexOf(at.slice(BASE.length)) >= 0; })[0]; }
  function truth(at) { return at.indexOf('/tools/') > 0 ? 'Test version. Your work stays in this browser.' : 'This screen shows samples for now.'; }
  function finder(at) { return '<a class="wf-find" href="' + MAP + '?from=' + encodeURIComponent(at) + '">' + icon('map') + '<span>Find my way</span></a>'; }
  function strip(at) {
    var hit = at !== BASE && place(at);
    if (!hit) return '<nav class="wf wf-place" aria-label="You are here"><p class="wf-top">' + icon('here') + '<span>You are here: ' + e(zone(at).name) + ', <strong>' + e(name(at)) + '</strong></span></p>' + finder(at) + '</nav>';
    var steps = hit[0].steps, now = hit[1], s = steps[now];
    function to(x) { var a = x.at.length ? BASE + x.at[0] : ''; return a === at ? '' : a; }
    var row = steps.map(function (x, n) {
      var a = n === now ? '' : to(x), who = x.who === 'you' ? 'You' : x.by;
      var inner = '<span class="wf-dot">' + icon(n === now ? 'here' : n === steps.length - 1 ? 'finish' : x.icon) + '</span><span class="wf-name">' + e(x.name) + '</span>' + (n === now ? '<span class="wf-vh">. You are here</span>' : '');
      return '<li class="' + (n === now ? 'is-now' : n < now ? 'is-past' : 'is-next') + (x.who === 'you' ? '' : ' is-other') + '"' + (n === now ? ' aria-current="step"' : '') + ' title="' + e(who + ': ' + x.do) + '">' + (a ? '<a href="' + a + '">' + inner + '</a>' : '<span class="wf-off">' + inner + '</span>') + '</li>';
    }).join('');
    var follow = steps.slice(now + 1).filter(to)[0];
    return '<nav class="wf" data-journey="' + e(hit[0].id) + '" data-step="' + (now + 1) + '" aria-label="Where you are"><div class="wf-line"><p class="wf-top"><strong>' + e(hit[0].name) + '</strong> <span>Step ' + (now + 1) + ' of ' + steps.length + '<span class="wf-nowname">: ' + e(s.name) + '</span></span></p>'
      + '<ol class="wf-steps">' + row + '</ol>' + finder(at) + '</div><div class="wf-more">' + (s.before ? '<p class="wf-side"><b>Already done</b> ' + e(s.before) + '</p>' : '')
      + '<p class="wf-now"><span class="wf-who">' + icon('person') + 'Your turn</span> <span>' + e(s.do) + ' <small>' + truth(at) + '</small></span></p>' + (s.after ? '<p class="wf-side"><b>After that</b> ' + e(s.after) + '</p>' : '')
      + (s.before || s.after ? '<button type="button" class="wf-stop wf-tell" aria-expanded="false" aria-label="More: what is done before and after">More</button>' : '')  // phones only: there the two notes wait behind this button
      + (follow ? '<a class="wf-go" href="' + to(follow) + '"><span>Next: ' + e(follow.name) + '</span>' + icon('next') + '</a>' : '') + '</div></nav>';
  }
  function target(step) {  // the thing to press, marked where it stands
    if (step[2]) { window.HFLHome.showAll(); return d.querySelector('.side .item[data-v="' + (step[0] === BASE ? 'home' : step[0].split('#/')[1] || step[0].split('/')[3]) + '"]'); }
    return Array.prototype.filter.call(d.querySelectorAll('body a[href]'), function (a) { return !a.closest('.wf-wrap') && a.href.replace(/index\.html$/, '') === location.origin + step[0]; })[0];
  }
  function guide(at, to) {
    var w = way(at, to);
    if (!w) { goal(''); return ''; }
    if (!w.length) { goal(''); return '<p class="wf wf-arrived" role="status">' + icon('done') + '<strong>You have arrived: ' + e(name(to)) + '.</strong></p>'; }
    var t = target(w[0]);
    if (t) t.setAttribute('data-wf-target', '');
    return '<nav class="wf is-walking" aria-label="Your way"><p class="wf-top">' + icon('here') + '<span>You are here: <strong>' + e(name(at)) + '</strong></span></p><div class="wf-more"><p class="wf-now" role="status"><span><strong>On your way to ' + e(name(to)) + '.</strong> '
      + (w.length === 1 ? 'Last step' : w.length + ' steps to go') + ': ' + (w[0][2] ? 'in the menu' : 'on this page') + ', press <strong>' + e(w[0][1]) + '</strong>.</span></p><a class="wf-go" href="' + w[0][0] + '"><span>' + e(w[0][1]) + '</span>' + icon('next') + '</a><button type="button" class="wf-stop">Stop</button></div></nav>';
  }
  var box;
  function show() {
    var at = here(), to = goal(), g;
    if (!at) return;
    if (!box) {
      box = d.createElement('div'); box.className = 'wf-wrap';
      var home = d.getElementById('content');
      if (location.pathname.replace(/index\.html$/, '') === BASE && home) home.parentNode.insertBefore(box, home); else d.body.insertBefore(box, d.body.firstChild);
    }
    Array.prototype.forEach.call(d.querySelectorAll('[data-wf-target]'), function (n) { n.removeAttribute('data-wf-target'); });
    g = to ? guide(at, to) : '';
    box.innerHTML = g.indexOf('is-walking') > 0 ? g : g + strip(at);
    var full = getComputedStyle(d.body);  // a tool that fills the screen keeps its room: one line only
    if (box.parentNode === d.body && (full.overflowY === 'hidden' || full.display === 'flex')) box.classList.add('wf-slim');
    var tell = box.querySelector('.wf-tell');
    if (tell) tell.onclick = function () { tell.setAttribute('aria-expanded', String(box.classList.toggle('wf-told'))); };
    var stop = box.querySelector('.is-walking .wf-stop');
    if (stop) stop.onclick = function () { goal(''); show(); box.querySelector('a').focus(); };
  }

  // ---- the map page ----
  function words(p) { return (name(p) + ' ' + (W.menu[p] || '') + ' ' + (W.data.words[p.slice(BASE.length)] || '')).toLowerCase(); }
  function search(q) {
    var skip = ' i want to the a my go me where is show find see ', list = (q.toLowerCase().match(/[^\s.,?!]+/g) || []).filter(function (w) { return skip.indexOf(' ' + w + ' ') < 0; });
    function has(w, t) { return (' ' + t).indexOf(' ' + w) >= 0; }  // from the start of a word
    return Object.keys(W.pages).map(function (p, i) { return [list.filter(function (w) { return has(w, words(p)); }).length, list.filter(function (w) { return has(w, name(p).toLowerCase()); }).length, -i, p]; })
      .filter(function (x) { return x[0]; }).sort(function (a, b) { return b[0] - a[0] || b[1] - a[1] || b[2] - a[2]; }).slice(0, 8).map(function (x) { return x[3]; });
  }
  function mapPage(root) {
    var q = new URLSearchParams(location.search), from = known(q.get('from')) || BASE, to = known(q.get('to')), ask = (q.get('q') || '').slice(0, 80), w = to ? way(from, to) : null, on = (w || []).map(function (s) { return s[0]; });
    function link(p) { return '?from=' + encodeURIComponent(from) + '&amp;to=' + encodeURIComponent(p); }
    var h = '<form class="wf-search" role="search"><input type="hidden" name="from" value="' + e(from) + '"><label class="wf-vh" for="wf-q">Where do you want to go?</label><input id="wf-q" name="q" type="search" maxlength="80" autocomplete="off" placeholder="Where do you want to go?" value="' + e(ask) + '"><button class="wf-go" type="submit">Search</button></form>';
    if (to) {
      h += '<section class="wf-way" aria-labelledby="wf-way-t"><h2 id="wf-way-t">The way to ' + e(name(to)) + '</h2>';
      if (w && w.length) h += '<ol><li class="is-start"><span class="wf-dot">' + icon('here') + '</span><span>You are at <strong>' + e(name(from)) + '</strong></span></li>' + w.map(function (s, i) {
        var end = i === w.length - 1;
        return '<li' + (end ? ' class="is-end"' : '') + '><span class="wf-dot">' + (end ? icon('finish') : i + 1) + '</span><span>' + (s[2] ? 'In the menu' : 'On that page') + ', press <strong>' + e(s[1]) + '</strong><small>You ' + (end ? 'arrive at ' : 'are then at ') + e(name(s[0])) + '</small></span></li>';
      }).join('') + '</ol><p class="wf-acts"><a class="wf-go" id="wf-walk" href="' + e(from) + '">Guide me there</a> <a class="wf-stop" href="' + e(to) + '">Go straight there</a> <a href="?from=' + encodeURIComponent(from) + '">Choose another place</a></p>';
      else h += '<p>You are already there. <a class="wf-go" href="' + e(to) + '">Back to the page</a></p>';
      h += '</section>';
    }
    if (ask) {
      var hits = search(ask);
      h += '<section class="wf-hits"><h2>Best matches for &ldquo;' + e(ask) + '&rdquo;</h2>' + (hits.length ? '<ul>' + hits.map(function (p) { return '<li><a href="' + link(p) + '">' + e(name(p)) + '</a></li>'; }).join('') + '</ul>' : '<p>Nothing by that name. Try another word, or choose from the map.</p>') + '</section>';
    }
    h += '<div class="wf-map" id="wf-map"><div class="wf-zones">' + W.data.zones.map(function (z, i) {
      return '<section class="wf-zone wf-c' + i % 8 + '"><h2>' + icon(z.icon) + e(z.name) + '</h2><ul>' + z.at.map(function (a) {
        var p = BASE + a, n = on.indexOf(p), k = p === to ? ['is-goal', icon('finish'), 'You want to go here'] : p === from ? ['is-here', icon('here'), 'You are here'] : n >= 0 ? ['is-way', '<b>' + (n + 1) + '</b>', 'On your way'] : ['', '', ''];
        return '<li><a href="' + link(p) + '" data-p="' + e(p) + '" class="' + k[0] + '">' + k[1] + '<span>' + e(name(p)) + '</span>' + (k[2] ? '<em>' + k[2] + '</em>' : '') + '</a></li>';
      }).join('') + '</ul></section>';
    }).join('') + '</div><p id="wf-none" hidden>Nothing by that name on the map. Try another word.</p></div>';
    root.innerHTML = h;
    var map = d.getElementById('wf-map'), input = d.getElementById('wf-q'), go = d.getElementById('wf-walk');
    function each(s, r, f) { Array.prototype.forEach.call(r.querySelectorAll(s), f); }
    if (go) go.onclick = function () { goal(to); };
    function draw() {
      var old = map.querySelector('.wf-path'), at = [];
      if (old) old.remove();
      if (on.length) [from].concat(on).forEach(function (p) {
        var a = Array.prototype.filter.call(map.querySelectorAll('a[data-p]'), function (n) { return n.dataset.p === p && n.offsetParent; })[0], x, y, n;
        if (!a) return;
        for (n = a, x = a.offsetWidth / 2, y = a.offsetHeight / 2; n && n !== map; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
        at.push([x, y]);
      });
      if (at.length < 2) return;
      var svg = d.createElementNS(NS, 'svg'), path = d.createElementNS(NS, 'path');
      svg.setAttribute('class', 'wf-path'); svg.setAttribute('aria-hidden', 'true');
      path.setAttribute('d', at.map(function (p, i) { return i ? 'L' + p[0] + ' ' + at[i - 1][1] + 'L' + p[0] + ' ' + p[1] : 'M' + p[0] + ' ' + p[1]; }).join(''));
      svg.appendChild(path); map.appendChild(svg);
    }
    input.oninput = function () {
      var list = input.value.toLowerCase().split(/\s+/).filter(Boolean), left = 0;
      each('.wf-zone', map, function (z) {
        var n = 0;
        each('a[data-p]', z, function (a) { var ok = list.every(function (w) { return words(a.dataset.p).indexOf(w) >= 0; }); a.parentNode.hidden = !ok; if (ok) n++; });
        z.hidden = !n; left += n;
      });
      d.getElementById('wf-none').hidden = left > 0; draw();
    };
    var Talk = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (Talk) {
      var mic = d.createElement('button');
      mic.type = 'button'; mic.className = 'wf-mic'; mic.innerHTML = icon('mic'); mic.setAttribute('aria-pressed', 'false'); mic.setAttribute('aria-label', 'Say where you want to go'); mic.title = 'Say where you want to go. Your browser turns the speech into text.';
      var ear = null;  /* listening now: a second press stops it */
      mic.onclick = function () {
        if (ear) { var was = ear; ear = null; mic.setAttribute('aria-pressed', 'false'); was.abort(); return; }
        var t = new Talk(); t.lang = d.documentElement.lang || 'en';
        t.onresult = function (ev) { input.value = ev.results[0][0].transcript.replace(/[.?!]+$/, ''); input.form.submit(); };
        t.onend = t.onerror = function () { if (ear === t) { ear = null; mic.setAttribute('aria-pressed', 'false'); } };
        ear = t; mic.setAttribute('aria-pressed', 'true'); t.start();
      };
      input.form.insertBefore(mic, input.form.lastElementChild);
    }
    draw(); window.addEventListener('resize', draw); window.addEventListener('load', draw);
  }

  var root = d.getElementById('way-map-page');
  if (root) mapPage(root);
  else if (d.getElementById('content') && window.HFLHome) { d.addEventListener('hfl:view', show); if (window.HFLHome.view()) show(); }
  else show();
})();
