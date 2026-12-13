/* Surya Namaskara carousel: hold-time or breathing-tempo mode. No autoplay; sound only after a tap. */
(function () {
  "use strict";
  var poses = window.SURYA_POSES || [];
  var $ = function (id) { return document.getElementById(id); };
  if (!poses.length || !$("sn")) return;

  var SAY = { "in": "Breathe in", out: "Breathe out", hold: "Hold gently", normal: "Breathe normally" };
  var i = 0, rounds = 1, timer = null, ac = null, nodes = null;
  var src = function (k) { return "assets/yoga/surya/" + (k < 10 ? "0" : "") + k + ".webp"; };
  var label = function (p) { return /^\d/.test(p.n) ? "Count " + p.n : p.n; };
  var mode = function () { return $("snMode").value; };
  var seconds = function () { return +$(mode() === "breath" ? "snTempo" : "snHold").value; };

  for (var s = 1; s <= 30; s++) $("snHold").add(new Option(s + (s === 1 ? " second" : " seconds"), s, s === 5, s === 5));
  [3, 5, 7, 9, 12].forEach(function (v) { $("snTempo").add(new Option(v + " seconds", v, v === 5, v === 5)); });

  poses.forEach(function (p, k) {
    var b = document.createElement("button");
    b.type = "button";
    var img = document.createElement("img");
    img.src = src(k); img.alt = ""; img.loading = "lazy"; img.width = 1020; img.height = 900;
    var t = document.createElement("span");
    t.textContent = label(p) + ": " + p.sa;
    b.appendChild(img); b.appendChild(t);
    b.addEventListener("click", function () { show(k); if (timer) run(); });
    $("snGrid").appendChild(b);
  });

  function show(k) {
    i = (k + poses.length) % poses.length;
    var p = poses[i];
    $("snImg").src = src(i);
    $("snImg").alt = p.en + " (" + p.sa + ")";
    $("snCount").textContent = label(p) + " · Round " + rounds;
    $("snName").textContent = p.sa + " (" + p.en + ")";
    $("snBreath").textContent = SAY[p.br];
    $("snHow").textContent = p.how;
    var list = $("snGrid").children;
    for (var k2 = 0; k2 < list.length; k2++) list[k2].setAttribute("aria-current", k2 === i ? "true" : "false");
  }

  function hush() {
    if (nodes) { try { nodes.osc.forEach(function (o) { o.stop(); }); } catch (e) {} nodes = null; }
  }
  function tone(kind, secs) {
    hush();
    if (mode() !== "breath" || !$("snSound").checked || !ac) return;
    var now = ac.currentTime, g = ac.createGain();
    var from = kind === "out" ? 1 : kind === "in" ? 0 : 0.35;
    var to = kind === "out" ? 0 : kind === "in" ? 1 : 0.35;
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.03 + 0.1 * from, now + 0.25);
    g.gain.linearRampToValueAtTime(0.03 + 0.1 * to, now + secs - 0.25);
    g.gain.linearRampToValueAtTime(0, now + secs);
    g.connect(ac.destination);
    nodes = { osc: [1, 1.5].map(function (mult) {
      var o = ac.createOscillator();
      o.frequency.setValueAtTime((196 + 66 * from) * mult, now);
      o.frequency.linearRampToValueAtTime((196 + 66 * to) * mult, now + secs);
      o.connect(g); o.start(now); o.stop(now + secs);
      return o;
    }) };
  }

  function run() {
    clearTimeout(timer);
    var secs = seconds(), left = secs, br = poses[i].br;
    tone(br, secs);
    (function tick() {
      $("snLeft").textContent = left + " s";
      timer = setTimeout(function () {
        if (--left > 0) return tick();
        if (i === poses.length - 1) rounds++;
        show(i + 1); run();
      }, 1000);
    })();
  }
  function stop() {
    clearTimeout(timer); timer = null; hush();
    $("snPlay").textContent = "Start";
    $("snLeft").textContent = "";
  }

  $("snPlay").addEventListener("click", function () {
    if (timer) return stop();
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!ac && AC) ac = new AC();
    if (ac && ac.state === "suspended") ac.resume();
    this.textContent = "Pause";
    run();
  });
  $("snPrev").addEventListener("click", function () { show(i - 1); if (timer) run(); });
  $("snNext").addEventListener("click", function () { show(i + 1); if (timer) run(); });
  $("snRestart").addEventListener("click", function () { stop(); rounds = 1; show(0); });
  function swap() {
    var breathing = mode() === "breath";
    $("snHoldL").hidden = breathing;
    $("snTempoL").hidden = !breathing;
    $("snSoundL").hidden = !breathing;
    if (timer) run(); else hush();
  }
  ["snMode", "snHold", "snTempo", "snSound"].forEach(function (id) { $(id).addEventListener("change", swap); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });

  show(0);
  swap();
})();
