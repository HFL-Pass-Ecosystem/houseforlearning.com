/* What a visitor can read before signing in. A signed-in member goes straight to the tool, so these parts step aside.
   Also: the "what you keep" planner and the papers checklist on the tutor page. Nothing is sent; ticks stay in this browser. */
(function () {
  var signedIn = false;
  try { signedIn = /(?:^|; )hfl_in=1/.test(document.cookie); } catch (e) { /* cookies are off: show everything */ }
  if (signedIn) document.documentElement.classList.add('is-member');
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  ready(function () {
    var plan = document.querySelector('[data-keep]');
    if (plan) {
      var price = plan.querySelector('[name=price]'), seats = plan.querySelector('[name=seats]');
      var show = function () {
        var p = Math.min(100000, Math.max(0, Number(price.value) || 0)), s = Math.min(10000, Math.max(0, Math.floor(Number(seats.value) || 0)));
        var all = p * s, you = Math.round(all * 70) / 100;
        var f = function (n) { return n.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); };
        plan.querySelector('[data-you]').textContent = f(you);
        plan.querySelector('[data-us]').textContent = f(Math.round((all - you) * 100) / 100);
      };
      plan.addEventListener('input', show); plan.addEventListener('submit', function (e) { e.preventDefault(); show(); }); show();
    }
    var list = document.querySelector('[data-papers]');
    if (list) {
      var KEY = 'hfl-tutor-papers', got = {}, boxes = list.querySelectorAll('input[type=checkbox]'), out = list.querySelector('[data-count]');
      try { got = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { got = {}; }
      var count = function () { var n = list.querySelectorAll('input:checked').length; out.textContent = n === boxes.length ? 'All ' + n + ' ready. You can apply now.' : n + ' of ' + boxes.length + ' ready.'; };
      Array.prototype.forEach.call(boxes, function (b) {
        b.checked = got[b.value] === true;
        b.addEventListener('change', function () { got[b.value] = b.checked; try { localStorage.setItem(KEY, JSON.stringify(got)); } catch (e) { /* private window: the tick still shows */ } count(); });
      });
      count();
    }
  });
})();
