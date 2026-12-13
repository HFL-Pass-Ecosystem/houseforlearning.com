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

/* time slider: words above, film strip below; both follow the slider */
(function () {
  var slider = document.getElementById("era"), strip = document.querySelector(".strip"), reel = strip.querySelector(".reel"), frames = reel.children;
  function show(smooth) {
    var n = +slider.value, f = frames[n];
    document.querySelectorAll(".era").forEach(function (d) { d.classList.toggle("on", +d.dataset.era === n); });
    for (var i = 0; i < frames.length; i++) { if (i === n) frames[i].setAttribute("aria-current", "true"); else frames[i].removeAttribute("aria-current"); }
    slider.setAttribute("aria-valuetext", f.getAttribute("aria-label"));
    strip.scrollTo({ left: f.offsetLeft - (strip.clientWidth - f.offsetWidth) / 2, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  }
  slider.addEventListener("input", function () { show(true); });
  reel.addEventListener("click", function (e) { var b = e.target.closest("[data-frame]"); if (b) { slider.value = b.dataset.frame; show(true); } });
  window.addEventListener("resize", function () { show(false); }); show(false);
})();

/* campus flight: plays over the photo, then gives the photo back */
(function () {
  var b = document.getElementById("fly"), v = null;
  function stop() { if (v) v.remove(); v = null; b.textContent = "▶ Fly over the campus"; }
  b.addEventListener("click", function () {
    if (v) return stop();
    v = document.createElement("video"); v.src = "assets/lead/campus-flight.mp4"; v.muted = true; v.playsInline = true; v.className = "fly";
    v.addEventListener("ended", stop); v.addEventListener("error", stop);
    b.before(v); b.textContent = "Back to the photo"; v.play().catch(stop);
  });
})();

/* Test yourself: choose an answer, see the reason */
document.addEventListener("click", function (e) {
  var b = e.target.closest(".quiz button"); if (!b) return;
  var box = b.parentNode, ok = b.hasAttribute("data-ok"), say = box.querySelector("[data-why]");
  box.querySelectorAll("button").forEach(function (x) { x.classList.remove("yes", "no"); });
  b.classList.add(ok ? "yes" : "no");
  say.textContent = ok ? "Correct. " + say.dataset.why : "Not quite. Please try again.";
});
