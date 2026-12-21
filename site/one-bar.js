/* One bar: the same five places on every HFL-side site, and the door to the app. Made by one_bar.py. */
(function () {
  'use strict';
  var C = {"places":{"home":"index.html","learn":"courses.html","market":"marketplace.html","work":"workplace.html","pass":"/my-pass"},"app":"/app","langs":[],"words":{"en":["Home","Learn","Market","Work","My Pass","Open the app","Main places"],"hi":["होम","सीखें","बाज़ार","काम","मेरा पास","ऐप खोलें","मुख्य स्थान"],"ar":["الرئيسية","تعلّم","السوق","العمل","بطاقتي","افتح التطبيق","الأماكن الرئيسية"],"ur":["ہوم","سیکھیں","بازار","کام","میرا پاس","ایپ کھولیں","اہم مقامات"],"zh":["首页","学习","市场","工作","我的通行证","打开应用","主要栏目"],"es":["Inicio","Aprender","Mercado","Trabajo","Mi Pase","Abrir la app","Lugares principales"],"fr":["Accueil","Apprendre","Marché","Travail","Mon Pass","Ouvrir l'appli","Rubriques principales"],"pt":["Início","Aprender","Mercado","Trabalho","Meu Passe","Abrir o app","Lugares principais"],"ru":["Главная","Учёба","Рынок","Работа","Мой пропуск","Открыть приложение","Основные разделы"],"bn":["হোম","শিখুন","বাজার","কাজ","আমার পাস","অ্যাপ খুলুন","প্রধান স্থান"],"id":["Beranda","Belajar","Pasar","Kerja","Pass Saya","Buka aplikasi","Tempat utama"],"sw":["Mwanzo","Jifunze","Soko","Kazi","Pasi Yangu","Fungua programu","Sehemu kuu"],"tr":["Ana sayfa","Öğren","Pazar","İş","Pass'im","Uygulamayı aç","Ana yerler"],"vi":["Trang chủ","Học","Chợ","Việc làm","Pass của tôi","Mở ứng dụng","Các mục chính"],"ta":["முகப்பு","கற்க","சந்தை","வேலை","என் பாஸ்","செயலியைத் திற","முதன்மை இடங்கள்"]},"accent":null,"tint":null};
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
