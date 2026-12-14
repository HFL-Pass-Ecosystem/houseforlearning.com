/* Course space: search, filter and progress marks. Marks stay on this device. The page works without this file. */
(function () {
  var cards = [].slice.call(document.querySelectorAll('.course'));
  if (!cards.length) return;
  var KEY = 'hfl-course-space', marks = {};
  var tools = document.getElementById('tools'), q = document.getElementById('q'), show = document.getElementById('show');
  var now = document.getElementById('now'), clear = document.getElementById('clear');
  try {
    var saved = JSON.parse(localStorage.getItem(KEY)) || {};
    Object.keys(saved).forEach(function (k) { if (saved[k] === 'doing' || saved[k] === 'done') marks[k] = saved[k]; });
  } catch (e) { marks = {}; }

  function keep() {
    try { localStorage.setItem(KEY, JSON.stringify(marks)); return true; } catch (e) { return false; }
  }
  function paint() {
    var words = q.value.toLowerCase().split(/\s+/).filter(Boolean), want = show.value, seen = 0;
    cards.forEach(function (c) {
      var m = marks[c.dataset.id] || '', text = c.dataset.find;
      var ok = (!want || m === want) && words.every(function (w) { return text.indexOf(w) > -1; });
      c.hidden = !ok; c.dataset.state = m; if (ok) seen++;
    });
    [].forEach.call(document.querySelectorAll('.cluster'), function (s) { s.hidden = !s.querySelector('.course:not([hidden])'); });
    var v = Object.keys(marks).map(function (k) { return marks[k]; });
    var doing = v.filter(function (x) { return x === 'doing'; }).length, done = v.length - doing;
    now.textContent = (seen ? 'Showing ' + seen + ' of ' + cards.length + ' courses.' : 'No course matches. Try a shorter word, or choose All courses.') +
      ' Started: ' + doing + '. Finished: ' + done + '.';
    clear.hidden = !v.length;
  }
  cards.forEach(function (c) {
    var name = c.querySelector('h3').textContent, l = document.createElement('label'), s = document.createElement('select');
    c.dataset.find = (name + ' ' + c.closest('.cluster').querySelector('h2').textContent).toLowerCase();
    l.className = 'mark'; l.textContent = 'My progress';
    s.setAttribute('aria-label', 'My progress: ' + name);
    [['', 'Not started'], ['doing', 'Started'], ['done', 'Finished']].forEach(function (o) { s.add(new Option(o[1], o[0])); });
    s.value = marks[c.dataset.id] || '';
    s.addEventListener('change', function () {
      if (s.value) marks[c.dataset.id] = s.value; else delete marks[c.dataset.id];
      var ok = keep(); paint();
      if (!ok) now.textContent += ' This browser does not let us keep your marks.';
    });
    l.appendChild(s); c.appendChild(l);
  });
  q.addEventListener('input', paint);
  show.addEventListener('change', paint);
  clear.addEventListener('click', function () {
    marks = {}; keep();
    cards.forEach(function (c) { c.querySelector('select').value = ''; });
    paint(); q.focus();
  });
  tools.hidden = false;
  paint();
})();
