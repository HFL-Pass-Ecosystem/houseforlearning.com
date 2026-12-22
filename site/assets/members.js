/* Members: Log In, Sign up, reset and the My page view. Talks only to /api/auth (no keys or tokens in the browser). */
(function () {
  var api = '/api/auth';
  /* After sign-in, go back to the page the member came from (for example a course) instead of always My page. */
  var NEXT_RE = /^[a-z0-9][a-z0-9._-]{0,120}\.html$/i;
  (function () {
    var m = /[?&]next=([^&]*)/.exec(location.search); if (!m) return;
    try { var v = decodeURIComponent(m[1]); if (NEXT_RE.test(v)) localStorage.setItem('hfl_next', JSON.stringify({ u: v, t: Date.now() })); } catch (e) { /* no storage */ }
  })();
  function takeNext() {
    try { var d = JSON.parse(localStorage.getItem('hfl_next') || 'null'); localStorage.removeItem('hfl_next'); if (d && NEXT_RE.test(d.u) && Date.now() - d.t < 3600000) return d.u; } catch (e) { /* none */ }
    return 'members.html';
  }
  function call(body) {
    return fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; }); });
  }
  function show(f, msg, bad) {
    var s = f.querySelector('.form-status'); if (!s) return;
    s.textContent = msg; s.hidden = false; s.className = 'form-status' + (bad ? ' bad' : ''); s.focus();
  }
  function val(f, n) { var el = f.elements[n]; return el && el.value ? el.value : ''; }
  function offline(f, d) {
    show(f, d.status === 503 || !d.status ? 'The members area is not switched on yet. Please write to us on the Contact page.' : (d.error || 'Something went wrong. Please try again.'), true);
  }
  /* The email link opened in this same browser signs this browser in; this tab then moves on too.
     On another device, the member types the 6-digit code from the email here. */
  var watching = null;
  function watchSignIn() {
    clearInterval(watching);
    // Clear any stale hfl_in from an ended session first; it is only a yes/no UI hint and holds no sign-in.
    // Otherwise the first poll tick would see the old flag and move this tab away before the code box is used.
    document.cookie = 'hfl_in=; Max-Age=0; Path=/';
    var n = 0;
    watching = setInterval(function () {
      if (++n > 240) { clearInterval(watching); return; }
      if (/(?:^|; )hfl_in=1/.test(document.cookie)) { clearInterval(watching); location.href = takeNext(); }
    }, 2500);
  }
  /* The code box signs in by itself as soon as 6 digits are in (typed, pasted or filled in by the phone or computer). */
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el || el.id !== 'v-code') return;
    var f = el.form; if (!f || f.getAttribute('data-sent') === el.value) return;
    if (/^\s*\d{3}\s?\d{3}\s*$/.test(el.value)) { f.setAttribute('data-sent', el.value); if (f.requestSubmit) f.requestSubmit(); else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }
  });
  document.addEventListener('submit', function (e) {
    var f = e.target, kind = f && f.getAttribute && f.getAttribute('data-member');
    if (!kind) return;
    e.preventDefault();
    var btn = f.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
    var body = { action: kind, code: val(f, 'code'), email: val(f, 'email'), password: val(f, 'password'), name: val(f, 'name'), website: val(f, 'website') };
    show(f, 'One moment...', false);
    call(body).then(function (d) {
      if (btn) btn.disabled = false;
      if ((kind === 'login' || kind === 'verify') && d.ok) { location.href = takeNext(); return; }
      if (d.message) { show(f, d.message, false); if (kind === 'magic') { watchSignIn();
          var cf = document.querySelector('[data-code-form]');
          if (cf) { cf.elements.email.value = body.email; cf.hidden = false; }
        }
        if (kind === 'signup' || kind === 'magic') f.reset(); return; }
      offline(f, d);
    }).catch(function () { if (btn) btn.disabled = false; offline(f, {}); });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-reset]'); if (!b) return;
    var f = b.form, em = val(f, 'email');
    if (!em) { show(f, 'Type your email above first, then press Forgot password.', true); return; }
    call({ action: 'reset', email: em }).then(function (d) { d.message ? show(f, d.message, false) : offline(f, d); });
  });
  /* One-tap options: show only the ones that are switched on. */
  var ot = document.getElementById('onetap');
  if (ot) {
    call({ action: 'config' }).then(function (d) {
      var on = d.providers || [], any = false;
      [].forEach.call(ot.querySelectorAll('[data-oauth]'), function (b) { if (on.indexOf(b.getAttribute('data-oauth')) > -1) { b.hidden = false; any = true; } });
      var f = ot.querySelector('[data-email-only]'); if (f && on.indexOf('email') > -1) { f.hidden = false; any = true; }
      if (!any || d.status === 503 || !d.status) ot.hidden = true;
    }).catch(function () { ot.hidden = true; });
    ot.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-oauth]'); if (!b) return;
      call({ action: 'oauth', provider: b.getAttribute('data-oauth') }).then(function (d) {
        if (d.url) location.href = d.url;
        else { var s = document.getElementById('onetap-status'); s.textContent = 'That option is not available yet.'; s.hidden = false; }
      });
    });
  }
  /* Landing page after Google, Microsoft or an email link. */
  var cb = document.getElementById('auth-callback');
  if (cb) {
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    var tok = h.get('access_token');
    history.replaceState(null, '', location.pathname);
    if (!tok) { cb.textContent = 'This link did not work. Please go back and try again.'; }
    else call({ action: 'session', access_token: tok, refresh_token: h.get('refresh_token') || '' }).then(function (d) {
      if (!d.ok) { cb.textContent = d.error || 'Please try again.'; return; }
      location.replace(takeNext());
    });
  }
  var box = document.getElementById('my-page');
  if (box) {
    call({ action: 'me' }).then(function (d) {
      var out = box.querySelector('[data-out]');
      if (d.status === 401 || d.status === 503 || !d.status) { document.cookie = 'hfl_in=; Max-Age=0; Path=/'; location.href = 'login.html'; return; }
      out.querySelector('[data-name]').textContent = d.name || d.email;
      out.querySelector('[data-email]').textContent = d.email;
      out.querySelector('[data-plan]').textContent = d.plan;
      out.querySelector('[data-since]').textContent = d.since ? new Date(d.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
      box.querySelector('[data-wait]').hidden = true; out.hidden = false;
    }).catch(function () { location.href = 'login.html'; });
    var lo = document.getElementById('logout');
    if (lo) lo.addEventListener('click', function () { call({ action: 'logout' }).then(function () { location.href = 'index.html'; }); });
  }
})();
