/* My courses: enrolled and past enrolments from HFLAccess (access.js), every course from assets/levels/catalogue.json, favourites and
   nicknames in this browser (localStorage hfl_portal), and a "Request access" form that only prepares a Pending Approvals row.
   Nothing here grants a role, publishes, shares or sends anything. */
(function () {
  var KEY = 'hfl_portal', PER = 50, MCVA = { not_drafted: '-', draft: 'M', checked: 'C', validated: 'V', approved: 'A' };
  function $(id) { return document.getElementById(id); }
  function pload() { try { var d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; d.fav = d.fav || {}; d.nick = d.nick || {}; return d; } catch (x) { return { fav: {}, nick: {} }; } }
  function psave(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (x) {} }
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* calendar-quarter terms (data/portal/terms.json, provisional): same rule as tools/portal_core.term_of */
  function termOf(ms) {
    var d = new Date(ms), y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3) + 1;
    var end = new Date(Date.UTC(y, 3 * q, 0));
    return { name: y + ' Term ' + q, end: end.getUTCFullYear() + '-' + pad(end.getUTCMonth() + 1) + '-' + pad(end.getUTCDate()) };
  }
  function today() { var d = new Date(); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function gates(c) { if (!c) return '-'; return ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'].map(function (l) { return MCVA[c.levels[l].status] || '-'; }).join(' '); }
  function approved(c) { if (!c) return 0; var k = 0; for (var l in c.levels) if (c.levels[l].status === 'approved') k++; return k; }
  function made(c) { var k = 0; for (var l in c.levels) if (c.levels[l].status !== 'not_drafted') k++; return k; }

  var P = pload(), CAT = null, BYPAGE = {}, page = 0;

  function favButton(key, title) {
    var b = el('button', null, 'mc-fav');
    b.type = 'button';
    function paint() { var on = !!P.fav[key]; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-label', (on ? 'Remove ' : 'Add ') + title + (on ? ' from favourites' : ' to favourites')); }
    b.addEventListener('click', function () { if (P.fav[key]) delete P.fav[key]; else P.fav[key] = 1; psave(P); paint(); if ($('mc-fav').checked) drawAll(); });
    paint();
    return b;
  }
  function nickCell(key, title) {
    var td = el('td'), span = el('span', P.nick[key] || ''), b = el('button', P.nick[key] ? 'Rename' : 'Add', 'mc-link');
    b.type = 'button'; b.setAttribute('aria-label', 'Nickname for ' + title);
    b.addEventListener('click', function () {
      var i = el('input'); i.value = P.nick[key] || ''; i.maxLength = 40; i.setAttribute('aria-label', 'Nickname for ' + title);
      var ok = el('button', 'Save', 'mc-link'); ok.type = 'button';
      function done() { var v = i.value.trim(); if (v) P.nick[key] = v; else delete P.nick[key]; psave(P); drawMine(); }
      ok.addEventListener('click', done); i.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); done(); } });
      td.textContent = ''; td.appendChild(i); td.appendChild(ok); i.focus();
    });
    td.appendChild(span); td.appendChild(document.createTextNode(' ')); td.appendChild(b);
    return td;
  }
  function drawMine() {
    var A = window.HFLAccess, d = A ? A.load() : {}, now = today(), cur = [], past = [];
    Object.keys(d).forEach(function (k) {
      var r = d[k]; if (!r || !r.paid) return;
      var t = termOf(r.paidAt || Date.now()), done = (r.done || []).length, tot = r.total || 0;
      var row = { key: k, r: r, t: t, c: BYPAGE[k], done: done, tot: tot };
      ((tot && done >= tot) || t.end < now ? past : cur).push(row);
    });
    function fill(tbl, list) {
      var tb = tbl.tBodies[0]; tb.textContent = '';
      list.sort(function (a, b) { return (P.fav[b.key] ? 1 : 0) - (P.fav[a.key] ? 1 : 0) || (b.r.paidAt || 0) - (a.r.paidAt || 0); });
      list.forEach(function (x) {
        var title = (x.c && x.c.title) || x.r.title || x.key, tr = el('tr'), td = el('td');
        td.appendChild(favButton(x.key, title)); tr.appendChild(td);
        var th = el('th'); th.scope = 'row'; var a = el('a', title); a.href = x.key; th.appendChild(a); tr.appendChild(th);
        tr.appendChild(nickCell(x.key, title));
        tr.appendChild(el('td', x.t.name));
        tr.appendChild(el('td', 'Learner'));
        tr.appendChild(el('td', x.c ? 'Yes, ' + approved(x.c) + ' of 7 levels approved' : 'Yes'));
        tr.appendChild(el('td', x.tot ? x.done + ' of ' + x.tot + ' units' : 'Not started'));
        tr.appendChild(el('td', gates(x.c), 'mc-gates'));
        tb.appendChild(tr);
      });
      tbl.hidden = !list.length;
    }
    fill($('mc-enrolled'), cur); fill($('mc-past'), past);
    var s = $('mc-state');
    s.textContent = cur.length || past.length ? cur.length + ' enrolled, ' + past.length + ' past. ' + (A && A.mode === 'server' ? 'Kept in your member account.' : 'Kept in this browser.')
      : 'You are not enrolled in any courses yet. Pick one below and open its page to join.';
  }
  function rows() {
    var q = $('mc-q').value.trim().toLowerCase(), col = $('mc-col').value, fav = $('mc-fav').checked, sort = $('mc-sort').value;
    var list = CAT.courses.filter(function (c) {
      return (!q || c.title.toLowerCase().indexOf(q) !== -1 || c.course_id.indexOf(q) !== -1) && (!col || c.collection === col) && (!fav || P.fav[c.page]);
    });
    var by = {
      title: function (a, b) { return a.title.localeCompare(b.title); },
      'title-desc': function (a, b) { return b.title.localeCompare(a.title); },
      collection: function (a, b) { return a.collection.localeCompare(b.collection) || a.title.localeCompare(b.title); },
      wave: function (a, b) { return (a.wave || 'Z').localeCompare(b.wave || 'Z') || a.title.localeCompare(b.title); },
      ready: function (a, b) { return made(b) - made(a) || approved(b) - approved(a) || a.title.localeCompare(b.title); }
    };
    return list.sort(by[sort] || by.title);
  }
  function drawAll() {
    var list = rows(), pages = Math.max(1, Math.ceil(list.length / PER)), d = window.HFLAccess ? window.HFLAccess.load() : {};
    if (page >= pages) page = pages - 1;
    var tb = $('mc-all').tBodies[0]; tb.textContent = '';
    list.slice(page * PER, page * PER + PER).forEach(function (c) {
      var tr = el('tr'), td = el('td'); td.appendChild(favButton(c.page, c.title)); tr.appendChild(td);
      var th = el('th'); th.scope = 'row'; var a = el('a', c.title); a.href = c.page; th.appendChild(a); tr.appendChild(th);
      tr.appendChild(el('td', c.collection)); tr.appendChild(el('td', c.wave || '-'));
      tr.appendChild(el('td', c.pathway ? c.pathway.name : 'Not linked yet'));
      tr.appendChild(el('td', gates(c), 'mc-gates'));
      var r = d[c.page]; tr.appendChild(el('td', r && r.paid ? 'Enrolled' : '-'));
      tb.appendChild(tr);
    });
    $('mc-n').textContent = list.length + (list.length === 1 ? ' course' : ' courses');
    $('mc-page').textContent = 'Page ' + (page + 1) + ' of ' + pages;
    $('mc-prev').disabled = page === 0; $('mc-next').disabled = page >= pages - 1;
  }
  function wireFind() {
    ['mc-q', 'mc-col', 'mc-sort', 'mc-fav'].forEach(function (id) { $(id).addEventListener(id === 'mc-q' ? 'input' : 'change', function () { page = 0; drawAll(); }); });
    $('mc-q').form.addEventListener('submit', function (ev) { ev.preventDefault(); });
    $('mc-prev').addEventListener('click', function () { if (page > 0) { page--; drawAll(); } });
    $('mc-next').addEventListener('click', function () { page++; drawAll(); });
  }
  /* Same key as tools/portal_core.idem('approval', action, target, role, scope, requested_by) */
  function idem(parts) {
    var data = new TextEncoder().encode(parts.join('|'));
    return crypto.subtle.digest('SHA-256', data).then(function (h) {
      return 'IK-' + Array.prototype.map.call(new Uint8Array(h), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join('').slice(0, 20);
    });
  }
  function wireRequest() {
    var f = $('mc-req'); if (!f) return;
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var code = $('mc-code').value.trim().toUpperCase(), role = $('mc-role').value, scope = $('mc-scope').value.trim() || '*', why = $('mc-why').value.trim(), msg = $('mc-req-msg'), out = $('mc-req-out');
      out.hidden = true;
      if (!/^[LATU]-\d{4}$/.test(code)) { msg.textContent = 'Use your member code, like L-0001.'; return; }
      if (/@|\d{8,}/.test(why)) { msg.textContent = 'Please leave out emails and phone numbers.'; return; }
      if (scope !== '*' && !CAT.courses.some(function (c) { return c.course_id === scope; })) { msg.textContent = 'That course id is not in the catalogue. Leave it empty for all courses.'; return; }
      if (!window.crypto || !crypto.subtle) { msg.textContent = 'This browser cannot prepare the request. Please ask an admin.'; return; }
      idem(['approval', 'permission_grant', code, role, scope, code]).then(function (k) {
        var row = { Title: ('permission_grant ' + role + ' ' + code), ApprovalId: 'APR-' + k.slice(3, 15), ActionType: 'permission_grant', Target: code, RequestedBy: code,
          RequestedRole: role, Scope: scope, Reason: why, RequestedAtUtc: new Date().toISOString().slice(0, 19) + 'Z', Status: 'Pending', DecidedBy: '', DecidedAtUtc: '', IdempotencyKey: k };
        out.textContent = JSON.stringify(row, null, 1); out.hidden = false;
        msg.textContent = 'Your request is ready. Send it to an admin, who files it in the Approvals list. You get the role only after someone else approves it.';
      });
    });
  }
  function drawCommunities(p) {
    var ul = $('mc-comm'); if (!ul || !p) return;
    Object.keys(p.communities || {}).forEach(function (k) { var c = p.communities[k], li = el('li'), a = el('a', c.name || k); a.href = c.url; li.appendChild(a); ul.appendChild(li); });
  }
  function start() {
    if (!$('mc-all')) return;
    fetch('assets/levels/catalogue.json').then(function (r) { return r.json(); }).then(function (c) {
      CAT = c; c.courses.forEach(function (x) { BYPAGE[x.page] = x; });
      wireFind(); wireRequest(); drawAll();
      var go = function () { drawMine(); drawAll(); };
      if (window.HFLAccess && window.HFLAccess.ready) window.HFLAccess.ready.then(go); else go();
    }).catch(function () { $('mc-state').textContent = 'The course list could not load. Try again, or browse every course by level.'; });
    fetch('assets/portal/portal.json').then(function (r) { return r.json(); }).then(drawCommunities).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
