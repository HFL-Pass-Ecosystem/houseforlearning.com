#!/usr/bin/env python3
"""One bar: the same five places on every HFL-side site (Home, Learn, Market, Work, My Pass) and the door to the app.

The app and the platform pages already carry these five places. This step gives a static site the same bar, so a
visitor finds the same places wherever they are. Phones get the bar at the bottom of the screen, wider screens a
slim strip at the bottom centre with the "Open the app" door.

Run on a built folder; safe to run again. It writes one-bar.js and one-bar.css into the folder and adds one script
line to the head of each page. No page text changes. For the HFL-side sites only.

    import one_bar
    one_bar.apply(OUT, places={"home": "index.html", "learn": "courses.html"}, accent="#0A6CB4")

A place given as a file name ("shop.html") or a folder ("courses/", "" for the home page) is a page of this site;
a place that starts with "/" is an address the site's own application answers; a place left out goes to the platform.
"""
import json
import os
import re

PLATFORM = "https://ahfl-platform-9iuq.onrender.com"
DEFAULTS = {"home": "index.html", "learn": PLATFORM + "/pathways", "market": PLATFORM + "/marketplace",
            "work": PLATFORM + "/jobs", "pass": PLATFORM + "/start"}
APP = PLATFORM + "/app/"
MARK = "<!-- one-bar -->"
TAG = re.compile(r"<!-- one-bar --><script[^>]*></script>\n?")
LANG_FILE = re.compile(r"^([a-z]{2})-(.+\.html)$")

# The five place names and the app door in the languages the sites publish.
WORDS = {
    "en": ["Home", "Learn", "Market", "Work", "My Pass", "Open the app", "Main places"],
    "hi": ["होम", "सीखें", "बाज़ार", "काम", "मेरा पास", "ऐप खोलें", "मुख्य स्थान"],
    "ar": ["الرئيسية", "تعلّم", "السوق", "العمل", "بطاقتي", "افتح التطبيق", "الأماكن الرئيسية"],
    "ur": ["ہوم", "سیکھیں", "بازار", "کام", "میرا پاس", "ایپ کھولیں", "اہم مقامات"],
    "zh": ["首页", "学习", "市场", "工作", "我的通行证", "打开应用", "主要栏目"],
    "es": ["Inicio", "Aprender", "Mercado", "Trabajo", "Mi Pase", "Abrir la app", "Lugares principales"],
    "fr": ["Accueil", "Apprendre", "Marché", "Travail", "Mon Pass", "Ouvrir l'appli", "Rubriques principales"],
    "pt": ["Início", "Aprender", "Mercado", "Trabalho", "Meu Passe", "Abrir o app", "Lugares principais"],
    "ru": ["Главная", "Учёба", "Рынок", "Работа", "Мой пропуск", "Открыть приложение", "Основные разделы"],
    "bn": ["হোম", "শিখুন", "বাজার", "কাজ", "আমার পাস", "অ্যাপ খুলুন", "প্রধান স্থান"],
    "id": ["Beranda", "Belajar", "Pasar", "Kerja", "Pass Saya", "Buka aplikasi", "Tempat utama"],
    "sw": ["Mwanzo", "Jifunze", "Soko", "Kazi", "Pasi Yangu", "Fungua programu", "Sehemu kuu"],
    "tr": ["Ana sayfa", "Öğren", "Pazar", "İş", "Pass'im", "Uygulamayı aç", "Ana yerler"],
    "vi": ["Trang chủ", "Học", "Chợ", "Việc làm", "Pass của tôi", "Mở ứng dụng", "Các mục chính"],
    "ta": ["முகப்பு", "கற்க", "சந்தை", "வேலை", "என் பாஸ்", "செயலியைத் திற", "முதன்மை இடங்கள்"],
}

JS = r"""/* One bar: the same five places on every HFL-side site, and the door to the app. Made by one_bar.py. */
(function () {
  'use strict';
  var C = __CONFIG__;
  var me = document.currentScript;
  if (!me || document.getElementById('one-bar')) return;
  var root = me.src.replace(/[^\/]*$/, '');
  var here = location.href.split('#')[0].split('?')[0];
  var rel = here.indexOf(root) === 0 ? here.slice(root.length) : '';
  var lm = /^([a-z]{2})-(.+\.html)$/.exec(rel);
  var pre = lm && C.langs.indexOf(lm[1]) >= 0 ? lm[1] + '-' : '';
  var bare = (pre ? lm[2] : rel).replace(/(^|\/)index\.html$/, '$1');
  var lang = (pre ? lm[1] : (document.documentElement.lang || 'en')).toLowerCase().slice(0, 2);
  var W = C.words[lang] || C.words.en;
  var ICON = {
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    learn: 'M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z',
    market: 'M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z',
    work: 'M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z',
    pass: 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
    app: 'M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z'
  };
  var KEYS = ['home', 'learn', 'market', 'work', 'pass'];

  function own(target) { return !/^(https?:|\/)/.test(target); }
  function href(target) {
    if (!own(target)) return target;
    var q = target.indexOf('?') >= 0 ? target.slice(target.indexOf('?')) : '';
    var page = q ? target.slice(0, target.indexOf('?')) : target;
    return root + (pre && page && page.indexOf('/') < 0 ? pre : '') + page + q;
  }
  function link(key, label, target, cls) {
    var a = document.createElement('a');
    a.href = href(target);
    if (cls) a.className = cls;
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', ICON[key]);
    svg.appendChild(p);
    a.appendChild(svg);
    var s = document.createElement('span');
    s.textContent = label;
    a.appendChild(s);
    return a;
  }

  var bar;
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = root + 'one-bar.css';
  css.onload = function () { styled = true; lift(); };
  document.head.appendChild(css);
  var styled = false;
  function scan(scope, h) {
    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el === bar || bar.contains(el)) continue;
      if (el.shadowRoot) scan(el.shadowRoot, h);
      if (el.getAttribute('data-one-lift')) continue;
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none') continue;
      var b = parseFloat(cs.bottom);
      if (isNaN(b) || b > 180) continue;
      if (el.getBoundingClientRect().height > window.innerHeight * 0.6) continue;
      el.style.setProperty('bottom', (b + h + 6) + 'px', 'important');
      el.setAttribute('data-one-lift', '1');
    }
  }
  /* Wide screens: a full-width notice at the bottom of the page (a cookie notice) keeps its place and the bar sits above it. */
  function clear(scope, found) {
    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el === bar || bar.contains(el)) continue;
      if (el.shadowRoot) clear(el.shadowRoot, found);
      var cs = window.getComputedStyle(el);
      if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue;
      var r = el.getBoundingClientRect();
      if (r.width >= window.innerWidth * 0.4 && r.height > 0 && r.height < window.innerHeight * 0.4 && r.bottom >= window.innerHeight - 40) {
        found.top = Math.min(found.top, r.top);
      }
    }
  }
  /* Help, chat and notice buttons that sit at the bottom of the screen move up, so the bar never covers them. */
  function lift() {
    if (!bar || !styled || window.getComputedStyle(bar).position !== 'fixed') return;
    if (window.innerWidth >= 1100) {
      var found = { top: window.innerHeight };
      clear(document.body, found);
      if (found.top < window.innerHeight) bar.style.setProperty('bottom', (window.innerHeight - found.top + 10) + 'px');
      else bar.style.removeProperty('bottom');
      return;
    }
    bar.style.removeProperty('bottom');
    var h = bar.offsetHeight;
    if (h && h < 120) scan(document.body, h);
  }
  function build() {
    bar = document.createElement('div');  /* a div, so a site's own rules for nav never reach the bar */
    bar.id = 'one-bar';
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', W[6]);
    if (C.accent) bar.style.setProperty('--one-accent', C.accent);
    if (C.tint) bar.style.setProperty('--one-tint', C.tint);
    var current = '';
    function page(k) { return C.places[k].split('?')[0].replace(/(^|\/)index\.html$/, '$1'); }
    KEYS.forEach(function (k) {
      var t = C.places[k];
      if (!current && own(t) && t.indexOf('?') >= 0 && page(k) === bare && location.search === t.slice(t.indexOf('?'))) current = k;
    });
    KEYS.forEach(function (k) {
      if (!current && own(C.places[k]) && C.places[k].indexOf('?') < 0 && page(k) === bare) current = k;
    });
    KEYS.forEach(function (k) {
      var t = page(k);
      if (!current && own(C.places[k]) && t && t.slice(-1) === '/' && bare.indexOf(t) === 0) current = k;
    });
    KEYS.forEach(function (k) {
      var t = C.places[k];
      if (!current && t.charAt(0) === '/' && location.pathname.indexOf(t) === 0) current = k;
    });
    KEYS.forEach(function (k, i) {
      var a = link(k, W[i], C.places[k]);
      if (k === current) { a.className = 'on'; a.setAttribute('aria-current', 'page'); }
      bar.appendChild(a);
    });
    bar.appendChild(link('app', W[5], C.app, 'app'));
    document.body.appendChild(bar);
    document.body.classList.add('has-one-bar');
    lift();
    window.setTimeout(lift, 1500);
    window.setTimeout(lift, 4000);
    document.addEventListener('click', function () { window.setTimeout(lift, 400); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
"""

CSS = """/* One bar: the five places shared by every HFL-side site and the app (see one-bar.js). Made by one_bar.py. */
#one-bar { --one-accent: #0B6BB0; --one-tint: #d6e6f5; position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147482000;
  top: auto; width: auto; height: auto; max-width: none; transform: none; float: none; overflow: visible;
  display: flex; flex-direction: row; flex-wrap: nowrap; align-items: stretch; justify-content: space-around;
  box-sizing: border-box; margin: 0; background: #fff; letter-spacing: normal; text-transform: none;
  border-top: 1px solid #c9d3df; padding: 4px 4px calc(4px + env(safe-area-inset-bottom, 0px));
  font: 12px/1.2 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; box-shadow: 0 -2px 10px rgba(11, 26, 46, .08); }
#one-bar a { flex: 1 1 0; min-width: 0; min-height: 52px; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 3px; color: #3d4a5c; text-decoration: none; border-radius: 12px; text-align: center;
  margin: 0; padding: 0; border: 0; background: none; box-shadow: none; width: auto; height: auto; font: inherit; }
#one-bar a span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#one-bar a svg { width: 24px; height: 24px; fill: currentColor; padding: 2px 14px; border-radius: 14px; box-sizing: content-box; }
#one-bar a.on { color: var(--one-accent); font-weight: 600; }
#one-bar a span { display: block; color: inherit; font: inherit; margin: 0; padding: 0; }
#one-bar a.on svg { background: var(--one-tint); }
#one-bar a:hover { color: var(--one-accent); }
#one-bar a:focus-visible { outline: 3px solid #1a5fd0; outline-offset: -3px; }
#one-bar a.app { display: none; }
body.has-one-bar { padding-bottom: calc(68px + env(safe-area-inset-bottom, 0px)); }
@media (min-width: 840px) {
  #one-bar { left: 50%; right: auto; bottom: 14px; transform: translateX(-50%); border: 1px solid #c9d3df;
    border-radius: 18px; padding: 4px 8px; gap: 2px; font-size: 13px; }
  #one-bar a { flex: none; flex-direction: row; gap: 6px; min-height: 44px; padding: 0 14px; }
  #one-bar a svg { padding: 0; width: 20px; height: 20px; }
  #one-bar a.on svg { background: none; }
  #one-bar a.on { background: var(--one-tint); }
  #one-bar a.app, #one-bar a.app:hover { display: flex; background: var(--one-accent); color: #fff; font-weight: 600; margin-inline-start: 6px; }
  body.has-one-bar { padding-bottom: 78px; }
}
@media print { #one-bar { display: none; } body.has-one-bar { padding-bottom: 0; } }
"""


def _pages(out):
    for folder, dirs, files in os.walk(out):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for name in files:
            if name.endswith(".html"):
                yield os.path.join(folder, name)


def apply(out, places=None, accent=None, tint=None, app=APP, skip=(), pages=True):
    """Adds the bar to every page under `out`. `skip` holds folder names (relative to out) left alone.
    With pages=False only one-bar.js and one-bar.css are written, for a site whose shared script loads the bar."""
    out = os.path.abspath(out)
    chosen = dict(DEFAULTS)
    chosen.update(places or {})
    # A place that starts with "/" is an address the site's own application answers (a sign-in door); it is not a file.
    local = [v.split("?")[0] for v in chosen.values() if not v.startswith(("http", "/"))]
    for page in local:  # "courses/" and "" name a folder's index.html
        if not os.path.isfile(os.path.join(out, page + "index.html" if page == "" or page.endswith("/") else page)):
            raise SystemExit("one_bar: place page %r is not in %s" % (page, out))
    # A language is kept in the bar's links only when every place page of this site exists in that language.
    langs = sorted({m.group(1) for m in (LANG_FILE.match(n) for n in os.listdir(out)) if m})
    langs = [code for code in langs if code in WORDS and
             all(os.path.isfile(os.path.join(out, code + "-" + page)) for page in local if page and "/" not in page)]
    config = {"places": chosen, "app": app, "langs": langs, "words": WORDS, "accent": accent, "tint": tint}
    with open(os.path.join(out, "one-bar.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(JS.replace("__CONFIG__", json.dumps(config, ensure_ascii=False, separators=(",", ":"))))
    with open(os.path.join(out, "one-bar.css"), "w", encoding="utf-8", newline="\n") as f:
        f.write(CSS)
    done = 0
    for path in (_pages(out) if pages else ()):
        rel = os.path.relpath(path, out).replace(os.sep, "/")
        if any(rel == s or rel.startswith(s.rstrip("/") + "/") for s in skip):
            continue
        with open(path, encoding="utf-8") as f:
            text = f.read()
        clean = TAG.sub("", text)
        at = clean.lower().find("</head>")
        if at < 0:
            continue
        up = "../" * rel.count("/")
        new = clean[:at] + MARK + '<script src="%sone-bar.js" defer></script>\n' % up + clean[at:]
        if new != text:
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                f.write(new)
        done += 1
    print("one_bar: bar on %d pages, languages kept in links: %s" % (done, ", ".join(langs) or "none"))
    return done


if __name__ == "__main__":
    import sys
    apply(sys.argv[1])
