/* LMS screens: join and test pay, final check, certificate, My courses, facilitator report. One script, chosen by <main data-lms="...">.
   Talks to /api/lms through HFLAccess (assets/access.js). Text is always set with textContent. */
(function () {
  var main = document.querySelector('main[data-lms]'); if (!main) return;
  var kind = main.getAttribute('data-lms'); if (kind === 'author' || kind === 'play' || kind === 'board' || kind === 'home' || kind === 'plan' || kind === 'manuals' || kind === 'find' || kind === 'record' || kind === 'timelog') return; /* these two have their own scripts */
  var box = document.getElementById('lms-box'), A = window.HFLAccess;
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function link(h, t, c) { var a = el('a', c || 'btn', t); a.href = h; return a; }
  function q(n) { var m = new RegExp('[?&]' + n + '=([^&]*)').exec(location.search); return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : ''; }
  function say(msg, bad) { var p = el('p', 'acc-msg' + (bad ? ' bad' : ''), msg); p.setAttribute('role', 'status'); return p; }
  function bar(c, t) { var w = el('div', 'acc-prog'); w.setAttribute('role', 'progressbar'); w.setAttribute('aria-valuemin', '0'); w.setAttribute('aria-valuemax', String(t)); w.setAttribute('aria-valuenow', String(c)); var s = el('span'); s.setAttribute('data-w', String(t ? Math.round(100 * c / t) : 0)); w.appendChild(s); return w; }
  function dt(v) { try { return new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; } }
  function when(v) { try { return new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }
  function num(v) { return typeof v === 'number' && isFinite(v); }
  /* The rule for final-check tries, as the server reports it (state.check): how many tries in 24 hours, and what is shown after a try. */
  function tryRule(ck) {
    ck = ck || {}; var n = ck.triesPerDay, f = ck.feedback || 'marks';
    var a = n > 0 ? 'You have ' + n + (n === 1 ? ' try' : ' tries') + ' in any 24 hours.' : 'You may try again as often as you like.';
    var b = f === 'result' ? ' After a try you are told only whether you passed, so read the modules again before another try.' : f === 'score' ? ' After a try you see your score, but not which answers were right.' : '';
    return a + b;
  }
  function signin() { box.appendChild(el('p', '', 'Sign in first.')); box.appendChild(link('login.html', 'Sign in')); }
  /* One clear way in when a member has no course yet: a ready test course, then the full list. */
  var TRY = 'course-eu-01.html';
  function tryFirst(msg) {
    if (msg) box.appendChild(el('p', '', msg));
    box.appendChild(el('p', '', A.test ? 'Quickest way to try it: open the test course below, press Join this course at the top, choose bank or UPI and press the test payment button, then tick Done at step 1.' : 'Choose a course from the list. The first part of every course is free to read. Then press Ask to join this course at the top.'));
    var row = el('p'); row.appendChild(link(TRY, A.test ? 'Open the test course' : 'Open a first course')); var b = link('courses-all.html', 'Browse all courses', 'btn btn-ghost'); b.style.marginLeft = '14px'; row.appendChild(b); box.appendChild(row);
  }
  function needServer(what) {
    box.appendChild(say('To ' + what + ', please sign in with your member account. Without it, this browser can only keep your place, not grades or certificates.', true));
    box.appendChild(link('login.html', 'Member sign in'));
  }
  A.ready.then(function () { A.paint && A.paint(); run(); });

  function run() {
    box.textContent = '';
    if (kind === 'verify') return certificate();
    if (kind === 'pay' && !A.test) return ask();
    if (!A.signedIn()) return signin();
    if (kind === 'quiz' && A.mode !== 'server') { practice(); A.paint && A.paint(); return; }
    ({ pay: pay, quiz: quiz, courses: courses, reports: reports })[kind] && ({ pay: pay, quiz: quiz, courses: courses, reports: reports })[kind]();
    A.paint && A.paint();
  }

  /* ---------- ask to join: until payment opens, a request to our team. site.js sends every form.contact to /api/messages and shows the reference. ---------- */
  function ask() {
    var c = q('course'), t = (q('t') || '').slice(0, 160);
    if (c && c.indexOf('.') < 0) c += '.html';
    if (!/^[a-z0-9._-]+\.html$/i.test(c)) { tryFirst('No course was chosen yet.'); return; }
    t = t || c;
    box.appendChild(el('h3', '', t));
    box.appendChild(el('p', '', 'Send this short request and our team answers you by email. You pay nothing now, and we do not ask for card or bank details here.'));
    var f = el('form', 'contact'); f.method = 'post'; f.action = '#';
    f.setAttribute('data-offline', ''); f.setAttribute('data-subject', 'Join a course'); f.setAttribute('aria-label', 'Ask to join: ' + t);
    function hid(name, value) { var i = el('input'); i.type = 'hidden'; i.name = name; i.value = value; f.appendChild(i); }
    hid('topic', ('Join a course: ' + t).slice(0, 200)); hid('Course', t); hid('Course page', c);
    var trap = el('div', 'vh'); trap.setAttribute('aria-hidden', 'true'); var tl = el('label', '', 'Leave this empty'); tl.htmlFor = 'j-website'; var ti = el('input'); ti.id = 'j-website'; ti.name = 'website'; ti.type = 'text'; ti.tabIndex = -1; ti.autocomplete = 'off'; trap.appendChild(tl); trap.appendChild(ti); f.appendChild(trap);
    function field(id, label, node, name, need) { var w = el('div', 'field'), l = el('label', '', label); l.htmlFor = id; node.id = id; node.name = name; node.required = !!need; w.appendChild(l); w.appendChild(node); f.appendChild(w); return node; }
    var n = field('j-name', 'Full name', el('input'), 'name', true); n.type = 'text'; n.autocomplete = 'name'; n.maxLength = 120;
    var m = field('j-email', 'Email', el('input'), 'email', true); m.type = 'email'; m.autocomplete = 'email'; m.maxLength = 200;
    var d = field('j-details', 'Anything we should know? (optional)', el('textarea'), 'details', false); d.maxLength = 2000;
    var l = el('label', 'check'), k = el('input'), s = el('span', '', 'I agree that House for Learning may contact me about this request. I have read the '), p = link('privacy.html', 'Privacy notice'); p.className = ''; k.type = 'checkbox'; k.name = 'consent'; k.required = true; s.appendChild(p); s.appendChild(document.createTextNode('.')); l.appendChild(k); l.appendChild(s); f.appendChild(l);
    var row = el('div'), b = el('button', 'btn', 'Send my request'); b.type = 'submit'; row.appendChild(b); var back = link(c, 'Back to the course'); back.className = ''; back.style.marginLeft = '14px'; row.appendChild(back); f.appendChild(row);
    var out = el('p', 'form-status'); out.setAttribute('role', 'status'); out.tabIndex = -1; out.hidden = true; f.appendChild(out);
    box.appendChild(f);
  }

  /* ---------- join and test pay: our test addresses only ---------- */
  function pay() {
    var c = q('course'), t = q('t') || c, n = parseInt(q('n'), 10) || 0;
    if (c && c.indexOf('.') < 0) c += '.html';
    if (!/^[a-z0-9._-]+\.html$/i.test(c)) { tryFirst('No course was chosen yet.'); return; }
    box.appendChild(el('h3', '', 'Join: ' + t));
    box.appendChild(el('p', '', 'Pay by bank transfer or UPI. In this test no payment is taken: press the button to pretend you have paid. Test only. No real money is taken.'));
    var f = el('fieldset', 'acc-fs'); f.appendChild(el('legend', '', 'How you would pay'));
    [['bank', 'Bank transfer (details are shown here when payments go live)'], ['upi', 'UPI (details are shown here when payments go live)']].forEach(function (o, i) {
      var l = el('label', 'acc-opt'), r = el('input'); r.type = 'radio'; r.name = 'method'; r.value = o[0]; r.checked = i === 0; l.appendChild(r); l.appendChild(document.createTextNode(' ' + o[1])); f.appendChild(l);
    });
    box.appendChild(f);
    var lab = el('label', 'acc-opt', 'Payment reference (optional) '), ref = el('input'); ref.type = 'text'; ref.maxLength = 40; ref.name = 'ref'; lab.appendChild(ref); box.appendChild(lab);
    var b = el('button', 'btn', 'I have paid (test)'); b.type = 'button';
    var out = el('div'); out.setAttribute('aria-live', 'polite');
    b.addEventListener('click', function () {
      b.disabled = true; out.textContent = '';
      var m = box.querySelector('input[name=method]:checked').value;
      A.enrol(c, t, n, m, ref.value).then(function (ok) {
        if (ok) { out.appendChild(say('You are in. Opening your course...')); setTimeout(function () { location.href = c; }, 400); } else { b.disabled = false; out.appendChild(say('Joining did not work. Please try again.', true)); }
      }).catch(function () { b.disabled = false; out.appendChild(say('Joining did not work. Please try again.', true)); });
    });
    box.appendChild(b); var back = link(c, 'Back to the course', ''); back.style.marginLeft = '14px'; box.appendChild(back); box.appendChild(out);
    if (A.mode !== 'server') box.appendChild(say('Test mode: your place is kept in this browser only.'));
  }

  /* ---------- final check ---------- */
  function quiz() {
    var c = q('course'); if (!/^[a-z0-9._-]+\.html$/i.test(c)) { box.appendChild(say('Choose a course first.')); return; }
    if (A.mode !== 'server') return needServer('take the final check');
    var en = ((A.server || {}).enrolments || []).filter(function (e) { return e.course === c; })[0];
    if (!en) { box.appendChild(say('Join this course first.', true)); box.appendChild(link(c, 'Open the course')); return; }
    var authored = /^author-[0-9a-f]{20}\.html$/.test(c), authoredCourseId = '';
    A.call({ action: 'assessment', course: c }).then(function (x) {
      if (x.status !== 200 || !x.assessment) throw 0;
      authoredCourseId = x.courseId || '';
      return { title: x.assessment.title, pass: x.assessment.pass, questions: x.assessment.questions, version: x.version };
    }).then(function (z) {
      box.appendChild(el('h3', '', 'Final check: ' + (z.title || en.title)));
      var done = (en.done || []).length;
      var ck = (A.server || {}).check || {};
      box.appendChild(el('p', '', 'Answer every question. You need ' + z.pass + '% to pass. ' + tryRule(ck) + ' Units done: ' + done + ' of ' + en.total + '.'));
      if (en.quiz) box.appendChild(el('p', 'note', num(en.quiz.pct) ? 'Your best so far: ' + en.quiz.pct + '%' + (en.quiz.passed ? ' (passed)' : '') + '.' : 'Not passed yet.'));
      var back = function () { return link(authored ? 'learn.html?c=' + encodeURIComponent(c) : c, 'Back to the course', 'btn btn-ghost'); };
      var certBtn = function (out) { var cb = el('button', 'btn', 'Get my certificate'); cb.type = 'button'; cb.addEventListener('click', function () { A.call({ action: 'certificate', course: c }).then(function (y) { if (y.certificate) location.href = 'certificate.html?code=' + encodeURIComponent(y.certificate.code); else { out.appendChild(say(y.error || 'Please try again.', true)); if (authored && authoredCourseId && /required assignment/i.test(y.error || '')) out.appendChild(link('assignments.html?course=' + encodeURIComponent(authoredCourseId), 'Open practical assignments', 'btn btn-ghost')); } }); }); return cb; };
      /* A member who has already passed does not need another try to reach the certificate. */
      var passedBefore = !!(en.quiz && en.quiz.passed);
      if (passedBefore) {
        var got = el('div'); got.setAttribute('aria-live', 'polite');
        if (done >= en.total) { got.appendChild(say('You have passed this final check. You do not need another try.')); got.appendChild(certBtn(got)); }
        else got.appendChild(say('You have passed this final check. Finish every unit (' + done + ' of ' + en.total + ' done) to receive your certificate.'));
        box.appendChild(got);
      }
      if (ck.triesPerDay > 0 && en.triesLeft === 0) {
        if (!passedBefore) box.appendChild(say('You have had ' + ck.triesPerDay + (ck.triesPerDay === 1 ? ' try' : ' tries') + ' at this final check in the last 24 hours.' + (en.nextTryAt ? ' Your next try opens on ' + when(en.nextTryAt) + '.' : '') + ' Read the modules again before then.', true));
        box.appendChild(back()); return;
      }
      if (ck.triesPerDay > 0 && num(en.triesLeft)) box.appendChild(el('p', 'note', 'Tries left in this 24 hours: ' + en.triesLeft + '.'));
      var form = el('form'); form.noValidate = true;
      var T0 = Date.now(), W = { hidden: 0, paste: 0, copy: 0, fullscreenExit: 0, blur: 0 };
      document.addEventListener('visibilitychange', function () { if (document.hidden) W.hidden++; });
      window.addEventListener('blur', function () { W.blur++; });
      form.addEventListener('paste', function () { W.paste++; }); form.addEventListener('copy', function () { W.copy++; });
      document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement) W.fullscreenExit++; });
      z.questions.forEach(function (qq, i) {
        var fs = el('fieldset', 'acc-fs'); fs.setAttribute('data-q', String(i)); fs.appendChild(el('legend', '', (i + 1) + '. ' + qq.q));
        qq.o.forEach(function (o, k) { var l = el('label', 'acc-opt'), r = el('input'); r.type = 'radio'; r.name = 'q' + i; r.value = String(k); l.appendChild(r); l.appendChild(document.createTextNode(' ' + o)); fs.appendChild(l); });
        form.appendChild(fs);
      });
      var go = el('button', 'btn', 'Submit my answers'); go.type = 'submit'; form.appendChild(go);
      var res = el('div'); res.setAttribute('aria-live', 'polite');
      var shut = false; /* true once no try is open: the button has gone, and the Enter key must not send the form either */
      form.addEventListener('submit', function (e) {
        e.preventDefault(); if (shut) return; res.textContent = '';
        var ans = [], miss = 0;
        z.questions.forEach(function (_, i) { var r = form.querySelector('input[name=q' + i + ']:checked'); if (!r) miss++; ans.push(r ? +r.value : -1); });
        if (miss) { res.appendChild(say('Please answer all ' + z.questions.length + ' questions. ' + miss + ' left.', true)); return; }
        go.disabled = true;
        A.call({ action: 'quiz', course: c, assessment_version: z.version, answers: ans, integrity: { seconds: Math.round((Date.now() - T0) / 1000), hidden: W.hidden, paste: W.paste, copy: W.copy, fullscreenExit: W.fullscreenExit, blur: W.blur } }).then(function (x) {
          go.disabled = false;
          var opens = function (y) { return y.nextTryAt ? ' Your next try opens on ' + when(y.nextTryAt) + '.' : ''; };
          if (x.status !== 200) {
            res.appendChild(say((x.error || 'Something went wrong. Please try again.') + (x.status === 429 ? opens(x) : ''), true));
            if (x.status === 429) { shut = true; go.remove(); en.triesLeft = 0; en.nextTryAt = x.nextTryAt || null; } /* no try is open: the button goes, so nobody presses one that does nothing */
            return;
          }
          /* Marks for each question come back only when the check is passed, or where the owner has chosen marks after every try. */
          var marks = Array.isArray(x.right), scored = num(x.pct);
          Array.prototype.forEach.call(form.querySelectorAll('fieldset'), function (fs, i) { fs.classList.toggle('acc-right', marks && !!x.right[i]); fs.classList.toggle('acc-wrong', marks && !x.right[i]); });
          var told = scored ? 'You scored ' + x.score + ' of ' + x.max + ' (' + x.pct + '%). ' : '', last = !x.passed && x.triesLeft === 0;
          if (x.passed) told += 'Passed.';
          else if (last) told += 'Not passed yet: you need ' + x.pass + '%. That was your last try for now.' + opens(x) + (marks ? ' Check the marked questions before then.' : ' Read the modules again before then.');
          else told += 'Not passed yet: you need ' + x.pass + '%.' + (marks ? ' Check the marked questions and try again.' : ' Read the modules again before your next try.') + (num(x.triesLeft) ? ' Tries left in this 24 hours: ' + x.triesLeft + '.' : '');
          res.appendChild(say(told, !x.passed));
          var was = en.quiz || {}; en.quiz = { passed: !!(x.passed || was.passed) };
          if (scored || num(was.pct)) en.quiz.pct = Math.max(scored ? x.pct : 0, num(was.pct) ? was.pct : 0);
          if (num(x.triesLeft)) { en.triesLeft = x.triesLeft; en.nextTryAt = x.nextTryAt || null; }
          if (last) { shut = true; go.remove(); }
          if (x.passed) {
            if (done >= en.total) res.appendChild(certBtn(res));
            else res.appendChild(say('Finish every unit (' + done + ' of ' + en.total + ' done) to receive your certificate.'));
          }
          res.scrollIntoView({ block: 'nearest' });
        });
      });
      box.appendChild(form); box.appendChild(res); box.appendChild(back());
    }).catch(function () { box.appendChild(say('This course has no final check yet.', true)); box.appendChild(link(c, 'Back to the course')); });
  }

  /* ---------- practice final check (test mode: the course was joined in this browser, the member database is not switched on yet).
     The server marks the answers (answers never reach the browser) but saves nothing; the best score is kept in this browser. ---------- */
  function practice() {
    var c = q('course'); if (!/^[a-z0-9._-]+\.html$/i.test(c)) { box.appendChild(say('Choose a course first.')); return; }
    var all = A.load(), rec = all[c];
    if (!rec || !rec.paid) { box.appendChild(say('Join this course first.', true)); box.appendChild(link(c, 'Open the course')); return; }
    A.call({ action: 'practice', course: c, probe: true }).catch(function () { return {}; }).then(function (p) {
      if (p.status === 403) { box.appendChild(say(p.error || 'Practice marking is closed. Sign in with your member account to take the final check.', true)); box.appendChild(link('login.html', 'Member sign in')); box.appendChild(document.createTextNode(' ')); box.appendChild(link(c, 'Back to the course', 'btn btn-ghost')); return null; }
      return fetch('assets/quiz/' + encodeURIComponent(c) + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); });
    }).then(function (z) {
      if (!z) return;
      var title = z.title || rec.title || c, done = (rec.done || []).length, total = rec.total || 0;
      box.appendChild(say('Practice mode: your answers are marked, and your result is kept in this browser only. Certificates with a check code start when the member database is switched on.'));
      box.appendChild(el('h3', '', 'Final check: ' + title));
      box.appendChild(el('p', '', 'Answer every question. You need ' + z.pass + '% to pass. You may try again as often as you like. Units done: ' + done + ' of ' + total + '.'));
      if (rec.practice) box.appendChild(el('p', 'note', 'Your best so far: ' + rec.practice.pct + '%' + (rec.practice.passed ? ' (passed)' : '') + '.'));
      var form = el('form'); form.noValidate = true;
      z.questions.forEach(function (qq, i) {
        var fs = el('fieldset', 'acc-fs'); fs.setAttribute('data-q', String(i)); fs.appendChild(el('legend', '', (i + 1) + '. ' + qq.q));
        qq.o.forEach(function (o, k) { var l = el('label', 'acc-opt'), r = el('input'); r.type = 'radio'; r.name = 'q' + i; r.value = String(k); l.appendChild(r); l.appendChild(document.createTextNode(' ' + o)); fs.appendChild(l); });
        form.appendChild(fs);
      });
      var go = el('button', 'btn', 'Submit my answers'); go.type = 'submit'; form.appendChild(go);
      var res = el('div'); res.setAttribute('aria-live', 'polite');
      form.addEventListener('submit', function (e) {
        e.preventDefault(); res.textContent = '';
        var ans = [], miss = 0;
        z.questions.forEach(function (_, i) { var r = form.querySelector('input[name=q' + i + ']:checked'); if (!r) miss++; ans.push(r ? +r.value : -1); });
        if (miss) { res.appendChild(say('Please answer all ' + z.questions.length + ' questions. ' + miss + ' left.', true)); return; }
        go.disabled = true;
        A.call({ action: 'practice', course: c, answers: ans }).then(function (x) {
          go.disabled = false;
          if (x.status !== 200 || !x.right) { res.appendChild(say(x.error || 'The marking service is not reachable just now. Please try again in a moment.', true)); return; }
          Array.prototype.forEach.call(form.querySelectorAll('fieldset'), function (fs, i) { fs.classList.toggle('acc-right', !!x.right[i]); fs.classList.toggle('acc-wrong', !x.right[i]); });
          res.appendChild(say('You scored ' + x.score + ' of ' + x.max + ' (' + x.pct + '%). ' + (x.passed ? 'Passed.' : 'Not passed yet: you need ' + x.pass + '%. Check the marked questions and try again.'), !x.passed));
          var d = A.load(), r0 = d[c] || rec, best = r0.practice || { pct: 0, passed: false };
          r0.practice = { pct: Math.max(best.pct, x.pct), passed: !!(best.passed || x.passed), at: best.passed && !x.passed ? best.at : Date.now() }; d[c] = r0; A.save(d);
          if (x.passed) {
            if (done >= total && total > 0) res.appendChild(practiceCert(title, x.pct));
            else res.appendChild(say('Finish every unit (' + done + ' of ' + total + ' done) to see your practice certificate.'));
          }
          res.scrollIntoView({ block: 'nearest' });
        });
      });
      box.appendChild(form); box.appendChild(res);
      if (rec.practice && rec.practice.passed && done >= total && total > 0) box.appendChild(practiceCert(title, rec.practice.pct));
      box.appendChild(link(c, 'Back to the course', 'btn btn-ghost'));
    }).catch(function () { box.appendChild(say('This course has no final check yet.', true)); box.appendChild(link(c, 'Back to the course')); });
  }
  function practiceCert(title, pct) {
    var card = el('div', 'cert practice-cert');
    var badge = el('img', 'cert-badge');
    badge.src = '/assets/brand/hfl-assessment-badge.svg';
    badge.alt = 'House for Learning assessment and achievement badge';
    badge.width = 144; badge.height = 144;
    card.appendChild(badge);
    card.appendChild(el('p', 'cert-k', 'House for Learning'));
    card.appendChild(el('h3', '', 'Practice certificate'));
    card.appendChild(el('p', '', 'This shows that the final check of'));
    card.appendChild(el('p', 'cert-course', title));
    card.appendChild(el('p', '', 'was passed with ' + pct + '% on ' + dt(Date.now()) + '.'));
    card.appendChild(el('p', 'note', 'Practice only: kept in this browser, with no check code. Your real certificate, with a code anyone can check, is issued when the member database is switched on.'));
    var pb = el('button', 'btn btn-ghost', 'Print or save'); pb.type = 'button'; pb.addEventListener('click', function () { window.print(); }); card.appendChild(pb);
    return card;
  }

  /* ---------- certificate (public: anyone with the code can check it) ---------- */
  function certificate() {
    var code = q('code').toUpperCase();
    if (!code) { box.appendChild(say('Type a certificate code to check it.')); var f = el('form'), i = el('input'); i.name = 'code'; i.placeholder = 'HFL-XXXX-XXXX-XXXX'; i.setAttribute('aria-label', 'Certificate code'); var b = el('button', 'btn', 'Check'); b.type = 'submit'; f.appendChild(i); f.appendChild(b); f.addEventListener('submit', function (e) { e.preventDefault(); location.search = '?code=' + encodeURIComponent(i.value.trim()); }); box.appendChild(f); return; }
    A.call({ action: 'verify', code: code }).then(function (x) {
      if (x.status !== 200) { box.appendChild(say(x.error || 'Could not check this code right now.', true)); return; }
      if (!x.valid) { box.appendChild(say('We have no certificate with this code. Please check the code and try again.', true)); return; }
      var c = x.certificate, card = el('div', 'cert');
      var issuerName = c.issuerName || 'House for Learning';
      var badge = el('img', 'cert-badge');
      badge.src = '/assets/brand/hfl-assessment-badge.svg';
      badge.alt = issuerName + ' assessment and achievement badge';
      badge.width = 144; badge.height = 144;
      card.appendChild(badge);
      card.appendChild(el('p', 'cert-k', 'Issued by ' + issuerName));
      card.appendChild(el('h2', 'cert-h', 'Certificate of completion'));
      card.appendChild(el('p', '', 'This certifies that'));
      card.appendChild(el('p', 'cert-name', c.holder));
      card.appendChild(el('p', '', 'completed every unit and passed the final check for'));
      card.appendChild(el('p', 'cert-course', c.title));
      card.appendChild(el('p', '', 'Final check score: ' + c.pct + '%. Issued ' + dt(c.issued_at) + '.'));
      card.appendChild(el('p', 'cert-code', 'Certificate code ' + c.code));
      box.appendChild(card);
      box.appendChild(say('This code is genuine: it is on our record.'));
      var pr = el('button', 'btn', 'Print or save this page'); pr.type = 'button'; pr.addEventListener('click', function () { window.print(); }); box.appendChild(pr);
      certLinks(c.code);
    }).catch(function () { box.appendChild(say('Could not check this code right now.', true)); });
  }

  /* ---------- certificate links: Marketplace, Workplace, HFL-Pass (our own; every link is checked by a facilitator first) ---------- */
  function L(body) {
    return fetch('/api/credential-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; }); });
  }
  var STATUS = { pending_review: 'waiting for a facilitator to check', approved: 'shown', declined: 'not approved', withdrawn: 'withdrawn' };
  function certLinks(code) {
    var wrap = el('section', 'cert-links'); wrap.setAttribute('aria-labelledby', 'cl-h'); var h = el('h3', '', 'Where this certificate is used'); h.id = 'cl-h'; wrap.appendChild(h); box.appendChild(wrap);
    var pubBox = el('div'); wrap.appendChild(pubBox);
    L({ action: 'links', code: code }).then(function (x) {
      if (x.status !== 200) return;
      if (!x.links.length) { pubBox.appendChild(el('p', 'note', 'Not linked to the Marketplace, the Workplace or HFL-Pass yet.')); return; }
      var ul = el('ul'); x.links.forEach(function (l) { ul.appendChild(el('li', '', l.label + ': ' + l.about + (l.headline ? ' (' + l.headline + ')' : '') + '.')); }); pubBox.appendChild(ul);
    }).catch(function () {});
    if (!A.signedIn() || A.mode !== 'server') return;
    L({ action: 'mine' }).then(function (x) {
      if (x.status !== 200) return;
      var mine = (x.certificates || []).filter(function (c) { return c.code === code; })[0]; if (!mine) return;
      var f = el('div', 'acc-card'); wrap.appendChild(f);
      f.appendChild(el('p', '', 'This is your certificate. You can offer it to any of these. A facilitator checks each one before it shows, and you can take it back at any time.'));
      var hl = el('input'); hl.maxLength = 160; hl.placeholder = 'One line about you (optional), for example: available for weekend jobs'; hl.setAttribute('aria-label', 'One line about you'); f.appendChild(hl);
      var cl = el('label'), cb = el('input'); cb.type = 'checkbox'; cl.appendChild(cb); cl.appendChild(document.createTextNode(' I agree that my name, this course, my score and the line above may be shown there.')); f.appendChild(cl);
      var msg = el('div'); var rows = el('div'); f.appendChild(rows); f.appendChild(msg);
      function draw(list) {
        rows.textContent = '';
        x.targets.forEach(function (t) {
          var cur = list.filter(function (l) { return l.target === t.target; })[0], r = el('p');
          r.appendChild(el('strong', '', t.label + ': ')); r.appendChild(document.createTextNode(t.about + '. ' + (cur ? 'Now: ' + STATUS[cur.status] + (cur.note ? ' (' + cur.note + ')' : '') + '. ' : '')));
          var live = cur && (cur.status === 'pending_review' || cur.status === 'approved');
          var b = el('button', live ? 'btn btn-ghost' : 'btn', live ? 'Take it back' : 'Offer it here'); b.type = 'button';
          b.addEventListener('click', function () {
            msg.textContent = '';
            if (!live && !cb.checked) { msg.appendChild(say('Please tick the box to agree first.', true)); return; }
            L(live ? { action: 'withdraw', code: code, target: t.target } : { action: 'link', code: code, target: t.target, consent: true, headline: hl.value }).then(function (y) {
              if (y.status !== 200) { msg.appendChild(say(y.error || 'Please try again in a moment.', true)); return; }
              list = list.filter(function (l) { return l.target !== t.target; }).concat([y.link]); draw(list);
              msg.appendChild(say(live ? 'Taken back. It no longer shows there.' : 'Sent for a check. It shows there once a facilitator approves it.'));
            });
          });
          r.appendChild(b); rows.appendChild(r);
        });
      }
      draw(mine.links || []);
    }).catch(function () {});
  }
  function linkQueue() {
    var wrap = el('section'); wrap.appendChild(el('h3', '', 'Certificate links waiting for a check')); box.appendChild(wrap);
    var sp = el('button', 'btn btn-ghost', 'Send approved credits to HFL-Pass'); sp.type = 'button';
    sp.addEventListener('click', function () { L({ action: 'send_pass' }).then(function (y) { wrap.appendChild(say(y.status === 200 ? 'Sent ' + y.sent + ', withdrawn ' + y.withdrawn + (y.failed.length ? ', failed ' + y.failed.length : '') + '.' : (y.error || 'Please try again.'), y.status !== 200 || (y.failed || []).length > 0)); }); });
    wrap.appendChild(sp);
    L({ action: 'queue' }).then(function (x) {
      if (x.status !== 200) { wrap.appendChild(say(x.error || 'Could not load the queue.', true)); return; }
      if (!x.queue.length) { wrap.appendChild(el('p', 'note', 'Nothing waiting.')); return; }
      x.queue.forEach(function (q) {
        var r = el('div', 'acc-card');
        r.appendChild(el('p', '', q.holder + ', ' + q.title + ' (' + q.pct + '%) for ' + q.label + (q.headline ? ': "' + q.headline + '"' : '')));
        r.appendChild(link(q.verify, 'Check the certificate', 'btn btn-ghost'));
        var why = el('input'); why.maxLength = 300; why.placeholder = 'Reason (needed to decline)'; why.setAttribute('aria-label', 'Reason'); r.appendChild(why);
        ['approve', 'decline'].forEach(function (d) {
          var b = el('button', d === 'approve' ? 'btn' : 'btn btn-ghost', d === 'approve' ? 'Approve' : 'Decline'); b.type = 'button';
          b.addEventListener('click', function () { L({ action: 'review', id: q.id, decision: d, note: why.value }).then(function (y) { r.appendChild(say(y.status === 200 ? (d === 'approve' ? 'Approved.' : 'Declined.') : (y.error || 'Please try again.'), y.status !== 200)); }); });
          r.appendChild(b);
        });
        wrap.appendChild(r);
      });
    }).catch(function () {});
  }

  /* ---------- My courses ---------- */
  function courses() {
    var S = A.server;
    if (A.mode !== 'server') return localCourses();
    var u = S.user || {};
    box.appendChild(el('p', '', (u.name ? u.name + ', ' : '') + 'here are your courses.'));
    if (u.staff) { var st = el('p'); st.appendChild(link('reports.html', 'Facilitator report', 'btn btn-ghost')); box.appendChild(st); }
    var tools = el('p'); tools.appendChild(link('home.html', 'Learning home', 'btn btn-ghost')); tools.appendChild(document.createTextNode(' ')); tools.appendChild(link('board.html', 'My board', 'btn btn-ghost')); tools.appendChild(document.createTextNode(' ')); tools.appendChild(link('learn.html', 'Courses by members', 'btn btn-ghost')); tools.appendChild(document.createTextNode(' ')); tools.appendChild(link('author.html', 'Author Studio', 'btn btn-ghost')); box.appendChild(tools);
    var en = S.enrolments || [];
    if (!en.length) tryFirst('You have no courses yet.');
    en.forEach(function (e) {
      var card = el('div', 'acc-card'), l = el('div');
      l.appendChild(el('h3', '', e.title)); var c = (e.done || []).length;
      l.appendChild(el('p', '', c + ' of ' + e.total + ' units done' + (e.status === 'completed' ? ' (all units finished)' : '')));
      l.appendChild(bar(c, e.total));
      var cert = (S.certificates || []).filter(function (x) { return x.course === e.course; })[0];
      var qs = e.quiz ? 'Final check: ' + (num(e.quiz.pct) ? 'best ' + e.quiz.pct + '%' + (e.quiz.passed ? ' (passed)' : ' (not passed yet)') : (e.quiz.passed ? 'passed' : 'not passed yet')) + ', ' + e.attempts + (e.attempts === 1 ? ' try' : ' tries') : (e.hasQuiz ? 'Final check: not taken yet' : '');
      if (qs) l.appendChild(el('p', 'note', qs));
      card.appendChild(l);
      var act = el('div', 'acc-act'); act.appendChild(link(e.course, c ? 'Continue' : 'Start'));
      if (e.hasQuiz) act.appendChild(link('quiz.html?course=' + encodeURIComponent(e.course), 'Final check', 'btn btn-ghost'));
      if (cert) act.appendChild(link('certificate.html?code=' + encodeURIComponent(cert.code), 'Certificate', 'btn btn-ghost'));
      card.appendChild(act); box.appendChild(card);
    });
    var nt = S.notifications || [];
    if (nt.length) {
      box.appendChild(el('h3', '', 'Messages for you'));
      var ul = el('ul', 'acc-notes'); nt.forEach(function (n) { var li = el('li', n.read ? '' : 'new', n.body); li.appendChild(el('span', 'note', ' ' + dt(n.at))); ul.appendChild(li); }); box.appendChild(ul);
      if (nt.some(function (n) { return !n.read; })) A.call({ action: 'notes_read' });
    }
    box.appendChild(el('p', 'note', 'Reminders by email and WhatsApp are not switched on yet. These messages appear here.'));
  }
  function localCourses() {
    var d = A.load(), ks = Object.keys(d).filter(function (k) { return d[k] && d[k].paid; });
    box.appendChild(say((A.test ? 'Test mode: your' : 'Your') + ' courses are kept in this browser only. Sign in with your member account to keep them in your account.'));
    if (!ks.length) { tryFirst('You have no courses yet.'); return; }
    ks.sort(function (a, b) { return (d[b].updated || 0) - (d[a].updated || 0); });
    ks.forEach(function (k) {
      var r = d[k], t = r.total || 0, c = (r.done || []).length, card = el('div', 'acc-card'), l = el('div');
      l.appendChild(el('h3', '', r.title || k)); l.appendChild(el('p', '', t ? c + ' of ' + t + ' units done' : 'Not started')); if (t) l.appendChild(bar(c, t));
      var pr = r.practice, next = !t || c < t ? 'Next: finish the units, then take the final check.' : (pr && pr.passed ? 'Course complete. Practice certificate earned.' : 'Next: take the final check.');
      if (pr) l.appendChild(el('p', '', 'Final check (practice): best ' + pr.pct + '%' + (pr.passed ? ' (passed)' : ' (not passed yet)')));
      l.appendChild(el('p', 'note', next));
      var act = el('div', 'acc-act'); act.appendChild(link(k, c ? (t && c >= t ? 'Review' : 'Continue') : 'Start'));
      if (t && c >= t) act.appendChild(link('quiz.html?course=' + encodeURIComponent(k), pr && pr.passed ? 'Certificate' : 'Final check', 'btn btn-ghost'));
      card.appendChild(l); card.appendChild(act); box.appendChild(card);
    });
  }

  /* ---------- facilitator and admin report ---------- */
  function reports() {
    if (A.mode !== 'server') return needServer('see the report');
    if (!(A.server.user || {}).staff) { box.appendChild(say('This page is for facilitators and admins.', true)); return; }
    A.call({ action: 'report' }).then(function (x) {
      if (x.status !== 200) { box.appendChild(say(x.error || 'Could not load the report.', true)); return; }
      var t = x.totals; box.appendChild(el('p', '', t.learners + ' learners, ' + t.enrolments + ' enrolments, ' + t.completed + ' completed.'));
      box.appendChild(el('h3', '', 'By course'));
      var tb = table(['Course', 'Learners', 'Completed', 'Average progress'], x.courses.map(function (c) { return [c.title, c.learners, c.completed, c.avg + '%']; })); box.appendChild(tb);
      box.appendChild(el('h3', '', 'By learner'));
      var fl = el('input'); fl.type = 'search'; fl.placeholder = 'Filter by name, email or course'; fl.setAttribute('aria-label', 'Filter'); box.appendChild(fl);
      var holder = el('div'); box.appendChild(holder);
      function draw() {
        var s = fl.value.toLowerCase(), rows = x.rows.filter(function (r) { return !s || (r.learner + ' ' + r.email + ' ' + r.title).toLowerCase().indexOf(s) > -1; });
        holder.textContent = ''; holder.appendChild(table(['Learner', 'Email', 'Course', 'Progress', 'Status', 'Final check', 'Certificate', 'Last active'], rows.map(function (r) { return [r.learner || '(no name)', r.email, r.title, r.done + ' of ' + r.total, r.status, r.best == null ? '' : r.best + '%', r.certificate, dt(r.updatedAt)]; })));
      }
      fl.addEventListener('input', draw); draw();
      var ex = el('button', 'btn btn-ghost', 'Download as CSV'); ex.type = 'button';
      ex.addEventListener('click', function () {
        var esc = function (v) { v = String(v == null ? '' : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
        var lines = [['learner', 'email', 'course', 'done', 'total', 'status', 'final_check', 'certificate', 'enrolled', 'updated'].join(',')].concat(x.rows.map(function (r) { return [r.learner, r.email, r.title, r.done, r.total, r.status, r.best, r.certificate, r.enrolledAt, r.updatedAt].map(esc).join(','); }));
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = 'learners.csv'; document.body.appendChild(a); a.click(); a.remove();
      });
      box.appendChild(ex);
      if (x.rows.some(function (r) { return r.demo; })) box.appendChild(el('p', 'note', 'Rows named Demo are sample data (switched on for testing).'));
      linkQueue();
    });
  }
  function table(head, rows) {
    var w = el('div', 'scroll-x'), t = el('table', 'ws-table'), th = el('thead'), tr = el('tr');
    head.forEach(function (h) { var c = el('th', '', h); c.scope = 'col'; tr.appendChild(c); }); th.appendChild(tr); t.appendChild(th);
    var tb = el('tbody'); rows.forEach(function (r) { var x = el('tr'); r.forEach(function (v) { x.appendChild(el('td', '', v)); }); tb.appendChild(x); });
    t.appendChild(tb); w.appendChild(t); return w;
  }
})();
