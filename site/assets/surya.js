/* Surya Namaskara carousel: hold-time or breathing-tempo mode. No autoplay; sound only after a tap. */
(function () {
  "use strict";
  var poses = window.SURYA_POSES || [];
  var $ = function (id) { return document.getElementById(id); };
  if (!poses.length || !$("sn")) return;

  var SAY = { "in": "Breathe in", out: "Breathe out", hold: "Hold gently", normal: "Breathe normally" };
  var i = 0, rounds = 1, timer = null, ac = null, nodes = null;
    var label = function (p) { return /^\d/.test(p.n) ? "Count " + p.n : p.n; };
  var mode = function () { return $("snMode").value; };
  var seconds = function () { return +$(mode() === "breath" ? "snTempo" : "snHold").value; };

  for (var s = 1; s <= 30; s++) $("snHold").add(new Option(s + (s === 1 ? " second" : " seconds"), s, s === 5, s === 5));
  [3, 5, 7, 9, 12].forEach(function (v) { $("snTempo").add(new Option(v + " seconds", v, v === 5, v === 5)); });

  poses.forEach(function (p, k) {
    var b = document.createElement("button");
    b.type = "button";
    var t = document.createElement("span");
    t.textContent = label(p) + ": " + p.sa;
    b.appendChild(t);
    b.addEventListener("click", function () { show(k); if (timer) run(); });
    $("snGrid").appendChild(b);
  });

  function show(k) {
    i = (k + poses.length) % poses.length;
    var p = poses[i];
    $("snCount").textContent = label(p) + " · Round " + rounds;
    $("snName").textContent = p.sa + " (" + p.en + ")";
    $("snBreath").textContent = SAY[p.br];
    $("snHow").textContent = p.how;
    var list = $("snGrid").children;
    for (var k2 = 0; k2 < list.length; k2++) list[k2].setAttribute("aria-current", k2 === i ? "true" : "false");
  }

  var SA = 261.63, RAGA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2], cache = {};
  function string(freq) {
    if (cache[freq]) return cache[freq];
    var n = Math.round(ac.sampleRate * 2.6), p = Math.round(ac.sampleRate / freq);
    var buf = ac.createBuffer(1, n, ac.sampleRate), y = buf.getChannelData(0), k;
    for (k = 0; k < p; k++) y[k] = Math.random() * 2 - 1;
    for (k = p + 1; k < n; k++) y[k] = 0.498 * (y[k - p] + y[k - p - 1]);
    var fade = Math.round(ac.sampleRate * 0.3);
    for (k = 0; k < fade; k++) y[n - 1 - k] *= k / fade;
    return (cache[freq] = buf);
  }
  function hush() {
    if (!nodes) return;
    var old = nodes; nodes = null;
    try {
      old.out.gain.setTargetAtTime(0, ac.currentTime, 0.08);
      old.src.forEach(function (s) { s.stop(ac.currentTime + 0.4); });
    } catch (e) {}
  }
  /* Soft sitar-style notes: rising on the in-breath, falling on the out-breath. */
  function tune(kind, secs) {
    if (!$("snSound").checked || !ac) return;
    var out = ac.createGain(), now = ac.currentTime + 0.05, count = Math.max(1, Math.floor(secs / 1.1));
    out.connect(ac.destination);
    nodes = { out: out, src: [] };
    function note(at, freq, level) {
      var s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = string(freq); g.gain.value = level;
      s.connect(g); g.connect(out); s.start(now + at); nodes.src.push(s);
    }
    note(0, SA / 2, 0.16);
    for (var k = 0; k < count; k++) {
      var step = kind === "in" ? k : kind === "out" ? count - 1 - k : 2 + (k % 2);
      note(k * secs / count, SA * RAGA[step % RAGA.length], 0.2);
    }
  }

  function run() {
    clearTimeout(timer);
    hush();
    var secs = seconds(), left = secs, br = poses[i].br;
    tune(br, secs);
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
    if (timer) run(); else hush();
  }
  ["snMode", "snHold", "snTempo", "snSound"].forEach(function (id) { $(id).addEventListener("change", swap); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });

  show(0);
  swap();
})();
