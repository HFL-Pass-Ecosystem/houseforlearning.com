#!/usr/bin/env python3
"""Site choices: the language bar and the privacy bar, the same on every page of a site.

Owner rule, 22 Dec 2026: both bars stand on every page of all seven sites and an upgrade never removes them.

* A slim strip at the top of each page always shows three buttons: Language, Data law and Privacy choices.
* "Data law" lists the data-protection law of 250 countries and places with its source (site_laws.json). A visitor picks one
  or none; nothing is picked for them. It is kept in this browser under "site-law" ({"country", "version", "date"}). It is a
  draft for a lawyer to review and claims no compliance. Where a page has an older "Data law" button, that button opens this
  box too, except on the older data-protection page, which shows its own table.
* On a first visit the privacy notice opens at the foot of the screen with Reject all, Accept all and Manage preferences,
  all the same size. "Privacy choices" opens the same settings again at any time, so a visitor can change their mind.
* Where a page already has its own privacy notice (.cookie) or language menu (window.SiteLang, [data-lang-toggle]), the
  strip opens those; nothing is shown twice. Every other page gets the ones in this file.

The answer is kept in this browser only, under "site-consent" ({"improve": true or false, "decided": "YYYY-MM-DD"}), the
same record the older notices use. Anything optional must ask first:  if (window.SiteChoices.allowed('improve')) ...
and may listen for the "site-consent" event. Until the visitor accepts, the answer is no.

Run on a built folder; safe to run again. It writes site-choices.js, site-choices.css, site-languages.json and site-laws.json, and adds
one script line to each page. Keep the copies of this file identical on all sites:

    import site_choices
    site_choices.apply(OUT, site="Yantra Global", privacy="/privacy/")
"""
import json
import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
TAG = re.compile(r'(?:<!-- site-choices -->)?<script src="[./]*site-choices\.js" defer></script>\n?')

# The words of the strip and the notice. Every other language can be added here. Not yet read by native speakers.
KEYS = ("language", "privacy", "notice", "statement", "reject", "accept", "manage")
WORDS = {
    "en": ("Language", "Privacy choices", "We set no advertising or tracking cookies. This browser keeps only what the site needs and your own choices. Anything optional waits for your yes.", "Privacy statement", "Reject all", "Accept all", "Manage preferences"),
    "ar": ("اللغة", "خيارات الخصوصية", "لا نستخدم ملفات تعريف ارتباط للإعلانات أو التتبع. يحتفظ هذا المتصفح فقط بما يحتاجه الموقع وباختياراتك. وكل ما هو اختياري ينتظر موافقتك.", "بيان الخصوصية", "رفض الكل", "قبول الكل", "إدارة التفضيلات"),
    "hi": ("भाषा", "गोपनीयता विकल्प", "हम विज्ञापन या ट्रैकिंग कुकी नहीं लगाते। यह ब्राउज़र केवल साइट के लिए ज़रूरी चीज़ें और आपके विकल्प रखता है। जो भी वैकल्पिक है, वह आपकी हाँ के बाद ही शुरू होता है।", "गोपनीयता विवरण", "सभी अस्वीकार करें", "सभी स्वीकार करें", "प्राथमिकताएँ चुनें"),
    "bn": ("ভাষা", "গোপনীয়তার পছন্দ", "আমরা বিজ্ঞাপন বা ট্র্যাকিং কুকি ব্যবহার করি না। এই ব্রাউজার শুধু সাইটের প্রয়োজনীয় তথ্য ও আপনার পছন্দ রাখে। ঐচ্ছিক সবকিছু আপনার সম্মতির অপেক্ষায় থাকে।", "গোপনীয়তা বিবৃতি", "সব প্রত্যাখ্যান", "সব গ্রহণ", "পছন্দ ঠিক করুন"),
    "es": ("Idioma", "Opciones de privacidad", "No usamos cookies de publicidad ni de seguimiento. Este navegador guarda solo lo que el sitio necesita y sus propias elecciones. Todo lo opcional espera su sí.", "Declaración de privacidad", "Rechazar todo", "Aceptar todo", "Gestionar preferencias"),
    "fr": ("Langue", "Choix de confidentialité", "Nous n’utilisons aucun cookie publicitaire ou de suivi. Ce navigateur garde seulement ce dont le site a besoin et vos propres choix. Tout ce qui est facultatif attend votre accord.", "Déclaration de confidentialité", "Tout refuser", "Tout accepter", "Gérer les préférences"),
    "id": ("Bahasa", "Pilihan privasi", "Kami tidak memasang cookie iklan atau pelacakan. Peramban ini hanya menyimpan yang dibutuhkan situs dan pilihan Anda. Semua yang opsional menunggu persetujuan Anda.", "Pernyataan privasi", "Tolak semua", "Terima semua", "Atur preferensi"),
    "pt": ("Idioma", "Opções de privacidade", "Não usamos cookies de publicidade nem de rastreamento. Este navegador guarda apenas o que o site precisa e as suas escolhas. Tudo o que é opcional espera o seu sim.", "Declaração de privacidade", "Rejeitar tudo", "Aceitar tudo", "Gerir preferências"),
    "ru": ("Язык", "Настройки конфиденциальности", "Мы не используем рекламные и отслеживающие файлы cookie. Браузер хранит только то, что нужно сайту, и ваш выбор. Всё необязательное ждёт вашего согласия.", "Политика конфиденциальности", "Отклонить всё", "Принять всё", "Настроить"),
    "sw": ("Lugha", "Chaguo za faragha", "Hatuweki vidakuzi vya matangazo wala vya kufuatilia. Kivinjari hiki huhifadhi tu kile tovuti inachohitaji na chaguo zako. Kila kitu cha hiari husubiri ruhusa yako.", "Taarifa ya faragha", "Kataa yote", "Kubali yote", "Simamia mapendeleo"),
    "ta": ("மொழி", "தனியுரிமைத் தேர்வுகள்", "விளம்பர அல்லது கண்காணிப்பு குக்கீகளை நாங்கள் பயன்படுத்துவதில்லை. தளத்திற்குத் தேவையானதையும் உங்கள் தேர்வுகளையும் மட்டுமே இந்த உலாவி வைத்திருக்கும். விருப்பமான எதுவும் உங்கள் சம்மதத்திற்குக் காத்திருக்கும்.", "தனியுரிமை அறிக்கை", "அனைத்தையும் நிராகரி", "அனைத்தையும் ஏற்கவும்", "விருப்பங்களை நிர்வகி"),
    "tr": ("Dil", "Gizlilik seçenekleri", "Reklam veya izleme çerezi kullanmıyoruz. Bu tarayıcı yalnızca sitenin gerek duyduklarını ve kendi seçimlerinizi saklar. İsteğe bağlı her şey onayınızı bekler.", "Gizlilik bildirimi", "Tümünü reddet", "Tümünü kabul et", "Tercihleri yönet"),
    "ur": ("زبان", "رازداری کے انتخاب", "ہم اشتہاری یا ٹریکنگ کوکیز استعمال نہیں کرتے۔ یہ براؤزر صرف وہی رکھتا ہے جو سائٹ کو درکار ہے اور آپ کے اپنے انتخاب۔ ہر اختیاری چیز آپ کی ہاں کا انتظار کرتی ہے۔", "رازداری کا بیان", "سب مسترد کریں", "سب قبول کریں", "ترجیحات منتخب کریں"),
    "vi": ("Ngôn ngữ", "Lựa chọn quyền riêng tư", "Chúng tôi không dùng cookie quảng cáo hay theo dõi. Trình duyệt này chỉ giữ những gì trang cần và lựa chọn của bạn. Mọi thứ tùy chọn đều chờ bạn đồng ý.", "Tuyên bố về quyền riêng tư", "Từ chối tất cả", "Chấp nhận tất cả", "Quản lý tùy chọn"),
    "zh": ("语言", "隐私选择", "我们不使用广告或跟踪 Cookie。此浏览器只保存网站所需的信息和您自己的选择。任何可选项目都会先征得您的同意。", "隐私声明", "全部拒绝", "全部接受", "管理偏好"),
}

JS = r"""/* Site choices: the language bar and the privacy bar on every page. Made by site_choices.py. */
(function () {
  'use strict';
  var C = __CONFIG__;
  var me = document.currentScript;
  if (!me || document.getElementById('site-choices') || window.SiteChoices) return;
  if (C.skip && new RegExp(C.skip).test(location.pathname)) return;
  try { if (window.self !== window.top) return; } catch (e) { return; }  /* a page shown inside another page */
  var root = me.src.replace(/[^\/]*$/, ''), mark = (/\?.*$/.exec(me.src) || [''])[0];
  var KEY = 'site-consent';
  var LAW = 'site-law', strip, langBtn, lawBtn, privBtn, bar, box, menu, laws, opener, choice = { improve: false, decided: '' };

  try { var kept = JSON.parse(localStorage.getItem(KEY) || '{}'); choice.improve = kept.improve === true; choice.decided = kept.decided || ''; } catch (e) {}
  function read() {  /* the older notices write the same record */
    try { var k = JSON.parse(localStorage.getItem(KEY) || '{}'); choice.improve = k.improve === true; choice.decided = k.decided || choice.decided; } catch (e) {}
    return { improve: choice.improve, decided: choice.decided };
  }
  window.SiteChoices = {
    get: read,
    allowed: function (what) { return read()[what] === true; },
    open: function () { openPrivacy(privBtn); },
    language: function () { openLanguage(langBtn); },
    law: function () { openLaw(lawBtn); },
    lawChoice: readLaw,  /* {country, version, date} or null */
    forgetLaw: function () { keepLaw(null); }  /* when a member signs out on a shared computer */
  };

  function words() {
    var l = (document.documentElement.lang || 'en').toLowerCase().split('-')[0];
    return C.words[l] || C.words.en;
  }
  function lang() {
    var l = (document.documentElement.lang || 'en').toLowerCase().split('-')[0];
    return C.panel[l] ? l : 'en';
  }
  function say(i) { return C.panel[lang()][i]; }  /* the words of the settings panel and the language list, see site_panel.json */
  function tell(e, text) {  /* a sentence of this site; one that is not translated yet stays English and says so */
    var own = (C.texts[lang()] || {})[text];
    e.textContent = own || text;
    if (!own && lang() !== 'en') { e.lang = 'en'; e.dir = 'ltr'; }
    return e;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function icon(d) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    p.setAttribute('d', d); s.appendChild(p);
    return s;
  }
  function button(cls, text, fn) {
    var b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  /* ---- privacy ---- */
  function native() { return document.querySelector('.cookie:not(#site-privacy)'); }
  function decide(improve) {
    choice = { improve: !!improve, decided: new Date().toISOString().slice(0, 10) };
    try {
      localStorage.setItem(KEY, JSON.stringify(choice));
      if (C.key) localStorage.setItem(C.key, improve ? 'accepted' : 'declined');
    } catch (e) { /* private window: the answer lasts for this page */ }
    if (bar) { bar.hidden = true; makeRoom(); }
    document.dispatchEvent(new CustomEvent('site-consent', { detail: read() }));
  }
  function decided() {
    if (read().decided) return true;
    try { return !!(C.key && localStorage.getItem(C.key)); } catch (e) { return false; }
  }
  function statement() {
    var a = el('a', '', words()[3]);
    a.href = C.own ? C.privacy : root + C.privacy;
    return a;
  }
  function notice() {
    var W = words();
    bar = el('div', 'cookie');  /* the class the assistants look for, so their button keeps clear of it */
    bar.id = 'site-privacy';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', W[1]);
    bar.setAttribute('data-one-still', '');  /* the style sheet places it above or beside the services bar */
    bar.setAttribute('data-cookie-banner', '');
    var p = el('p', '', W[2] + ' ');
    p.appendChild(statement());
    var row = el('div', 'sc-actions');
    row.appendChild(button('sc-btn', W[4], function () { decide(false); }));
    row.appendChild(button('sc-btn', W[5], function () { decide(true); }));
    row.appendChild(button('sc-btn', W[6], function () { openPrivacy(this); }));
    bar.appendChild(p);
    bar.appendChild(row);
    bar.hidden = decided();
    document.body.appendChild(bar);
    makeRoom();
    window.addEventListener('resize', makeRoom);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(makeRoom);
  }
  /* The platform's help, access and print buttons stand on the bar while it asks, never on its answers. Beside the
     services sidebar (1200 px and wider) that sidebar's own script already moves them. */
  function makeRoom() {
    var st = document.documentElement.style;  /* a page as tall as the screen can leave these two heights free */
    st.setProperty('--sc-top', (strip ? strip.offsetHeight : 0) + 'px');
    st.setProperty('--sc-bottom', (bar && !bar.hidden ? bar.offsetHeight : 0) + 'px');
    var side = document.body.classList.contains('has-one-bar') && window.matchMedia('(min-width: 1200px)').matches;
    st.setProperty('--sc-over', (!bar || bar.hidden || side ? 0 : -bar.offsetHeight) + 'px');
    endRoom();
  }
  /* A page's own header or side menu that is pinned to the top of the screen starts below the strip, and moves up to the
     top as the strip scrolls away. A layer that opens over everything is left alone. */
  var pinned = [], pinnedAt = 0;
  /* "Listen to this page" goes to the first free place upwards from its corner: never on the privacy answers, the light and
     dark buttons, the assistant or "Back to top". They come, go and move by themselves, so the place is measured. */
  function placeListen() {
    var f = document.querySelector('.a11y-fab');
    if (!f || !f.getClientRects().length) return;
    var left = f.offsetLeft, right = left + f.offsetWidth, base = f.offsetTop, high = f.offsetHeight, y = base, others = [];
    [].forEach.call(document.body.children, function (e) {
      var o = (e.shadowRoot && e.shadowRoot.querySelector('.fab')) || e, s = getComputedStyle(o), r = o.getBoundingClientRect();
      if (e === f || s.position !== 'fixed' || s.visibility === 'hidden' || (s.pointerEvents === 'none' && !o.matches('a, button')) || !r.width || r.height > window.innerHeight / 2) return;
      if (r.left < right + 8 && r.right > left - 8 && r.top > 60) others.push(r);
    });
    others.sort(function (a, b) { return b.bottom - a.bottom; }).forEach(function (r) {
      if (r.top < y + high + 8 && r.bottom > y - 8) y = r.top - high - 8;
    });
    document.documentElement.style.setProperty('--sc-listen', (y < 60 ? 0 : Math.round(y - base)) + 'px');
  }
  /* At the end of the page every link must have a place where no floating button covers it, such as the assistant,
     "We're listening", "Back to top" or "Listen to this page": the page gets the room to scroll it there. The buttons
     come, go and move by themselves, so they are measured, but only when the visitor is close to the end. */
  var floatNeed = 0, floatsUntil = Date.now() + 5000;  /* far from the end, only for five seconds after something new came */
  function floats() {
    var out = [];
    function add(o, held) {
      var s = getComputedStyle(o), r = o.getBoundingClientRect();
      if ((s.position !== 'fixed' && !held) || s.visibility === 'hidden' || s.opacity === '0' || (s.pointerEvents === 'none' && !o.matches('a, button'))) return;
      if (r.width && r.height && r.height <= 100 && r.width < window.innerWidth * 0.8 && r.top > window.innerHeight / 2) out.push(r);
    }
    [].forEach.call(document.body.children, function (e) {
      if (e === bar || e === strip) return;
      var fab = e.shadowRoot && e.shadowRoot.querySelector('.fab');
      add(fab || e);
      if (fab || e.matches('a, button')) return;
      var fixed = getComputedStyle(e).position === 'fixed';  /* an empty box, or one that lets presses through, may carry the button */
      if (fixed ? getComputedStyle(e).pointerEvents === 'none' : !e.offsetHeight)
        [].forEach.call((e.shadowRoot || e).querySelectorAll('a, button'), function (o) { add(o, fixed); });
    });
    return out;
  }
  function floatRoom() {
    var foot = document.querySelectorAll('footer'), last = foot[foot.length - 1], tall = window.innerHeight;
    var end = document.documentElement.scrollHeight - room - window.pageYOffset;  /* where the page ends, seen from the screen */
    if (!last || (end > tall * 2 && Date.now() > floatsUntil)) return;
    var asked = noticeRoom(), lift = 0, list = floats().sort(function (a, b) { return b.top - a.top; });
    [].forEach.call(last.querySelectorAll('a, button'), function (a) {
      [].forEach.call(a.getClientRects(), function (r) {
        var low = tall - asked - (end - r.bottom), y = low;  /* the lower edge of the link at the end of the page */
        if (!r.width) return;
        list.forEach(function (o) {
          if (r.right > o.left && r.left < o.right && y > o.top && y - r.height < o.bottom) y = o.top - 12;
        });
        lift = Math.max(lift, low - y);
      });
    });
    var need = lift ? Math.ceil(asked + lift) : 0;
    if (Math.abs(need - floatNeed) > 1) { floatNeed = need; endRoom(); }
  }
  function findPinned() {
    pinned.forEach(function (o) { o.el.style.top = o.top; });
    pinned = [];
    pinnedAt = 0;
    [].forEach.call(document.querySelectorAll('body *'), function (e) {
      var s = getComputedStyle(e);
      if (s.position !== 'fixed' || s.top !== '0px' || e.closest('#one-bar, #site-choices, .sc-box, #site-privacy')) return;
      if (s.display === 'none' || e.offsetHeight > 160 ? (parseInt(s.zIndex, 10) || 0) >= 60 : e.offsetWidth < 2) return;
      pinned.push({ el: e, top: e.style.top });
    });
    movePinned();
  }
  function movePinned() {
    var at = strip ? Math.max(0, Math.round(strip.getBoundingClientRect().bottom)) : 0;
    if (at === pinnedAt) return;
    pinnedAt = at;
    pinned.forEach(function (o) { o.el.style.top = at ? at + 'px' : o.top; });
  }
  /* While the question is open, a page can be scrolled far enough to show its last links above it. A page that fits the
     screen and has no links under the bar stays as it is. */
  var room = 0, watched, spacer;
  function noticeRoom() {
    var root = document.documentElement, n = bar || native();
    var top = n && !n.hidden && n.getClientRects().length && getComputedStyle(n).position === 'fixed' ? n.getBoundingClientRect().top : 0;
    if (top && (root.scrollHeight - room > window.innerHeight + 2 || [].some.call(document.querySelectorAll('footer a'), function (a) { return a.getBoundingClientRect().bottom > top; })))
      return Math.max(0, Math.ceil(window.innerHeight - top)) + 12;
    return 0;
  }
  function endRoom() {
    var n = bar || native(), need;
    if (n && n !== watched) {
      watched = n;
      new MutationObserver(endRoom).observe(n, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
    }
    need = Math.max(noticeRoom(), floatNeed);
    if (need === room) return;
    room = need;
    if (!spacer) { spacer = el('div', 'sc-room'); spacer.setAttribute('aria-hidden', 'true'); }
    spacer.style.cssText = 'display:block;flex:0 0 auto;grid-column:1/-1;width:1px;min-height:0;margin:0;padding:0;border:0;height:' + need + 'px';
    if (need) document.body.appendChild(spacer); else if (spacer.parentNode) spacer.parentNode.removeChild(spacer);
  }

  /* ---- the dialogs ---- */
  function shell(id, title) {
    var d = el('div', 'sc-box');
    d.id = id;
    d.hidden = true;
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', title);
    d.setAttribute('data-one-still', '');
    d.setAttribute('data-no-translate', '');  /* it has its own words; the "Read in" list must not send them for translation */
    d.lang = lang(); d.dir = /^(ar|ur)$/.test(d.lang) ? 'rtl' : 'ltr';
    var head = el('div', 'sc-head');
    head.appendChild(el('p', 'sc-title', title));
    head.appendChild(button('sc-close', say(0), function () { hide(d, true); }));
    d.appendChild(head);
    document.body.appendChild(d);
    return d;
  }
  function older(id) { var p = document.getElementById(id); if (p && p !== box && p !== menu && !p.hidden) p.hidden = true; }  /* a panel of lang.js */
  function show(d, from) {
    [box, menu, laws].forEach(function (o) { if (o && o !== d) hide(o); });
    older('consent-panel'); older('lang-panel');
    opener = from;
    d.hidden = false;
    d.scrollTop = 0;
    if (from) from.setAttribute('aria-expanded', 'true');
  }
  function hide(d, back) {
    if (!d || d.hidden) return;
    d.hidden = true;
    [langBtn, lawBtn, privBtn].forEach(function (b) { if (b) b.setAttribute('aria-expanded', 'false'); });
    if (back) (opener && opener.offsetParent ? opener : privBtn).focus();
  }

  function openPrivacy(from) {
    if (native() && document.querySelector('.cookie [data-consent-manage]')) {
      if (from !== privBtn) privBtn.click();
      return;  /* this page's own settings answer the button's data-consent-manage */
    }
    if (box && box.lang !== lang()) { box.remove(); box = null; }  /* the page changed its language */
    if (!box) {
      box = shell('site-privacy-settings', words()[1]);
      var need = el('label', 'sc-row'), a = el('input'); a.type = 'checkbox'; a.checked = true; a.disabled = true;
      need.appendChild(a); need.appendChild(el('span', '', say(1)));
      box.appendChild(need);
      box.appendChild(tell(el('p', 'sc-hint'), C.needed));
      var opt = el('label', 'sc-row'), b = el('input'); b.type = 'checkbox'; b.id = 'sc-improve';
      opt.appendChild(b); opt.appendChild(el('span', '', say(2)));
      box.appendChild(opt);
      box.appendChild(el('p', 'sc-hint', say(3)));
      if (C.outside.length) {
        box.appendChild(el('p', 'sc-sub', say(4)));
        var ul = el('ul', 'sc-list');
        C.outside.forEach(function (t) { ul.appendChild(tell(el('li'), t)); });
        box.appendChild(ul);
      }
      var p = el('p', 'sc-hint'); p.appendChild(statement()); box.appendChild(p);
      var row = el('div', 'sc-actions');
      row.appendChild(button('sc-btn', words()[4], function () { decide(false); hide(box, true); }));
      row.appendChild(button('sc-btn', words()[5], function () { decide(true); hide(box, true); }));
      row.appendChild(button('sc-btn', say(5), function () { decide(b.checked); hide(box, true); }));
      box.appendChild(row);
    }
    box.querySelector('#sc-improve').checked = read().improve;
    show(box, from || privBtn);
    box.querySelector('#sc-improve').focus();
  }

  /* ---- data law ---- */
  var LAWS, STATE = { F: 5, P: 6, S: 7 };
  function readLaw() {
    try { var k = JSON.parse(localStorage.getItem(LAW) || 'null'); return k && /^[A-Z]{2}$/.test(k.country) ? k : null; } catch (e) { return null; }
  }
  function keepLaw(code) {
    var k = code ? { country: code, version: LAWS.version, date: new Date().toISOString() } : null;
    try {
      if (k) localStorage.setItem(LAW, JSON.stringify(k)); else localStorage.removeItem(LAW);
      if (code) sessionStorage.setItem('dp-law', code); else sessionStorage.removeItem('dp-law');  /* the older data-protection page reads this */
    } catch (e) { /* private window: nothing is kept */ }
    document.dispatchEvent(new CustomEvent('site-law', { detail: k }));
  }
  function getLaws() {
    return LAWS ? Promise.resolve(LAWS) : fetch(root + 'site-laws.json' + mark).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (d) { LAWS = d; return d; });
  }
  function country(l) {  /* the browser's own name of the country in the page's language */
    try { return new Intl.DisplayNames([lang()], { type: 'region', fallback: 'none' }).of(l[0]) || l[1]; } catch (e) { return l[1]; }
  }
  function english(tag, cls, text) { var e = el(tag, cls, text); if (lang() !== 'en') { e.lang = 'en'; e.dir = 'ltr'; } return e; }
  function openLaw(from) {
    if (laws) { laws.remove(); laws = null; }  /* always the page's language of now and the choice of now */
    var d = laws = shell('site-law-box', C.law[lang()][0]), body = el('div');
    d.appendChild(body);
    show(d, from || lawBtn);
    var at = from && from !== lawBtn && from.getBoundingClientRect();
    if (at && at.height && at.top >= 0 && at.bottom < window.innerHeight / 2) {  /* below the header's own button, so that a second press can reach it */
      var top = Math.max(48, Math.round(at.bottom) + 8);
      d.style.top = top + 'px';
      d.style.maxHeight = 'calc(100vh - ' + (top + 82) + 'px)';
    }
    d.querySelector('.sc-close').focus();
    getLaws().then(function (data) { if (laws === d) lawList(body, data.words[lang()], data); })
      .catch(function () { if (laws === d) body.appendChild(el('p', 'sc-hint', C.law[lang()][1])); });
  }
  function lawList(body, T, data) {
    body.textContent = '';
    var mine = readLaw(), now = mine && data.laws.filter(function (l) { return l[0] === mine.country; })[0];
    body.appendChild(el('p', 'sc-hint', T[1]));
    if (now) {
      var p = el('p', 'sc-sub', T[16] + ': ' + country(now)), row = el('div', 'sc-actions');
      row.appendChild(button('sc-btn', T[8], function () { lawCard(body, T, data, now); }));
      row.appendChild(button('sc-btn', T[4], function () { keepLaw(null); lawList(body, T, data); body.querySelector('.sc-find').focus(); }));
      body.appendChild(p); body.appendChild(row);
    }
    var q = el('input', 'sc-find'), ul = el('ul', 'sc-langs sc-laws');
    q.type = 'search'; q.placeholder = T[2]; q.setAttribute('aria-label', T[2]);
    data.laws.map(function (l) { return [country(l), l]; }).sort(function (a, b) { return a[0].localeCompare(b[0], lang()); }).forEach(function (x) {
      var li = el('li'), b = button('sc-pick', x[0], function () { lawCard(body, T, data, x[1]); });
      li.setAttribute('data-find', (x[0] + ' ' + x[1][1] + ' ' + x[1][0]).toLowerCase());
      if (now === x[1]) b.setAttribute('aria-current', 'true');
      li.appendChild(b); ul.appendChild(li);
    });
    q.addEventListener('input', function () {
      var v = q.value.trim().toLowerCase();
      [].forEach.call(ul.children, function (li) { li.hidden = li.getAttribute('data-find').indexOf(v) < 0; });
    });
    body.appendChild(q); body.appendChild(ul);
    body.appendChild(el('p', 'sc-hint', T[11]));
    laws.scrollTop = 0;
    q.focus();
  }
  function lawCard(body, T, data, l) {
    body.textContent = '';
    var f = data.families[l[4]], row = el('div', 'sc-actions'), h = el('p', 'sc-sub', country(l)), ul = english('ul', 'sc-list');
    h.tabIndex = -1;
    body.appendChild(h);
    body.appendChild(english('p', 'sc-hint', l[2]));
    body.appendChild(el('p', 'sc-hint', T[STATE[l[3]]]));
    if (l[5]) {
      var p = el('p', 'sc-hint'), a = el('a', '', l[6] === 'o' ? T[9] : T[10]);
      a.href = l[5]; a.target = '_blank'; a.rel = 'noopener noreferrer'; p.appendChild(a); body.appendChild(p);
    }
    body.appendChild(el('p', 'sc-sub', T[8]));
    f.rights.forEach(function (t) { ul.appendChild(el('li', '', t)); });
    body.appendChild(ul);
    if (T[15]) body.appendChild(el('p', 'sc-hint', T[15]));
    body.appendChild(el('p', 'sc-hint', T[11] + ' ' + T[14]));
    row.appendChild(button('sc-btn', T[3], function () { keepLaw(l[0]); lawList(body, T, data); }));
    row.appendChild(button('sc-btn', T[13], function () { lawList(body, T, data); }));
    body.appendChild(row);
    laws.scrollTop = 0;
    h.focus();
  }

  /* ---- language ---- */
  function openLanguage(from) {
    var open = document.getElementById('lang-panel');
    if (open && !open.hidden) { if (window.SiteLang) window.SiteLang.close(true); else open.hidden = true; return; }
    if (window.SiteLang && window.SiteLang.open) { hide(box); hide(menu); hide(laws); older('consent-panel'); window.SiteLang.open(langBtn); worldInOlder(); return; }
    var theirs = document.querySelector('[data-lang-toggle]');
    if (theirs && document.getElementById('lang-panel')) { hide(box); hide(laws); older('consent-panel'); theirs.click(); worldInOlder(); return; }
    if (menu && menu.lang !== lang()) { menu.remove(); menu = null; }
    if (!menu) {
      menu = shell('site-language-menu', words()[0]);
      menu.setAttribute('translate', 'no');
      var own = document.querySelectorAll('#langs a[hreflang], #langs b[lang]');
      if (own.length) {
        var mine = el('ul', 'sc-langs');
        [].forEach.call(own, function (o) {
          var li = el('li'), c = o.cloneNode(true);
          if (o.tagName === 'B') c.setAttribute('aria-current', 'true');
          li.appendChild(c); mine.appendChild(li);
        });
        menu.appendChild(mine);
      }
      menu.appendChild(el('p', 'sc-hint', C.signedIn && new RegExp(C.signedIn).test(location.pathname) ?
        say(6) :
        say(7)));
      if (!(C.signedIn && new RegExp(C.signedIn).test(location.pathname))) {
        var q = el('input', 'sc-find'); q.type = 'search'; q.placeholder = say(8); q.setAttribute('aria-label', say(9));
        var ul = el('ul', 'sc-langs');
        menu.appendChild(q); menu.appendChild(ul);
        q.addEventListener('input', function () {
          var v = q.value.toLowerCase();
          [].forEach.call(ul.children, function (li) { li.hidden = li.textContent.toLowerCase().indexOf(v) < 0; });
        });
        fetch(root + 'site-languages.json' + mark).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (all) {
          var first = ['en', 'ar', 'hi', 'ur', 'bn', 'ta', 'te', 'ml', 'fr', 'es', 'zh-CN', 'ru', 'pt', 'de', 'tr', 'id', 'sw', 'tl'];
          all.unshift(['en', 'English', 'English']);
          function at(l) { var i = first.indexOf(l[0]); return i < 0 ? 99 : i; }
          all.map(function (l, i) { return [at(l), i, l]; }).sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; }).forEach(function (x) {
            var l = x[2], li = el('li'), a = el('a', '', l[1]);
            a.href = address(l[0]);
            if (l[3]) a.dir = 'rtl';
            if (l[2] !== l[1]) a.appendChild(el('small', '', ' ' + l[2]));
            li.appendChild(a); ul.appendChild(li);
          });
        }).catch(function () { menu.appendChild(el('p', 'sc-hint', say(10))); menu = null; });
      }
      if (C.world) worldLanguages(menu);
    }
    show(menu, from || langBtn);
    var f = menu.querySelector('input, a, button'); if (f) f.focus();
  }
  /* "Not in this list?": world-languages.js draws its own list into `place`. It gets our function for a language of our list,
     and none on a private page, so a private address never goes to an outside service. */
  function worldLanguages(box) {
    var place = el('div'), here = lang(), hidden = C.signedIn && new RegExp(C.signedIn).test(location.pathname);
    function start() {
      var q = box.querySelector('.sc-find, #lang-q');
      window.WorldLanguages.open(place, { query: q ? q.value : '', root: root, mark: mark, lang: here, desk: C.world.desk, contact: C.world.contact && (C.world.contact.charAt(0) === '/' ? '' : root) + C.world.contact, brand: C.world.brand, pick: hidden ? null : function (code) { location.href = address(code); } });
    }
    var more = button('sc-btn', C.law[here][2], function () {
      if (window.WorldLanguages) { start(); return; }
      var s = el('script'); s.src = root + 'world-languages.js' + mark;
      s.onload = start;
      s.onerror = function () { s.remove(); place.textContent = say(10); };
      document.head.appendChild(s);
    });
    var row = el('div', 'sc-actions sc-world'); row.appendChild(more);
    box.appendChild(row); box.appendChild(place);
  }
  /* An older language panel (lang.js) gets the same search, whichever button opened it. */
  function worldInOlder() {
    var p = document.getElementById('lang-panel');
    if (C.world && p && p !== menu && !p.hidden && !p.querySelector('.sc-world')) worldLanguages(p);
  }
  function address(code) {
    var page = location.href, m = /^(.+)\.translate\.goog$/.exec(location.hostname);
    if (m) {  /* already on the translated copy: go back to the original address */
      var host = m[1].replace(/--/g, '\u0000').replace(/-/g, '.').replace(/\u0000/g, '-');
      var qs = location.search.replace(/^\?/, '').split('&').filter(function (s) { return s && s.indexOf('_x_tr_') !== 0; }).join('&');
      page = 'https://' + host + location.pathname + (qs ? '?' + qs : '');
    }
    var is = (document.documentElement.getAttribute('data-page-lang') || document.documentElement.lang || 'en').split('-')[0];
    if (code === 'en' && (is === 'en' || m)) return page;
    return 'https://translate.google.com/translate?sl=auto&tl=' + encodeURIComponent(code) + '&u=' + encodeURIComponent(page);
  }

  function build() {
    var W = words();
    strip = el('div');
    strip.id = 'site-choices';
    strip.setAttribute('role', 'region');
    strip.setAttribute('aria-label', W[0] + ', ' + C.law[lang()][0] + ', ' + W[1]);
    langBtn = button('sc-top', '', function (e) {
      e.stopPropagation();
      if (menu && !menu.hidden) hide(menu, true); else openLanguage(langBtn);
    });
    langBtn.appendChild(icon('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm6.9 6h-3a15.7 15.7 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8ZM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4ZM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4H4.3Zm.8 2h3c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16Zm3-8h-3a8 8 0 0 1 4.4-3.6C8.9 5.5 8.400 6.700 8.100 8ZM12 20c-.8-1.200-1.500-2.500-1.900-4h3.800c-.4 1.500-1.100 2.800-1.900 4Zm2.300-6H9.700a14.700 14.700 0 0 1 0-4h4.600a14.700 14.700 0 0 1 0 4Zm.3 5.600c.6-1.100 1.100-2.300 1.400-3.600h3a8 8 0 0 1-4.400 3.600ZM16.400 14a16.500 16.500 0 0 0 0-4h3.400a8.200 8.200 0 0 1 0 4h-3.400Z'));
    langBtn.appendChild(el('span', '', W[0]));
    privBtn = button('sc-top', '', function () { hide(menu); hide(laws); older('lang-panel'); if (!native()) { if (box && !box.hidden) hide(box, true); else openPrivacy(privBtn); } });
    privBtn.appendChild(icon('M12 2 4 5v6c0 5 3.400 9.700 8 11 4.600-1.300 8-6 8-11V5l-8-3Zm-1.100 14.200-3.600-3.600 1.400-1.400 2.200 2.200 4.800-4.800 1.400 1.400-6.200 6.200Z'));
    privBtn.appendChild(el('span', '', W[1]));
    lawBtn = button('sc-top', '', function () { if (laws && !laws.hidden) hide(laws, true); else openLaw(lawBtn); });
    lawBtn.appendChild(icon('M11 2h2v2h6l3 7a4 4 0 0 1-8 0l2.500-5H13v13h4v2H7v-2h4V6H7.500L10 11a4 4 0 0 1-8 0l3-7h6V2ZM6 7.200 4.400 11h3.200L6 7.200Zm12 0L16.400 11h3.200L18 7.200Z'));
    lawBtn.appendChild(el('span', '', C.law[lang()][0]));
    [langBtn, lawBtn, privBtn].forEach(function (b) { b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); });
    var reader = C.reader && document.getElementById('readin');
    if (C.reader && !/^\/me(\/|$)/.test(location.pathname)) {  /* the platform's own "Read in" list stands in the strip */
      if (!reader) { reader = el('span'); reader.id = 'readin'; var s = el('script'); s.src = C.reader; document.head.appendChild(s); }
      reader.removeAttribute('style');
      strip.appendChild(reader);
      reader.setAttribute('data-no-translate', '');
    } else strip.appendChild(langBtn);
    strip.appendChild(lawBtn);
    strip.appendChild(privBtn);
    if (reader) {
      strip.classList.add('sc-reads');
      new MutationObserver(function () {  /* the page changed its language: our own words follow, other languages stay with the platform */
        var l = (document.documentElement.lang || 'en').toLowerCase().split('-')[0], w = C.words[l], t = C.law[l];
        if (!w || !t) return;
        privBtn.querySelector('span').firstChild.nodeValue = w[1];
        lawBtn.querySelector('span').firstChild.nodeValue = t[0];
        strip.setAttribute('aria-label', w[0] + ', ' + t[0] + ', ' + w[1]);
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
    document.body.insertBefore(strip, document.body.firstChild);
    /* A page with its own edges: the strip still reaches them. */
    var body = window.getComputedStyle(document.body), at = strip.getBoundingClientRect().top + window.pageYOffset;
    if (at > 0 && at < 80) strip.style.marginTop = '-' + at + 'px';
    ['Left', 'Right'].forEach(function (s) {
      var gap = parseFloat(body['margin' + s]) || 0;
      if (gap > 0 && gap < 40) { strip.style['margin' + s] = '-' + gap + 'px'; strip.style.width = 'auto'; }
    });
    if (native()) {
      privBtn.setAttribute('data-consent-manage', '');
      endRoom();
      window.addEventListener('resize', endRoom);
    } else notice();
    window.addEventListener('load', endRoom);
    findPinned();
    window.addEventListener('load', findPinned);
    window.addEventListener('resize', findPinned);
    setInterval(function () { placeListen(); floatRoom(); }, 500);
    if (window.MutationObserver) new MutationObserver(function () { floatsUntil = Date.now() + 5000; }).observe(document.body, { childList: true });
    window.addEventListener('scroll', movePinned, { passive: true });
    document.body.classList.add('has-site-choices');
    document.addEventListener('click', function (e) {
      [box, menu, laws].forEach(function (d) { if (d && !d.hidden && document.contains(e.target) && !d.contains(e.target) && !strip.contains(e.target) && !(bar && bar.contains(e.target))) hide(d); });
    });
    document.addEventListener('click', function () { setTimeout(worldInOlder, 60); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { hide(box, true); hide(menu, true); hide(laws, true); } });
    document.addEventListener('click', function (e) {  /* an older "Data law" button opens the same box, with the same list */
      var old = e.target.closest && e.target.closest('.dp-law-btn');
      if (!old) return;
      e.preventDefault(); e.stopPropagation();
      if (laws && !laws.hidden && opener === old) hide(laws, true); else openLaw(old);
    }, true);
  }

  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = root + 'site-choices.css' + mark;
  css.onload = css.onerror = function () { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build(); };
  document.head.appendChild(css);
})();
"""

CSS = """/* Site choices: the language bar and the privacy bar on every page. Made by site_choices.py. */
#site-choices { box-sizing: border-box; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0 8px; width: 100%; max-width: none;
  min-height: 36px; margin: 0; padding: 0 12px; position: relative; z-index: 60; float: none; grid-column: 1 / -1; flex: 0 0 auto;
  background: #0b2a4a; color: #fff; font: 600 14px/1.2 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; letter-spacing: normal; text-transform: none; }
#site-choices .sc-top { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; width: auto; margin: 0; padding: 0 10px; border: 0; border-radius: 0; box-shadow: none;
  background: transparent; color: #fff; font: inherit; letter-spacing: inherit; text-transform: none; cursor: pointer; }
#site-choices .sc-top svg { width: 18px; height: 18px; fill: currentColor; flex: none; }
#site-choices .sc-top span { color: inherit; font: inherit; }
#site-choices .sc-top:hover, #site-choices .sc-top[aria-expanded="true"] { background: rgba(255, 255, 255, .18); color: #fff; }
#site-choices button:focus-visible, #site-choices select:focus-visible { outline: 3px solid #ffd24a; outline-offset: -3px; }
#site-choices #readin { display: inline-flex; align-items: center; gap: 6px; margin: 0; color: #fff; font: inherit; }
#site-choices #readin label { color: #fff; margin: 0; font: inherit; }
#site-choices #readin select { min-height: 32px; max-width: 190px; width: auto; margin: 0; font: inherit; font-weight: 400; color: #14202e; background: #fff; border: 1px solid #fff; border-radius: 6px; }

#site-privacy { box-sizing: border-box; position: fixed; left: 0; right: 0; top: auto; bottom: 0; z-index: 2147482900; width: auto; max-width: none; margin: 0; transform: none;
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 10px 20px; padding: 12px 16px; background: #fff; color: #14202e; border: 0; border-radius: 0;
  border-top: 3px solid #0b66a8; box-shadow: 0 -8px 28px rgba(11, 26, 46, .28); font: 400 14px/1.45 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; text-align: start; }
#site-privacy[hidden], .sc-box[hidden], .sc-box [hidden] { display: none !important; }
/* "Listen to this page": placeListen() finds its free place. */
.a11y-fab { translate: 0 var(--sc-listen, 0px); }
/* The "Tools" button of the tool pages stands above the "We're listening" link, not on it. */
body:has(> .hubbar) .hubbar { bottom: 58px; }
@media (max-width: 1023px), (hover: none) and (pointer: coarse) and (max-width: 1400px) { body:has(> nav.tabs) > .hy-presence { bottom: calc(74px + env(safe-area-inset-bottom, 0px)); } }  /* above the member home's own tabs */
.acc-btn, .wd-fab, .pp-print, .pp-note, .pp-badge, .hubbar { translate: 0 var(--sc-over, 0px); }
#site-privacy p { flex: 1 1 320px; max-width: 820px; margin: 0; padding: 0; color: inherit; font: inherit; }
#site-privacy a, .sc-box a { color: #0a558c; text-decoration: underline; }
body.has-one-bar #site-privacy { bottom: calc(62px + env(safe-area-inset-bottom, 0px)); }
#site-privacy .sc-actions { flex: 0 1 500px; }
.sc-actions { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; }
.sc-actions .sc-btn { flex: 1 1 130px; min-height: 44px; width: auto; margin: 0; padding: 6px 14px; border: 2px solid #0a558c; border-radius: 10px; box-shadow: none; background: #0a558c; color: #fff;
  font: 600 14px/1.2 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; letter-spacing: normal; text-transform: none; cursor: pointer; }
.sc-actions .sc-btn:hover { background: #083f69; color: #fff; }
.sc-btn:focus-visible, .sc-box a:focus-visible, .sc-box input:focus-visible, .sc-close:focus-visible { outline: 3px solid #e08a00; outline-offset: 2px; }

.sc-box { box-sizing: border-box; position: fixed; top: 48px; bottom: auto; left: auto; right: 12px; inset-inline: auto 12px; z-index: 2147483647; width: min(440px, calc(100vw - 24px)); max-height: calc(100vh - 130px);
  overflow-y: auto; overscroll-behavior: contain; margin: 0; padding: 14px 16px 18px; background: #fff; color: #14202e; border: 1px solid #9aa8b8; border-radius: 14px;
  box-shadow: 0 20px 50px rgba(11, 26, 46, .35); font: 400 15px/1.45 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; text-align: start; }
.sc-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin: 0 0 10px; }
.sc-head .sc-title { min-width: 0; overflow-wrap: anywhere; margin: 0; padding: 0; color: #14202e; font: 700 18px/1.3 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; }
.sc-head .sc-close { flex: none; min-height: 40px; width: auto; margin: 0; padding: 0 14px; border: 1px solid #7b8a9a; border-radius: 10px; box-shadow: none; background: #fff; color: #14202e; font: 600 14px/1 'Segoe UI', Roboto, Arial, sans-serif; text-transform: none; cursor: pointer; }
.sc-box .sc-row { display: flex; gap: 10px; align-items: center; min-height: 40px; margin: 0; color: inherit; font-weight: 600; cursor: pointer; }
.sc-box .sc-row input { width: 22px; height: 22px; min-height: 0; margin: 0; flex: none; appearance: auto; accent-color: #0a558c; }
.sc-box .sc-hint { margin: 0 0 12px; color: #3b4856; font: 400 14px/1.45 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; }
.sc-box .sc-sub { margin: 0 0 4px; color: inherit; font-weight: 600; }
.sc-box .sc-list { margin: 0 0 12px; padding: 0; padding-inline-start: 18px; color: #3b4856; font-size: 14px; list-style: disc; }
.sc-box .sc-find { box-sizing: border-box; width: 100%; min-height: 44px; margin: 0 0 8px; padding: 0 12px; border: 1px solid #7b8a9a; border-radius: 10px; background: #fff; color: #14202e; font: inherit; }
.sc-box .sc-langs { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px 8px; margin: 0 0 12px; padding: 0; list-style: none; }
.sc-box .sc-langs li { margin: 0; padding: 0; }
.sc-box .sc-langs a, .sc-box .sc-langs b { display: block; padding: 9px 10px; border-radius: 8px; color: #14202e; font-weight: 600; text-decoration: none; }
.sc-box .sc-langs a:hover, .sc-box .sc-langs [aria-current] { background: #dcebf7; color: #14202e; }
.sc-box .sc-langs small { color: #4a5866; font-weight: 400; }

/* A page's own settings and language menu open above the assistant's button. */
#consent-panel, #lang-panel { z-index: 2147483000 !important; }
/* A passing welcome note stays behind the privacy bar. */
.hflw-t { z-index: 2147482800 !important; }
/* A page's own notice: refusing is as easy as accepting, and nothing covers the buttons. */
.cookie:not(#site-privacy) .cookie-actions { display: grid; grid-template-columns: repeat(3, minmax(max-content, 1fr)); gap: 8px; align-items: stretch; }
.cookie:not(#site-privacy) .cookie-actions button { width: auto; min-width: 0; margin: 0; }
.cookie:not(#site-privacy) .cookie-actions [data-consent-manage] { order: 3; }
.cookie.lx-cookie .cookie-actions button { box-sizing: border-box; flex: 1 1 130px; min-height: 40px; margin: 0; padding: 6px 14px; border: 2px solid #0a558c; border-radius: 8px; background: #0a558c; color: #fff; font-weight: 600; font-size: 13px; line-height: 1.2; text-decoration: none; opacity: 1; }

.sc-box .sc-actions { margin: 0 0 12px; }
.sc-box .sc-laws .sc-pick { display: block; width: 100%; min-height: 40px; margin: 0; padding: 9px 10px; border: 0; border-radius: 8px; box-shadow: none; background: transparent; color: #14202e;
  font: 600 15px/1.3 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; letter-spacing: normal; text-align: start; text-transform: none; cursor: pointer; }
.sc-box .sc-laws .sc-pick:hover, .sc-box .sc-laws .sc-pick[aria-current] { background: #dcebf7; color: #14202e; }
.sc-box .sc-pick:focus-visible { outline: 3px solid #e08a00; outline-offset: -2px; }

@media (max-width: 899px), (pointer: coarse) { #site-choices, #site-choices .sc-top { min-height: 44px; } #site-choices #readin select { min-height: 38px; } }
@media (max-width: 599px) {
  #site-choices { justify-content: space-between; flex-wrap: nowrap; padding: 0 4px; gap: 0; font-size: 13px; }
  #site-choices .sc-top { flex: 0 1 auto; min-width: min-content; padding: 0 6px; gap: 4px; text-align: start; }
  #site-choices .sc-top span { white-space: normal; }
  #site-choices.sc-reads { display: grid; grid-template-columns: auto auto minmax(min-content, max-content) minmax(min-content, max-content); }
  #site-choices.sc-reads #readin { display: contents; }
  #site-choices #readin-note { order: 9; grid-column: 1 / -1; box-sizing: border-box; padding: 0 6px; }
  #site-choices #readin-note:not(:empty) { padding-bottom: 6px; }
  #site-choices .sc-top svg { width: 16px; height: 16px; }
  #site-choices #readin select { max-width: 27vw; }
  #site-privacy { padding: 10px 12px; font-size: 13px; }
  #site-privacy p { flex-basis: 100%; }
  #site-privacy .sc-actions { flex-basis: 100%; }
  #site-privacy .sc-btn { flex: 1 1 100px; padding: 4px 6px; font-size: 13px; }
  .cookie:not(#site-privacy) .cookie-actions { width: 100%; grid-template-columns: 1fr 1fr; }
  .cookie:not(#site-privacy) .cookie-actions [data-consent-manage] { grid-column: 1 / -1; }
}
@media (max-width: 599px) { #site-choices.sc-reads .sc-top svg { display: none; } }
@media (max-width: 359px) {
  #site-choices .sc-top svg { display: none; }
  .lx-tr .dp-law-btn { display: none !important; }  /* the header has no room for it; the same button stands right above */
  #site-choices.sc-reads .sc-top { padding: 0 4px; }
  #site-choices #readin select { max-width: 20vw; }
}
@media (min-width: 1200px) {
  body.has-one-bar #site-privacy { bottom: 0; left: var(--one-room, 92px); }
  body.has-one-bar[dir="rtl"] #site-privacy, [dir="rtl"] body.has-one-bar #site-privacy { left: 0; right: var(--one-room, 92px); }
}
@media print { #site-choices, #site-privacy, .sc-box { display: none !important; } }
"""

NEEDED = "Your answer to this notice, your language, and what you save yourself, such as a list or a cart, kept in this browser."


with open(os.path.join(HERE, "site_panel.json"), encoding="utf-8") as _f:
    PANEL = json.load(_f)  # per language: 11 fixed texts of the panel, then the sentences of the sites, in the order of "en"
FIXED = 11
with open(os.path.join(HERE, "site_laws.json"), encoding="utf-8") as _f:
    LAWS = json.load(_f)  # version, words per language, families of rights, and the 250 rows: code, name, law, F/P/S, family, source, o(fficial)/r(eference)
LAW_WORDS = {k: [v[0], v[12], v[17]] for k, v in LAWS["words"].items()}  # needed before the file is opened: button, "did not load", "search all languages"


def _texts(used):
    """{language: {English sentence: translation}} of the sentences this site shows."""
    at = {s: i for i, s in enumerate(PANEL["en"]) if i >= FIXED and s in used}
    return {k: {s: v[i] for s, i in at.items()} for k, v in PANEL.items() if k != "en"}


def config(site, privacy, key="", own=False, outside=(), skip=None, reader=None, signed_in=None, needed=NEEDED, world=None):
    """`privacy` is the address of the privacy statement, from this site's root (own=True: as written). `key` is the name an
    older notice of this site keeps its answer under. `outside` lists, in plain words, the outside services pages use.
    `world` = {"desk" or "contact": address (a contact page counts from this site's root), "brand": short name} shows "Search all languages" under the language list. The three
    files of the world list (world-languages.js, world-languages.css, site_world.json) must then stand beside site-choices.js."""
    if world and not (world.get("desk") or world.get("contact")):
        raise ValueError("world needs a desk or a contact page, or a visitor's request ends nowhere")
    return {"site": site, "privacy": privacy, "key": key, "own": own, "outside": list(outside), "skip": skip, "reader": reader,
            "signedIn": signed_in, "needed": needed, "world": world or None, "law": LAW_WORDS, "words": WORDS,
            "panel": {k: v[:FIXED] for k, v in PANEL.items()}, "texts": _texts([needed] + list(outside))}


def script(settings):
    return JS.replace("__CONFIG__", json.dumps(settings, ensure_ascii=False, separators=(",", ":")))


def _write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


WORLD = ("world-languages.js", "world-languages.css", "site_world.json")


def write(out, settings):
    """Writes the four files into `out`, and the three of the world list where a site shows it."""
    _write(os.path.join(out, "site-choices.js"), script(settings))
    _write(os.path.join(out, "site-choices.css"), CSS)
    with open(os.path.join(HERE, "site_languages.json"), encoding="utf-8") as f:
        _write(os.path.join(out, "site-languages.json"), f.read())
    with open(os.path.join(HERE, "site_laws.json"), encoding="utf-8") as f:
        _write(os.path.join(out, "site-laws.json"), f.read())
    if settings["world"]:
        for name in WORLD:
            shutil.copyfile(os.path.join(HERE, name), os.path.join(out, name))


def apply(out, site, privacy, skip=(), shared=None, **more):
    """Adds both bars to every page under `out`. `skip` names folders or files left alone. `shared` is a script that pages
    already load and that itself loads site-choices.js: only the pages without it get a script line."""
    out = os.path.abspath(out)
    write(out, config(site, privacy, own=privacy.startswith("/"), **more))
    done = 0
    for folder, dirs, files in os.walk(out):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for name in files:
            path = os.path.join(folder, name)
            rel = os.path.relpath(path, out).replace(os.sep, "/")
            if not name.endswith(".html") or any(rel == s or rel.startswith(s.rstrip("/") + "/") for s in skip):
                continue
            with open(path, encoding="utf-8") as f:
                text = f.read()
            clean = TAG.sub("", text)
            at = clean.find("</head>")  # never on a lower-cased copy: a Turkish capital I with a dot grows there, and the place shifts
            if at < 0 or 'http-equiv="refresh"' in clean.lower():
                continue
            if shared and shared in clean:
                new = clean
            else:
                new = clean[:at] + '<script src="%ssite-choices.js" defer></script>\n' % ("../" * rel.count("/")) + clean[at:]
            done += 1
            if new != text:
                _write(path, new)
    print("site_choices: language bar and privacy bar on %d pages" % done)
    return done
