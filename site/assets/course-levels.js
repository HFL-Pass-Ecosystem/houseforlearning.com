/* Filters the course levels table on course-levels-browse.html. Works without it: the full table is in the page. */
(function () {
  var q = document.getElementById('lv-q'), col = document.getElementById('lv-col'), pw = document.getElementById('lv-pw'),
      n = document.getElementById('lv-n'), t = document.getElementById('lv-table');
  if (!q || !col || !pw || !t) return;
  var rows = Array.prototype.slice.call(t.tBodies[0].rows);
  function run() {
    var s = q.value.trim().toLowerCase(), c = col.value, p = pw.value, k = 0;
    rows.forEach(function (r) {
      var show = (!s || r.getAttribute('data-q').indexOf(s) !== -1) && (!c || r.getAttribute('data-col') === c) && (!p || r.getAttribute('data-pw') === p);
      r.hidden = !show; if (show) k++;
    });
    n.textContent = k + (k === 1 ? ' course' : ' courses');
  }
  q.addEventListener('input', run); col.addEventListener('change', run); pw.addEventListener('change', run);
  var f = q.form; if (f) f.addEventListener('submit', function (ev) { ev.preventDefault(); });
  run();
})();
