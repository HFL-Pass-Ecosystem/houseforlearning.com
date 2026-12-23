/* Quick guide for the working spaces: a short first-visit walk-through, one step at a time.
   Remembers which spaces you have seen in this browser only. */
(function () {
  'use strict';
  var root = document.getElementById('sp-app');
  if (!root) return;
  var SPACE = root.getAttribute('data-space') || 'paver';
  var KEY = 'hfl-spaces-tour';
  var STEPS = {
    paver: [['.sp-paths', 'Pick a pathway here.'], ['.sp-ladder', 'Join a level, then mark it finished.'],
      ['#sp-progress', 'Your credits grow here.'], ['#sp-roles', 'See which jobs open up.']],
    collate: [['#sp-new-topic', 'Type a topic and make a shelf.'], ['#sp-item-title', 'Add notes, links and examples.'],
      ['#sp-board, .sp-story', 'Move items up or down.'], ['[data-act="to-leap"]', 'Turn the shelf into a lesson.']],
    leap: [['#c-title', 'Give your lesson a name.'], ['#sp-meter', 'Fill the lines until all seven are ready.'],
      ['[data-act="send-lab"]', 'Send it to LAB to be checked.']],
    lab: [['#sp-reviewer', 'Type your name as the checker.'], ['.sp-checklist, .sp-shelves', 'Tick the seven lines.'],
      ['#sp-chain', 'The log shows nothing was changed.']]
  }[SPACE] || [];
  var timer = 0, head = 0, room = [0, 0], panel = null, idx = 0, list = [], lit = null;

  function seen() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function markSeen() { try { var s = seen(); s[SPACE] = 1; localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function unlight() { if (lit) { lit.style.outline = ''; lit.style.outlineOffset = lit.style.scrollMarginTop = lit.style.scrollMarginBottom = ''; lit = null; } }

  /* Shows the part that the step is about, in the free room between the menus, the guide and the buttons. */
  function bring() {
    if (!lit) return;
    var fits = room[1] - room[0] > 80, s = lit.style, page = getComputedStyle(document.documentElement);
    /* The page keeps some room of its own when it scrolls: that part is already there. */
    s.scrollMarginTop = fits ? Math.round(room[0] - (parseFloat(page.scrollPaddingTop) || 0)) + 'px' : '';
    s.scrollMarginBottom = fits ? Math.round(window.innerHeight - room[1] - (parseFloat(page.scrollPaddingBottom) || 0)) + 'px' : '';
    try { lit.scrollIntoView({ block: fits && (room[0] > 172 || lit.offsetHeight > room[1] - room[0]) ? 'start' : 'center' }); } catch (e) { lit.scrollIntoView(); }
  }

  /* Where the menus that stay at the top of the screen end. */
  function menus() {
    var y = 0, n, p, stays;
    for (; y < 300; y += 10) {
      stays = false;
      for (n = document.elementFromPoint(window.innerWidth / 2, y); n && n !== document.body; n = n.parentElement) {
        if (n === panel) return y;
        p = getComputedStyle(n).position;
        if (p === 'fixed' || p === 'sticky') { stays = true; break; }
      }
      if (!stays) break;
    }
    return y;
  }

  function place() {
    if (!panel) return;
    var high = window.innerHeight, small = window.innerWidth < 600, bottom = 16, s = panel.style;
    var ck = document.querySelector('.cookie');
    if (ck && !ck.hidden && getComputedStyle(ck).display !== 'none') {
      var r = ck.getBoundingClientRect();
      if (r.height) bottom = Math.max(16, high - r.top + 12);
    }
    if (small) { s.left = '8px'; s.right = '8px'; s.width = 'auto'; s.maxWidth = 'none'; }
    else { s.left = 'auto'; s.right = '16px'; s.width = '320px'; s.maxWidth = 'calc(100vw - 32px)'; }
    /* The chat button and the listening button lie on top of everything: the guide stands above them. */
    var me = panel.getBoundingClientRect(), host = document.getElementById('site-assist');
    [host && host.shadowRoot && host.shadowRoot.querySelector('.fab'), document.querySelector('.hy-presence')].forEach(function (b) {
      var r = b && b.getBoundingClientRect();
      if (r && r.height && r.left < me.right && r.right > me.left) bottom = Math.max(bottom, high - r.top + 10);
    });
    var top = high - bottom - me.height;
    /* On a phone the open privacy question would push the guide into the middle of the page: then it stands under the menus. */
    if (small && top < high / 2) {
      if (!head) head = menus() + 8;
      if (head + me.height < high / 2 - 10) { top = head; room = [top + me.height + 8, high - bottom]; }
      else { top = Math.max(8, top); room = [0, 0]; }
    } else room = [172, top - 8];
    top = Math.round(top);
    if (s.top === top + 'px') return;
    s.top = top + 'px'; s.bottom = 'auto';
    if (!lit) return;
    var l = lit.getBoundingClientRect();
    if (small ? room[0] > 172 || l.top < room[0] || l.bottom > room[1] : l.top < top + me.height && l.bottom > top && l.right > me.left) bring();
  }

  /* The visitor stays where the guide ended: the keyboard goes on from the part that was shown last. */
  function stay(at) {
    if (!at) return;
    if (at.tabIndex < 0 && !at.hasAttribute('tabindex')) {
      at.setAttribute('tabindex', '-1');
      at.addEventListener('blur', function () { at.removeAttribute('tabindex'); }, { once: true });
    }
    at.focus({ preventScroll: true });
    if (document.activeElement !== at) stay(at.parentElement); /* a button that is switched off can't take the keyboard */
  }

  function close() {
    var at = lit;
    unlight();
    var had = panel && panel.contains(document.activeElement);
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    clearInterval(timer);
    markSeen();
    if (had) stay(at || document.querySelector('.sp-tour-again'));
  }

  function show() {
    unlight();
    var t = document.querySelector(list[idx][0]);
    if (t) { lit = t; t.style.outline = '3px solid #3CC261'; t.style.outlineOffset = '3px'; }
    var last = idx === list.length - 1;
    panel.querySelector('.sp-tour-count').textContent = 'Step ' + (idx + 1) + ' of ' + list.length;
    panel.querySelector('.sp-tour-text').textContent = list[idx][1];
    var nx = panel.querySelector('.sp-tour-next');
    nx.textContent = last ? 'Done' : 'Next';
    place();
    bring();
    nx.focus();
  }

  function open() {
    list = STEPS.filter(function (s) { return document.querySelector(s[0]); });
    if (!list.length) return;
    if (!panel) {
      panel = el('div', 'sp-tour');
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-label', 'Quick guide');
      panel.style.cssText = 'position:fixed;z-index:70;box-sizing:border-box;height:max-content;padding:14px 16px;background:#F2EEE2;color:#1b1b1b;' +
        'border:2px solid #0F85DB;border-radius:12px;box-shadow:0 14px 40px -16px rgba(0,0,0,.45);font-size:15.5px;line-height:1.45';
      var count = el('p', 'sp-tour-count');
      count.style.cssText = 'margin:0 0 4px;font-size:13px;font-weight:700;color:#0F85DB';
      var text = el('p', 'sp-tour-text');
      text.style.cssText = 'margin:0 0 12px';
      var row = el('div', 'sp-tour-row');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end';
      var skip = el('button', 'btn btn-ghost btn-sm sp-tour-skip', 'Skip guide');
      var next = el('button', 'btn btn-sm sp-tour-next', 'Next');
      skip.type = next.type = 'button';
      skip.addEventListener('click', function () { close(); });
      next.addEventListener('click', function () {
        if (idx >= list.length - 1) { close(); return; }
        idx++;
        while (idx < list.length - 1 && !document.querySelector(list[idx][0])) idx++;
        show();
      });
      row.appendChild(skip); row.appendChild(next);
      panel.appendChild(count); panel.appendChild(text); panel.appendChild(row);
      document.body.appendChild(panel);
      timer = setInterval(place, 400); /* the privacy question and the chat button come, go and move */
    }
    idx = 0;
    show();
  }

  function addAgain() {
    var foot = root.querySelector('.sp-foot');
    if (!foot || foot.querySelector('.sp-tour-again')) return;
    var b = el('button', 'btn btn-ghost btn-sm sp-tour-again', 'Show the guide again');
    b.type = 'button';
    b.addEventListener('click', function () { open(); });
    foot.appendChild(b);
  }

  document.addEventListener('keydown', function (e) {
    if (panel && (e.key === 'Escape' || e.key === 'Esc')) { e.preventDefault(); close(); }
  });
  window.addEventListener('resize', place);
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-cookie]')) setTimeout(place, 0);
  });

  function start() {
    addAgain();
    new MutationObserver(addAgain).observe(root, { childList: true, subtree: true });
    if (!seen()[SPACE]) open();
  }
  if (root.getAttribute('data-ready')) start();
  else setTimeout(start, 0);
})();
