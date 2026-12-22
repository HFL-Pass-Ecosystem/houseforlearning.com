/* Shows the site's APPROVED daily items: title, source, date, link only.
   Usage: <section id="web-refresh" data-src="/data/web-refresh/latest.json"></section>
          <script src="/assets/web-refresh.js" defer></script>
   Reads a static JSON file; no third-party calls; text is inserted with textContent. */
(function () {
  var box = document.getElementById("web-refresh");
  if (!box) return;
  fetch(box.getAttribute("data-src") || "/data/web-refresh/latest.json", {cache: "no-cache"})
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (!d || !d.items || !d.items.length) { box.hidden = true; return; }
      var h = document.createElement("h2"); h.textContent = "In the news"; box.appendChild(h);
      var ul = document.createElement("ul");
      d.items.slice(0, 8).forEach(function (it) {
        if (!/^https?:\/\//.test(it.link)) return;
        var li = document.createElement("li"), a = document.createElement("a");
        a.href = it.link; a.rel = "noopener nofollow"; a.textContent = it.title;
        li.appendChild(a);
        li.appendChild(document.createTextNode(" \u2014 " + it.source + ", " + it.date));
        ul.appendChild(li);
      });
      box.appendChild(ul);
    }).catch(function () { box.hidden = true; });
})();
