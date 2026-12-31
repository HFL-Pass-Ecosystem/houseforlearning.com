/* The check questions of a free first lesson. */
document.querySelectorAll('.oc-q').forEach(function (q) {
  var b = q.querySelectorAll('button'), a = +q.dataset.a, say = q.querySelector('[role=status]'), why = say.textContent;
  b.forEach(function (x, i) {
    x.addEventListener('click', function () {
      b.forEach(function (y, j) { y.classList.toggle('oc-ok', j === a); y.classList.toggle('oc-no', j === i && i !== a); });
      say.textContent = (i === a ? 'Correct. ' : 'The answer is: ' + b[a].textContent.replace(/([^.?!])$/, '$1.') + ' ') + why;
      say.hidden = false;
    });
  });
});
