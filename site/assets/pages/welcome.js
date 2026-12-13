/* Three-question next step. Nothing is sent anywhere. */
(function () {
  var form = document.getElementById("finder"), out = document.getElementById("answer");
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var who = form.who.value, aim = form.aim.value, time = form.time.value;
    var pick = who === "teacher" ? ["author.html", "Start as an author"]
      : who === "earner" ? ["atle.html", "See how to earn with ATLE"]
      : aim === "career" ? ["career-pathways.html", "Open career pathways"]
      : time === "micro" ? ["catalogue.html", "Browse short units"]
      : ["learning-tracks.html", "Choose a learning track"];
    var a = document.createElement("a");
    a.href = pick[0];
    a.textContent = pick[1] + " →";
    out.textContent = "";
    out.appendChild(a);
  });
})();

/* time slider */
(function () {
  var slider = document.getElementById("era");
  slider.addEventListener("input", function () {
    document.querySelectorAll(".era").forEach(function (d) { d.hidden = d.getAttribute("data-era") !== slider.value; });
  });
})();
