/* Click-cut v1 (House for Learning /courses). Adds on top of the page; removes nothing.
   1) "Take me there" box: type a few letters, tap a result, you are on the course page.
   2) Picture tiles: one per chapter (counts, optional approved "from" price), jump to that chapter.
   3) Continue where you were: last course opened in this browser only (localStorage, never sent anywhere).
   4) Sticky strip: Home, Back, Next chapter, Top.
   Text is set with textContent only. Optional approved prices: assets/approved-prices.json {"<chapter title>":"from USD x"}; absent = no price shown. */
(function () {
  "use strict";
  var main = document.getElementById("main"); if (!main) return;
  var secs = [].slice.call(main.querySelectorAll("section.sec")).filter(function (s) { return s.querySelector("h2") && s.querySelector("ul.ws-plist"); });
  if (!secs.length) return;
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var items = [], chapters = [];
  secs.forEach(function (s, i) {
    var h = s.querySelector("h2"); if (!s.id) s.id = "cc-ch-" + i;
    var links = [].slice.call(s.querySelectorAll("ul.ws-plist a"));
    chapters.push({ id: s.id, title: h.textContent.trim(), n: links.length, hue: (i * 47) % 360 });
    links.forEach(function (a) { var hr = a.getAttribute("href"); if (!hr || hr === "#") return; items.push({ t: a.textContent.trim(), h: a.getAttribute("href"), ch: h.textContent.trim() }); });
  });
  var wrap = el("div", "cc-wrap"); wrap.setAttribute("role", "search");
  var lab = el("label", null, "Take me there"); lab.setAttribute("for", "cc-q"); lab.style.cssText = "display:block;font-weight:700;margin-bottom:6px";
  var row = el("div", "cc-find"), q = el("input"); q.id = "cc-q"; q.type = "search"; q.placeholder = "Type a course, e.g. nursing, solar, marketing"; q.autocomplete = "off";
  row.appendChild(q);
  var hint = el("p", "cc-hint", items.length + " courses on this page. Type 2 letters or more; press Enter to open the first match.");
  var res = el("ul", "cc-res"); res.setAttribute("aria-live", "polite");
  var cont = el("div", "cc-cont");
  var tiles = el("div", "cc-tiles"); tiles.setAttribute("aria-label", "Chapters");
  wrap.appendChild(lab); wrap.appendChild(row); wrap.appendChild(hint); wrap.appendChild(res); wrap.appendChild(cont); wrap.appendChild(tiles);
  var first = secs[0]; first.parentNode.insertBefore(wrap, first);

  function show() {
    var v = q.value.trim().toLowerCase(); res.textContent = "";
    if (v.length < 2) return;
    var ws = v.split(/\s+/), n = 0;
    for (var i = 0; i < items.length && n < 8; i++) {
      var hay = (items[i].t + " " + items[i].ch).toLowerCase();
      if (ws.every(function (w) { return hay.indexOf(w) > -1; })) {
        var li = el("li"), a = el("a", null, items[i].t); a.href = items[i].h; a.appendChild(el("small", null, items[i].ch)); li.appendChild(a); res.appendChild(li); n++;
      }
    }
    if (!n) res.appendChild(el("li", null, "No match yet. Try one word, or ask Ajan Loka (bottom right)."));
  }
  q.addEventListener("input", show);
  q.addEventListener("keydown", function (e) { if (e.key === "Enter") { var a = res.querySelector("a"); if (a) location.href = a.href; } });

  function drawTiles(prices) {
    tiles.textContent = "";
    chapters.forEach(function (c) {
      var a = el("a", "cc-tile"); a.href = "#" + c.id;
      a.style.setProperty("--cc-a", "hsl(" + c.hue + ",55%,32%)"); a.style.setProperty("--cc-b", "hsl(" + (c.hue + 40) % 360 + ",60%,42%)");
      a.appendChild(el("div", "cc-mono", c.title.charAt(0)));
      if (prices && prices[c.title]) a.appendChild(el("div", "cc-price", prices[c.title]));
      a.appendChild(el("b", null, c.title)); a.appendChild(el("span", null, c.n + (c.n === 1 ? " course" : " courses")));
      tiles.appendChild(a);
    });
  }
  drawTiles(null);
  try { fetch("assets/approved-prices.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (p) { if (p) drawTiles(p); }).catch(function () {}); } catch (e) {}

  try {
    var last = JSON.parse(localStorage.getItem("hfl-cc-last") || "null");
    if (last && last.h) { cont.style.display = "block"; cont.appendChild(document.createTextNode("Continue where you were: ")); var ca = el("a", null, last.t); ca.href = last.h; cont.appendChild(ca); }
    main.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("ul.ws-plist a, .cc-res a"); if (!a) return;
      var t = a.firstChild && a.firstChild.nodeType === 3 ? a.firstChild.nodeValue : a.textContent;
      localStorage.setItem("hfl-cc-last", JSON.stringify({ t: t.trim(), h: a.getAttribute("href") }));
    });
  } catch (e) {}

  var strip = el("nav", "cc-strip"); strip.setAttribute("aria-label", "Quick moves");
  var home = el("a", null, "Home"); home.href = "index.html";
  var back = el("button", null, "Back"); back.type = "button"; back.addEventListener("click", function () { history.back(); });
  var next = el("button", null, "Next chapter"); next.type = "button";
  next.addEventListener("click", function () {
    var y = window.scrollY + 80, tgt = null;
    for (var i = 0; i < secs.length; i++) { if (secs[i].getBoundingClientRect().top + window.scrollY > y) { tgt = secs[i]; break; } }
    (tgt || wrap).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  });
  var top = el("a", "cc-top", "Top"); top.href = "#main";
  [home, back, next, top].forEach(function (x) { strip.appendChild(x); });
  main.appendChild(strip);
})();
