/* Course browsing: categories on the left, picture cards in the middle. Built from the lists already on the page. */
(function () {
  'use strict';
  var main = document.getElementById('main'), lists = main ? [].slice.call(main.querySelectorAll('section ul.ws-plist.cl')) : [];
  if (lists.length < 2) return;
  var pics = { Business: ['marketplace', 'workplace', 'innovation-hub'], Creative: ['studios', 'makers', 'library'], Digital: ['steam-labs', 'innovation-hub', 'science-labs'],
    Energy: ['farm-school', 'science-labs', 'workplace'], Health: ['sport-and-health', 'cpd', 'schools'] };
  var other = ['faculties', 'learning-hours', 'schools', 'library', 'cpd', 'makers'];
  var saved; try { saved = JSON.parse(localStorage.getItem('hfl.saved') || '[]'); } catch (e) { saved = []; }
  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; }
  var wrap = el('div', 'br'), nav = el('nav', 'br-nav'), body = el('div', 'br-body'), find = el('input', 'br-find'), groups = [], current = null;
  nav.setAttribute('aria-label', 'Course categories'); find.type = 'search'; find.placeholder = 'Search courses'; find.setAttribute('aria-label', 'Search courses');
  lists.forEach(function (ul, i) {
    var sec = ul.closest('section'), name = sec.querySelector('h2').textContent.replace(/#$/, '').trim(), g = el('section', 'br-group'), grid = el('div', 'br-grid');
    var set = pics[name.split(/[ ,]/)[0]] || other;
    g.appendChild(el('h2', '', name));
    [].forEach.call(ul.querySelectorAll('li a'), function (a, n) {
      var card = el('article', 'br-card'), link = el('a'), img = el('img'), mark = el('button', 'br-mark'), href = a.getAttribute('href');
      link.href = href; img.src = 'assets/worlds/img/' + set[(n + i) % set.length] + '.jpg'; img.alt = ''; img.loading = 'lazy';
      link.appendChild(img); link.appendChild(el('h3', '', a.textContent)); link.appendChild(el('span', 'br-tag', name === 'Chapters to open first' ? 'Start here' : name));
      function show() { var on = saved.indexOf(href) > -1; mark.textContent = on ? 'Saved' : 'Save'; mark.setAttribute('aria-pressed', on); }
      mark.type = 'button'; mark.addEventListener('click', function () {
        var k = saved.indexOf(href); if (k > -1) saved.splice(k, 1); else saved.push(href);
        try { localStorage.setItem('hfl.saved', JSON.stringify(saved)); } catch (e) {} show(); draw();
      });
      show(); card.appendChild(link); card.appendChild(mark); grid.appendChild(card);
    });
    g.appendChild(grid); body.appendChild(g); groups.push({ name: name, el: g, id: sec.querySelector('h2').id }); sec.hidden = true;
  });
  var buttons = [];
  function draw() {
    var q = find.value.trim().toLowerCase();
    buttons.forEach(function (b) { b.setAttribute('aria-current', b.br === current); });
    groups.forEach(function (g) {
      var any = 0;
      [].forEach.call(g.el.querySelectorAll('.br-card'), function (c) {
        var ok = (!q || c.textContent.toLowerCase().indexOf(q) > -1) && (current !== 'saved' || c.querySelector('button').getAttribute('aria-pressed') === 'true');
        c.hidden = !ok; if (ok) any++;
      });
      g.el.hidden = !any || (current && current !== 'saved' && current !== g.name);
    });
  }
  [[null, 'All courses']].concat(groups.map(function (g) { return [g.name, g.name]; }), [['saved', 'Saved']]).forEach(function (c) {
    var b = el('button', '', c[1]); b.type = 'button'; b.br = c[0]; b.addEventListener('click', function () { current = c[0]; draw(); }); nav.appendChild(b); buttons.push(b);
  });
  find.addEventListener('input', draw);
  body.insertBefore(find, body.firstChild); wrap.appendChild(nav); wrap.appendChild(body);
  lists[0].closest('section').parentNode.insertBefore(wrap, lists[0].closest('section'));
  [].forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) { var bar = a.closest('nav'); if (bar && /on this page/i.test(bar.parentNode.textContent) && groups.some(function (g) { return '#' + g.id === a.getAttribute('href'); })) { bar.style.display = 'none'; var tag = bar.previousElementSibling; if (tag && /^on this page$/i.test(tag.textContent.trim())) tag.style.display = 'none'; } });
  function fromHash() { groups.forEach(function (g) { if (g.id && location.hash === '#' + g.id) current = g.name; }); draw(); }
  window.addEventListener('hashchange', fromHash);
  document.body.classList.add('browsing'); fromHash();
})();
