/* My spaces: asks this site's own server where the signed-in person stands, and opens the members pages when they may enter. */
(function () {
  var box = document.getElementById('my-spaces'); if (!box) return;
  var say = box.querySelector('[data-say]'), form = box.querySelector('form'), first = true;
  var WORDS = {
    open: ['Your access is ready. Opening your spaces...'],
    'new': ['You do not have access to the members pages yet. Ask, and our team will check your request. We will use the name and email of your login.', 'new'],
    asked: ['Thank you. Your request has reached our team. Come back to this page once it is approved.'],
    waiting: ['Your request is waiting for our team. Come back to this page once it is approved.'],
    connect: ['There is already an account for the members pages with your email. Connect it once, and your usual login will open it from then on.', 'connect'],
    wrong: ['That name or password did not work.', 'connect'],
    slow: ['Too many tries. Please wait ten minutes.'],
    own: ['Your account has staff access or a 6-digit code, so it uses its own sign-in.', 'own'],
    closed: ['Your access to the members pages is closed. Please contact us if you think this is a mistake.'],
    confirm: ['Please confirm your email address first. Open the message we sent when you signed up.'],
    login: ['Please log in first.', 'login'],
    off: ['My spaces is not open yet.'],
    down: ['The members pages are not answering just now.', 'retry']
  };
  function show(state) {
    var w = WORDS[state] || WORDS.down;
    say.textContent = w[0];
    say.className = 'form-status' + (state === 'wrong' || state === 'down' || state === 'slow' ? ' bad' : '');
    [].forEach.call(box.querySelectorAll('[data-for]'), function (el) { el.hidden = el.getAttribute('data-for') !== w[1]; });
    /* These addresses exist only while the members pages are switched on, so they become links only when needed. */
    if (w[1] === 'connect' || w[1] === 'own') [].forEach.call(box.querySelectorAll('[data-members]'), function (el) { el.href = el.getAttribute('data-members'); });
    if (!first) say.focus();
    first = false;
    if (state === 'open') location.replace('/members/layers');
  }
  function call(body) {
    [].forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = true; });
    return fetch('/api/member-spaces', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return r.status === 401 ? 'login' : r.status === 503 ? 'off' : d.state || 'down'; }); })
      .catch(function () { return 'down'; })
      .then(function (s) { [].forEach.call(box.querySelectorAll('button'), function (b) { b.disabled = false; }); show(s); });
  }
  box.querySelector('[data-ask]').addEventListener('click', function () { say.textContent = 'One moment...'; call({ action: 'ask' }); });
  box.querySelector('[data-retry]').addEventListener('click', function () { say.textContent = 'One moment...'; call({ action: 'status' }); });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var f = form.elements, body = { action: 'link', user: f.user.value, password: f.password.value, website: f.website.value };
    f.password.value = '';
    say.textContent = 'One moment...';
    call(body);
  });
  call({ action: 'status' });
})();
