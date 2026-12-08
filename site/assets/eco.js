/* Short screens: Previous and Next buttons move the strip; swiping and the arrow keys also work (plain scrolling). */
(function () {
  document.querySelectorAll('[data-screens]').forEach(function (box) {
    var strip = box.querySelector('.screens');
    function step(d) { strip.scrollBy({ left: d * strip.clientWidth, behavior: 'smooth' }); }
    box.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-sc]') : null;
      if (b) step(b.getAttribute('data-sc') === 'next' ? 1 : -1);
    });
    strip.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    });
  });
})();
