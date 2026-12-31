/* Search, area filter and "My courses" for courses-all.html.
   The saved list stays in this browser only. Nothing is sent anywhere. */
(function () {
  'use strict';
  var cards = Array.prototype.slice.call(document.querySelectorAll('ul.cgrid > li.cc'));
  var main = document.querySelector('main');
  if (!cards.length || !main) return;
  var KEY = 'hfl.mycourses';
  var sections = Array.prototype.slice.call(document.querySelectorAll('main section[aria-labelledby^="g"]'));

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
  }
  var saved = load();

  function make(tag, attrs, text) {
    var node = document.createElement(tag);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    if (text) node.textContent = text;
    return node;
  }

  var bar = make('section', { 'class': 'sec cfind', 'aria-label': 'Find a course' });
  var wrap = make('div', { 'class': 'wrap' });
  var search = make('input', { type: 'search', placeholder: 'Search courses', 'aria-label': 'Search courses' });
  var area = make('select', { 'aria-label': 'Area' });
  area.appendChild(make('option', { value: '' }, 'All areas'));
  sections.forEach(function (s) {
    var h = s.querySelector('h2');
    area.appendChild(make('option', { value: s.getAttribute('aria-labelledby') }, h.textContent.replace(/\s*\(\d+\)\s*#?\s*$/, '')));
  });
  var mine = make('button', { type: 'button', 'class': 'btn', 'aria-pressed': 'false' });
  var count = make('p', { role: 'status', 'aria-live': 'polite' });
  var note = make('p', { 'class': 'cfind-note' }, 'My courses is saved in this browser only.');
  [search, area, mine, count, note].forEach(function (n) { wrap.appendChild(n); });
  bar.appendChild(wrap);
  main.insertBefore(bar, sections[0]);

  function apply() {
    var words = search.value.trim().toLowerCase();
    var only = mine.getAttribute('aria-pressed') === 'true';
    var shown = 0;
    sections.forEach(function (s) {
      var here = 0;
      var areaOk = !area.value || s.getAttribute('aria-labelledby') === area.value;
      s.querySelectorAll('li.cc').forEach(function (li) {
        var a = li.querySelector('a');
        var ok = areaOk && a.textContent.toLowerCase().indexOf(words) !== -1 &&
          (!only || saved.indexOf(a.getAttribute('href')) !== -1);
        li.hidden = !ok;
        if (ok) here++;
      });
      s.hidden = !here;
      shown += here;
    });
    mine.textContent = 'My courses (' + saved.length + ')';
    count.textContent = shown + (shown === 1 ? ' result' : ' results');
  }

  cards.forEach(function (li) {
    var href = li.querySelector('a').getAttribute('href');
    var title = li.querySelector('h3').textContent;
    var star = make('button', { type: 'button', 'class': 'cfind-save' });
    function paint() {
      var on = saved.indexOf(href) !== -1;
      star.textContent = on ? 'Saved' : 'Save';
      star.setAttribute('aria-pressed', String(on));
      star.setAttribute('aria-label', (on ? 'Remove from my courses: ' : 'Save to my courses: ') + title);
    }
    star.addEventListener('click', function () {
      var at = saved.indexOf(href);
      if (at === -1) saved.push(href); else saved.splice(at, 1);
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private window */ }
      paint();
      apply();
    });
    paint();
    li.appendChild(star);
    li.classList.add('cc-save');
  });

  search.addEventListener('input', apply);
  area.addEventListener('change', apply);
  mine.addEventListener('click', function () {
    mine.setAttribute('aria-pressed', String(mine.getAttribute('aria-pressed') !== 'true'));
    apply();
  });
  apply();
})();
