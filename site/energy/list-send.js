/* "Send to the team" for My list (HFL Energy and HFL Network pages, Ajan side only).
   The box that holds the form carries this site's own settings:
     data-desk     where the request is saved (this site's own contact desk)
     data-topic    the desk topic
     data-privacy  this site's privacy notice
     data-contact  this site's contact page
     data-mail     the team's address, only where the site already shows one
   Used as: ListSend.mount(box, {title, count(), text(), sent()}) and ListSend.copy(text, statusElement, box). */
window.ListSend = (function () {
  'use strict';
  var MAX = 3900; // the desk keeps 4,000 characters of a message; never let it cut a list short in silence
  var typed = { name: '', email: '', mobile: '' }; // kept while the page is open, so redrawing the list loses nothing
  var busy = false, done = null;

  function el(tag, attrs, text) {
    var x = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { x.setAttribute(k, attrs[k]); });
    if (text) x.textContent = text;
    return x;
  }
  // Where a copied request can go: the real address where the site shows one, else the contact page.
  function where(p, box, lead) {
    var mail = box.getAttribute('data-mail');
    p.textContent = '';
    p.appendChild(document.createTextNode(lead + (mail ? ' Paste it into an email to ' : ' Paste it into the form on our ')));
    p.appendChild(mail ? el('a', { href: 'mailto:' + mail }, mail) : el('a', { href: box.getAttribute('data-contact') }, 'contact page'));
    p.appendChild(document.createTextNode('.'));
  }
  function copy(text, p, box) {
    function byHand() {
      where(p, box, 'Select and copy the text below.');
      var t = el('textarea', { readonly: '', rows: '6', 'aria-label': 'Request text' });
      t.value = text; p.appendChild(t); t.select();
    }
    if (!navigator.clipboard || !navigator.clipboard.writeText) return byHand();
    navigator.clipboard.writeText(text).then(function () { where(p, box, 'Copied.'); }, byHand);
  }
  function post(box, o) {
    var message = o.text() + (typed.mobile ? '\nPhone: ' + typed.mobile : '');
    if (message.length > MAX) return Promise.reject({ say: 'Your list is too long for one request. Please remove some lines and send it in two parts.' });
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, 45000);
    return fetch(box.getAttribute('data-desk'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: stop ? stop.signal : undefined,
      body: JSON.stringify({ name: typed.name, email: typed.email, mobile: typed.mobile, topic: box.getAttribute('data-topic'), brand: o.title,
        message: message, page: location.pathname, site: location.hostname, consent: true, website: '' })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        var ref = j.reference || j.ref;
        if (r.ok && ref) return ref;
        throw { say: r.status >= 400 && r.status < 500 && j.error ? j.error : '' };
      });
    }).finally(function () { clearTimeout(timer); });
  }
  function field(form, name, label, type, auto, required) {
    var l = el('label', {}, label), i = el('input', { name: name, type: type, autocomplete: auto, maxlength: name === 'email' ? '200' : name === 'mobile' ? '40' : '120' });
    if (required) i.required = true;
    i.value = typed[name];
    i.addEventListener('input', function () { typed[name] = i.value.trim(); });
    l.appendChild(i); form.appendChild(l);
  }
  function mount(box, o) {
    box.textContent = '';
    if (done) {
      var ok = el('div', { 'class': 'ls-ok', role: 'status', tabindex: '-1' });
      ok.appendChild(el('b', {}, 'Sent. The team has your list.'));
      var p = el('p', {}, 'Your reference is ');
      p.appendChild(el('strong', {}, done.ref));
      p.appendChild(document.createTextNode('. We will reply to ' + done.email + '.'));
      ok.appendChild(p); box.appendChild(ok);
      return ok;
    }
    if (!o.count()) return null;
    var form = el('form', { 'class': 'ls-form' });
    field(form, 'name', 'Your name', 'text', 'name', true);
    field(form, 'email', 'Email', 'email', 'email', true);
    field(form, 'mobile', 'Phone with country code (optional)', 'tel', 'tel', false);
    var agree = el('p', { 'class': 'ls-note' }, 'By sending, you agree that the team may use these details to reply to you. ');
    agree.appendChild(el('a', { href: box.getAttribute('data-privacy') }, 'Privacy notice'));
    form.appendChild(agree);
    var btn = el('button', { type: 'submit', 'class': 'btn' }, busy ? 'Sending...' : 'Send to the team');
    btn.disabled = busy;
    form.appendChild(btn);
    var status = el('p', { 'class': 'ls-status', role: 'status' });
    form.appendChild(status);
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (busy) return;
      if (!typed.name) { status.textContent = 'Please write your name.'; return; }
      busy = true; btn.disabled = true; btn.textContent = 'Sending...'; status.textContent = '';
      post(box, o).then(function (ref) {
        busy = false; done = { ref: ref, email: typed.email };
        o.sent(); // clears the list and redraws, which shows the confirmation
        var shown = document.querySelector('.ls-ok'); if (shown) shown.focus();
      }, function (e) {
        busy = false; btn.disabled = false; btn.textContent = 'Send to the team';
        if (!form.isConnected) { form = mount(box, o); if (!form) return; status = form.querySelector('.ls-status'); } // the list was redrawn meanwhile
        if (e && e.say) status.textContent = e.say;
        else where(status, box, 'Sorry, that did not send. Your list is still here. Try again, or press Copy request text.');
      });
    });
    box.appendChild(form);
    return form;
  }
  return { mount: mount, copy: copy, reset: function () { done = null; } };
})();
