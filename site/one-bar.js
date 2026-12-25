/* One bar: the same services bar on every page of this family of sites: a sidebar on computers, a bar at the foot of the
   screen on phones and small tablets. Made by one_bar.py. */
(function () {
  'use strict';
  var C = {"bar":[{"label":"Home","icon":"M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z","to":"index.html","tier":1},{"label":"Learn","icon":"M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z","to":"courses.html","tier":1},{"label":"Market","icon":"M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z","to":"marketplace.html","tier":1},{"label":"Work","icon":"M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z","to":"workplace.html","tier":1},{"label":"My Pass","icon":"M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z","to":"/my-pass","tier":1},{"label":"Shop","icon":"M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm6 16H6V8h2v2c0 .55.45 1 1 1s1-.45 1-1V8h4v2c0 .55.45 1 1 1s1-.45 1-1V8h2v12z","to":"https://hfl-phygital-markets.com/shop.html","tier":2},{"label":"Services","icon":"M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z","to":"https://yantra-global.com/services/","tier":2},{"label":"Get a quote","icon":"M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z","to":"https://yantra-global.com/contact/","tier":2},{"label":"Pathways","icon":"M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z","to":"career-pathways.html","tier":3},{"label":"Careers","icon":"M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z","to":"https://hfl-pass.com/careers","tier":3},{"label":"Industries","icon":"M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z","to":"https://yantra-global.com/industries/","tier":3},{"label":"Energy","icon":"M7 2v11h3v9l7-12h-4l4-8z","to":"https://yantra-global.com/energy/","tier":4},{"label":"Library","icon":"M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z","to":"https://yantra-global.com/library/","tier":4},{"label":"Invest","icon":"M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z","to":"https://hflglobalinvestments.com/partners.html","tier":4},{"label":"Co-working","icon":"M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z","to":"https://yantra-global.com/members/spaces/","tier":5},{"label":"Business apps","icon":"M15 9H9v6h6V9zm-2 4h-2v-2h2v2zm8-2V9h-2V7c0-1.1-.9-2-2-2h-2V3h-2v2h-2V3H9v2H7c-1.1 0-2 .9-2 2v2H3v2h2v2H3v2h2v2c0 1.1.9 2 2 2h2v2h2v-2h2v2h2v-2h2c1.1 0 2-.9 2-2v-2h2v-2h-2v-2h2zm-4 6H7V7h10v10z","to":"https://hfl-pass.com/apps","tier":5},{"label":"My order","icon":"M20 2H4c-1 0-2 .9-2 2v3.01c0 .72.43 1.34 1 1.69V20c0 1.1 1.1 2 2 2h14c.9 0 2-.9 2-2V8.7c.57-.35 1-.97 1-1.69V4c0-1.1-1-2-2-2zm-5 12H9v-2h6v2zm5-7H4V4h16v3z","to":"https://yantra-global.com/order/","tier":5},{"label":"Help","icon":"M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z","to":"support.html","tier":5}],"groups":[{"title":"Choose your space","items":[["House for Learning: learners, partners, staff","choose-your-space.html"],["HFL Global: institutions, partners, staff","https://hflglobalinvestments.com/choose-your-space.html"],["HFL-Pass: members, partners, staff","https://hfl-pass.com/for"],["Phygital Markets: shoppers, sellers, staff","https://hfl-phygital-markets.com/choose-your-space.html"],["Yantra Global: buyers, partners, staff","https://yantra-global.com/for/"]]},{"title":"Learn","items":[["House for Learning courses","catalogue.html"],["Career pathways","career-pathways.html"],["Foundation course","foundation.html"],["Yantra Global courses","https://yantra-global.com/courses/"],["HFL Global programmes","https://hflglobalinvestments.com/programmes.html"],["BIM academy","bim-academy.html"],["Electrical academy","electrical-academy.html"],["Webinars and live classes","webinars.html"],["Craft Guild","https://hfl-phygital-markets.com/guild.html"],["Yoga for life","yoga.html"],["Study and work in Canada","canada-pathways.html"]]},{"title":"Shop","items":[["All offers","https://hfl-phygital-markets.com/shop.html"],["Goods made to order","https://hfl-phygital-markets.com/goods.html"],["Fashion","https://hfl-phygital-markets.com/fashion.html"],["HFL Classics e-books","https://hfl-phygital-markets.com/classics.html"],["Packaging","https://hfl-phygital-markets.com/shop.html?type=packaging"],["Custom request","https://hfl-phygital-markets.com/custom.html"],["HFL-Pass marketplace","https://hfl-pass.com/marketplace"],["Sell with us","https://hfl-phygital-markets.com/sell.html"],["Delivery and returns","https://hfl-phygital-markets.com/returns.html"],["Your cart","https://hfl-phygital-markets.com/cart.html"]]},{"title":"Trade and supply","items":[["Yantra Global marketplace","https://yantra-global.com/marketplace/"],["Product catalogue","https://yantra-global.com/catalogue/"],["Upload a bill of materials","https://yantra-global.com/trade/rfq-bom/"],["Get a written quote","https://yantra-global.com/contact/"],["Bulk buyers","https://yantra-global.com/bulk-buyer/"],["Line cards","https://yantra-global.com/line-cards/"],["Business desk","https://hfl-phygital-markets.com/business.html"],["Your order","https://yantra-global.com/order/"]]},{"title":"Services and technology","items":[["All services","https://yantra-global.com/services/"],["Turnkey solutions","https://yantra-global.com/services/turnkey-solutions/"],["Engineering and technical","https://yantra-global.com/services/technical-services/"],["Licence services","https://yantra-global.com/services/licence-services/"],["Technology","https://yantra-global.com/technology/"],["AI development","https://yantra-global.com/marketplace/ai-development/"],["Energy","https://yantra-global.com/energy/"],["Industries","https://yantra-global.com/industries/"],["Solutions for organisations","https://hflglobalinvestments.com/enterprise-solutions.html"]]},{"title":"Work and careers","items":[["Jobs","https://hfl-pass.com/jobs"],["Careers by sector","https://hfl-pass.com/careers"],["Work board: 51 fields","https://hfl-phygital-markets.com/work.html"],["Kinds of work","https://yantra-global.com/marketplace/workplace/"],["Join as a professional","https://yantra-global.com/members/participate/"],["Earn with us","https://hfl-phygital-markets.com/earn.html"],["Co-working spaces","https://yantra-global.com/members/spaces/"],["HFL Global careers and skills","https://hflglobalinvestments.com/careers.html"]]},{"title":"Invest and partner","items":[["Invest and partner","https://hflglobalinvestments.com/partners.html"],["Opportunities","https://hflglobalinvestments.com/grow-opportunities.html"],["Large energy projects","https://hflglobalinvestments.com/energy-projects.html"],["50 sector communities","https://hflglobalinvestments.com/communities.html"],["Small business support","https://hflglobalinvestments.com/grow-msme-channel-development.html"],["Incubators and accelerators","https://hflglobalinvestments.com/grow-incubators.html"],["Become a certified partner","https://yantra-global.com/certified-partner/"],["Partner with House for Learning","partner.html"]]},{"title":"Tools and library","items":[["Business apps","https://hfl-pass.com/apps"],["HFL One","https://hfl-pass.com/one/"],["Studio: images, PDFs, media","studio/index.html"],["Busbar weight","https://hfl-pass.com/calc/busbar-weight"],["Power factor correction","https://hfl-pass.com/calc/power-factor-correction"],["Three-phase load","https://hfl-pass.com/calc/three-phase-load"],["Yantra Global library","https://yantra-global.com/library/"],["HFL Global library","https://hflglobalinvestments.com/library/"],["Story library","stories.html"]]},{"title":"My account and help","items":[["Join","https://hfl-pass.com/join"],["Sign in","https://hfl-pass.com/login"],["Membership fees","https://hfl-pass.com/fees"],["HFL Circle","https://hfl-phygital-markets.com/club.html"],["Learner support","support.html"],["Questions and answers","faq.html"],["Help from HFL Global","https://hflglobalinvestments.com/help.html"],["Contact us","contact.html"]]},{"title":"Our sites","items":[["House for Learning",""],["HFL Global Investments","https://hflglobalinvestments.com/"],["HFL-Pass","https://hfl-pass.com/"],["HFL Phygital Markets","https://hfl-phygital-markets.com/"],["Yantra Global","https://yantra-global.com/"]]}],"app":"/app","appLabel":"Open the app","appIcon":"M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z","moreIcon":"M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z","langs":[],"words":{"hi":{"Home":"होम","Learn":"सीखें","Market":"बाज़ार","Work":"काम","My Pass":"मेरा पास","Open the app":"ऐप खोलें","All services":"सभी सेवाएँ","Shop":"दुकान","Services":"सेवाएँ","Get a quote":"कोटेशन लें","Pathways":"मार्ग","Careers":"करियर","Industries":"उद्योग","Energy":"ऊर्जा","Library":"पुस्तकालय","Invest":"निवेश","Co-working":"को-वर्किंग","Business apps":"बिज़नेस ऐप","My order":"मेरा ऑर्डर","Help":"मदद"},"ar":{"Home":"الرئيسية","Learn":"تعلّم","Market":"السوق","Work":"العمل","My Pass":"بطاقتي","Open the app":"افتح التطبيق","All services":"كل الخدمات","Shop":"المتجر","Services":"الخدمات","Get a quote":"اطلب عرض سعر","Pathways":"المسارات","Careers":"الوظائف","Industries":"القطاعات","Energy":"الطاقة","Library":"المكتبة","Invest":"الاستثمار","Co-working":"العمل المشترك","Business apps":"تطبيقات الأعمال","My order":"طلبي","Help":"المساعدة"},"ur":{"Home":"ہوم","Learn":"سیکھیں","Market":"بازار","Work":"کام","My Pass":"میرا پاس","Open the app":"ایپ کھولیں","All services":"تمام خدمات","Shop":"دکان","Services":"خدمات","Get a quote":"کوٹیشن لیں","Pathways":"راستے","Careers":"کیریئر","Industries":"صنعتیں","Energy":"توانائی","Library":"لائبریری","Invest":"سرمایہ کاری","Co-working":"کو ورکنگ","Business apps":"کاروباری ایپس","My order":"میرا آرڈر","Help":"مدد"},"zh":{"Home":"首页","Learn":"学习","Market":"市场","Work":"工作","My Pass":"我的通行证","Open the app":"打开应用","All services":"全部服务","Shop":"商店","Services":"服务","Get a quote":"获取报价","Pathways":"路径","Careers":"职业","Industries":"行业","Energy":"能源","Library":"图书馆","Invest":"投资","Co-working":"联合办公","Business apps":"商务应用","My order":"我的订单","Help":"帮助"},"es":{"Home":"Inicio","Learn":"Aprender","Market":"Mercado","Work":"Trabajo","My Pass":"Mi Pase","Open the app":"Abrir la app","All services":"Todos los servicios","Shop":"Tienda","Services":"Servicios","Get a quote":"Pedir precio","Pathways":"Itinerarios","Careers":"Carreras","Industries":"Sectores","Energy":"Energía","Library":"Biblioteca","Invest":"Invertir","Co-working":"Coworking","Business apps":"Apps de empresa","My order":"Mi pedido","Help":"Ayuda"},"fr":{"Home":"Accueil","Learn":"Apprendre","Market":"Marché","Work":"Travail","My Pass":"Mon Pass","Open the app":"Ouvrir l'appli","All services":"Tous les services","Shop":"Boutique","Services":"Services","Get a quote":"Devis","Pathways":"Parcours","Careers":"Carrières","Industries":"Secteurs","Energy":"Énergie","Library":"Bibliothèque","Invest":"Investir","Co-working":"Coworking","Business apps":"Applis métier","My order":"Ma commande","Help":"Aide"},"pt":{"Home":"Início","Learn":"Aprender","Market":"Mercado","Work":"Trabalho","My Pass":"Meu Passe","Open the app":"Abrir o app","All services":"Todos os serviços","Shop":"Loja","Services":"Serviços","Get a quote":"Pedir cotação","Pathways":"Percursos","Careers":"Carreiras","Industries":"Setores","Energy":"Energia","Library":"Biblioteca","Invest":"Investir","Co-working":"Coworking","Business apps":"Apps de negócios","My order":"Meu pedido","Help":"Ajuda"},"ru":{"Home":"Главная","Learn":"Учёба","Market":"Рынок","Work":"Работа","My Pass":"Мой пропуск","Open the app":"Открыть приложение","All services":"Все услуги","Shop":"Магазин","Services":"Услуги","Get a quote":"Запрос цены","Pathways":"Маршруты","Careers":"Карьера","Industries":"Отрасли","Energy":"Энергия","Library":"Библиотека","Invest":"Инвестиции","Co-working":"Коворкинг","Business apps":"Бизнес-приложения","My order":"Мой заказ","Help":"Помощь"},"bn":{"Home":"হোম","Learn":"শিখুন","Market":"বাজার","Work":"কাজ","My Pass":"আমার পাস","Open the app":"অ্যাপ খুলুন","All services":"সব সেবা","Shop":"দোকান","Services":"সেবা","Get a quote":"দর জানুন","Pathways":"পথ","Careers":"ক্যারিয়ার","Industries":"শিল্প","Energy":"শক্তি","Library":"গ্রন্থাগার","Invest":"বিনিয়োগ","Co-working":"কো-ওয়ার্কিং","Business apps":"ব্যবসার অ্যাপ","My order":"আমার অর্ডার","Help":"সাহায্য"},"id":{"Home":"Beranda","Learn":"Belajar","Market":"Pasar","Work":"Kerja","My Pass":"Pass Saya","Open the app":"Buka aplikasi","All services":"Semua layanan","Shop":"Toko","Services":"Layanan","Get a quote":"Minta harga","Pathways":"Jalur","Careers":"Karier","Industries":"Industri","Energy":"Energi","Library":"Perpustakaan","Invest":"Investasi","Co-working":"Coworking","Business apps":"Aplikasi bisnis","My order":"Pesanan saya","Help":"Bantuan"},"sw":{"Home":"Mwanzo","Learn":"Jifunze","Market":"Soko","Work":"Kazi","My Pass":"Pasi Yangu","Open the app":"Fungua programu","All services":"Huduma zote","Shop":"Duka","Services":"Huduma","Get a quote":"Omba bei","Pathways":"Njia","Careers":"Ajira","Industries":"Sekta","Energy":"Nishati","Library":"Maktaba","Invest":"Wekeza","Co-working":"Ofisi shirikishi","Business apps":"Programu za biashara","My order":"Oda yangu","Help":"Msaada"},"tr":{"Home":"Ana sayfa","Learn":"Öğren","Market":"Pazar","Work":"İş","My Pass":"Pass'im","Open the app":"Uygulamayı aç","All services":"Tüm hizmetler","Shop":"Mağaza","Services":"Hizmetler","Get a quote":"Teklif al","Pathways":"Yollar","Careers":"Kariyer","Industries":"Sektörler","Energy":"Enerji","Library":"Kütüphane","Invest":"Yatırım","Co-working":"Ortak ofis","Business apps":"İş uygulamaları","My order":"Siparişim","Help":"Yardım"},"vi":{"Home":"Trang chủ","Learn":"Học","Market":"Chợ","Work":"Việc làm","My Pass":"Pass của tôi","Open the app":"Mở ứng dụng","All services":"Tất cả dịch vụ","Shop":"Cửa hàng","Services":"Dịch vụ","Get a quote":"Báo giá","Pathways":"Lộ trình","Careers":"Nghề nghiệp","Industries":"Ngành","Energy":"Năng lượng","Library":"Thư viện","Invest":"Đầu tư","Co-working":"Làm việc chung","Business apps":"Ứng dụng kinh doanh","My order":"Đơn hàng","Help":"Trợ giúp"},"ta":{"Home":"முகப்பு","Learn":"கற்க","Market":"சந்தை","Work":"வேலை","My Pass":"என் பாஸ்","Open the app":"செயலியைத் திற","All services":"அனைத்து சேவைகள்","Shop":"கடை","Services":"சேவைகள்","Get a quote":"விலை கேட்க","Pathways":"பாதைகள்","Careers":"தொழில்கள்","Industries":"துறைகள்","Energy":"ஆற்றல்","Library":"நூலகம்","Invest":"முதலீடு","Co-working":"கூட்டுப் பணியிடம்","Business apps":"வணிகச் செயலிகள்","My order":"என் ஆர்டர்","Help":"உதவி"},"en":{}},"accent":null,"tint":null,"skip":null,"base":null,"lift":true,"guide":"assets/site-guide.js"};
  var me = document.currentScript;
  if (!me || document.getElementById('one-bar')) return;
  if (C.skip && new RegExp(C.skip).test(location.pathname)) return;
  var root = C.base ? location.origin + C.base : me.src.replace(/[^\/]*$/, '');
  var here = location.href.split('#')[0].split('?')[0];
  var rel = here.indexOf(root) === 0 ? here.slice(root.length) : '';
  var lm = /^([a-z]{2})-(.+\.html)$/.exec(rel);
  var pre = lm && C.langs.indexOf(lm[1]) >= 0 ? lm[1] + '-' : '';
  var bare = (pre ? lm[2] : rel).replace(/(^|\/)index\.html$/, '$1');
  var lang = (lm ? lm[1] : (document.documentElement.lang || 'en')).toLowerCase().slice(0, 2);
  var W = C.words[lang] || {};
  function say(text) { return W[text] || text; }

  function own(target) { return !/^(https?:|\/)/.test(target); }
  function href(target) {
    if (!own(target)) return target;
    var at = target.search(/[?#]/);
    var tail = at >= 0 ? target.slice(at) : '';
    var page = at >= 0 ? target.slice(0, at) : target;
    return root + (pre && page && page.indexOf('/') < 0 ? pre : '') + page + tail;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function icon(d) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    return svg;
  }
  function fill(node, d, label) {
    node.appendChild(icon(d));
    node.appendChild(el('span', '', say(label)));
    return node;
  }

  var bar, panel, more;
  var styled = false;
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = me.src.replace(/\.js(\?.*)?$/, '.css$1');
  css.onload = function () { styled = true; settle(); };
  document.head.appendChild(css);

  /* The sidebar starts at this width; the style sheet uses the same number. */
  var wide = window.matchMedia('(min-width: 1200px)');
  var side = '';  /* the edge the sidebar stands on: left, or right on a right-to-left page */

  /* Menus, chat and notice boxes fixed to the screen make room: up from the bar on phones, sideways from the sidebar. */
  function move(node, prop, value) {
    var kept = node.getAttribute('data-one-moved');
    if (kept === null) {
      node.setAttribute('data-one-moved', prop + '|' + node.style.getPropertyValue(prop) + '|' + node.style.getPropertyPriority(prop) + '|' + value);
      kept = node.getAttribute('data-one-moved');
    }
    return parseFloat(kept.split('|')[3]);
  }
  /* A thing drawn at a place on the screen (a hand that follows the pointer, a ripple where a tap landed) must stay exactly
     there: moved aside, it shows people a wrong place to click. A page can also say so itself with data-one-still. */
  function still(node, cs) {
    if (node.hasAttribute('data-one-still')) return true;
    if (cs.pointerEvents !== 'none') return false;
    if (/translate[^(]*\([^)]*[1-9][^)]*px/.test(node.style.transform)) return true;
    return node.getAttribute('data-one-moved') === null && /[1-9].*px/.test(node.style.left);
  }
  function restore(node) {
    var kept = node.getAttribute('data-one-moved').split('|');
    node.style.removeProperty(kept[0]);
    if (kept[1]) node.style.setProperty(kept[0], kept[1], kept[2]);
    node.removeAttribute('data-one-moved');
    if (node.getAttribute('data-one-width') !== null) {
      node.style.removeProperty('width');
      if (node.getAttribute('data-one-width')) node.style.width = node.getAttribute('data-one-width');
      node.removeAttribute('data-one-width');
    }
  }
  function scan(scope, room) {
    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var node = all[i];
      if (node === bar || bar.contains(node)) continue;
      if (node.shadowRoot) scan(node.shadowRoot, room);
      var prop = side || 'bottom';
      if (node.getAttribute('data-one-moved') !== null) {
        if (still(node, window.getComputedStyle(node))) { restore(node); continue; }
        node.style.setProperty(prop, (move(node) + room) + 'px', 'important');
        continue;
      }
      var cs = window.getComputedStyle(node);
      if (cs.position !== 'fixed' || cs.display === 'none' || still(node, cs)) continue;
      var at = parseFloat(cs[prop]);
      var box = node.getBoundingClientRect();
      var tall = box.height > window.innerHeight * 0.6;
      if (isNaN(at)) continue;
      if (side) {
        if (at < 0 || at >= Math.max(room, window.innerWidth * 0.25) || (tall && box.width > window.innerWidth * 0.9)) continue;
      } else if (at > 180 || tall) continue;
      move(node, prop, at);
      node.style.setProperty(prop, (at + room) + 'px', 'important');
      if (side && box.width > window.innerWidth - room) {
        node.setAttribute('data-one-width', node.style.width);
        node.style.setProperty('width', 'calc(100% - ' + (at + room) + 'px)', 'important');
      }
    }
  }
  function back(scope) {
    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var node = all[i];
      if (node.shadowRoot) back(node.shadowRoot);
      if (node.getAttribute('data-one-moved') !== null) restore(node);
    }
  }
  /* The sidebar shows the services that fit the height of the screen; the rest are in "All services". */
  function fit() {
    var links = [].slice.call(bar.children).filter(function (n) { return /^t[2-5]\b/.test(n.className); });
    var extra = bar.querySelector('.guide');
    function cut() {
      for (var i = links.length - 1; i >= 0 && bar.scrollHeight > bar.clientHeight; i--) {
        if (!links[i].classList.contains('on')) links[i].classList.add('cut');
      }
    }
    links.forEach(function (n) { n.classList.remove('cut'); });
    bar.style.removeProperty('--one-snug');
    if (!wide.matches) return;
    if (extra) {  /* the map's button takes no service away: the places stand a little closer together instead */
      extra.style.display = 'none';
      cut();
      extra.style.display = '';
      for (var s = 1; s <= 12 && bar.scrollHeight > bar.clientHeight; s++) bar.style.setProperty('--one-snug', s + 'px');
    }
    cut();
  }
  function settle() {
    if (!bar || !styled || window.getComputedStyle(bar).position !== 'fixed') return;
    var now = wide.matches ? (window.getComputedStyle(document.body).direction === 'rtl' ? 'right' : 'left') : '';
    if (now !== side) { back(document.body); side = now; }
    bar.classList.toggle('right', side === 'right');
    fit();
    if (!C.lift && !side) return;  /* the platform's own style sheet already keeps its boxes above the bar on phones */
    var room = side ? bar.offsetWidth : bar.offsetHeight + 6;
    if (room && room < 200) scan(document.body, room);
  }

  function show(open, back) {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', open ? 'true' : 'false');
    bar.classList.toggle('open', open);
    if (open) panel.scrollTop = 0;
    else if (back) more.focus();
  }

  function build() {
    bar = el('div');  /* a div, so a site's own rules for nav never reach the bar */
    bar.id = 'one-bar';
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', say('All services'));
    if (C.accent) bar.style.setProperty('--one-accent', C.accent);
    if (C.tint) bar.style.setProperty('--one-tint', C.tint);

    /* Which link is this page? The exact page first, then the folder or address it sits in. */
    var current = -1;
    function page(t) { return t.split(/[?#]/)[0].replace(/(^|\/)index\.html$/, '$1'); }
    function find(test) {
      for (var i = 0; current < 0 && i < C.bar.length; i++) if (test(C.bar[i], C.bar[i].to)) current = i;
    }
    find(function (it, t) { return own(t) && t.indexOf('?') >= 0 && page(t) === bare && location.search === t.slice(t.indexOf('?')); });
    find(function (it, t) { return own(t) && !/[?#]/.test(t) && page(t) === bare; });
    find(function (it, t) { return own(t) && page(t).slice(-1) === '/' && bare.indexOf(page(t)) === 0; });
    find(function (it, t) {
      return (it.match || (t.charAt(0) === '/' && t.length > 1 ? [t] : [])).some(function (m) {
        return m === '/' ? location.pathname === '/' : (location.pathname + '/').indexOf(m.replace(/\/$/, '') + '/') === 0;
      });
    });

    C.bar.forEach(function (it, i) {
      var a = fill(el('a', 't' + it.tier), it.icon, it.label);
      a.href = href(it.to);
      if (i === current) { a.classList.add('on'); a.setAttribute('aria-current', 'page'); }
      bar.appendChild(a);
    });

    more = fill(el('button', 'more'), C.moreIcon, 'All services');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', 'one-bar-all');
    bar.appendChild(more);
    var app = fill(el('a', 'app'), C.appIcon, C.appLabel);
    app.href = href(C.app);
    bar.appendChild(app);

    panel = el('div');
    panel.id = 'one-bar-all';
    panel.hidden = true;
    panel.lang = 'en';
    panel.dir = 'ltr';
    var head = el('div', 'head');
    head.appendChild(el('p', 'title', 'All services'));
    var close = el('button', 'close', 'Close');
    close.type = 'button';
    head.appendChild(close);
    panel.appendChild(head);
    var groups = el('div', 'groups');
    C.groups.forEach(function (g, n) {
      var box = el('div', 'group');
      var title = el('p', 'name', g.title);
      title.id = 'one-bar-g' + n;
      box.appendChild(title);
      var list = el('ul');
      list.setAttribute('aria-labelledby', title.id);
      g.items.forEach(function (it) {
        var li = el('li');
        var a = el('a', '', it[0]);
        a.href = href(it[1]);
        li.appendChild(a);
        list.appendChild(li);
      });
      box.appendChild(list);
      groups.appendChild(box);
    });
    panel.appendChild(groups);
    bar.insertBefore(panel, more.nextSibling);

    more.addEventListener('click', function () { show(panel.hidden, false); });
    close.addEventListener('click', function () { show(false, true); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) show(false, true); });
    document.addEventListener('click', function (e) {
      if (!panel.hidden && !bar.contains(e.target)) show(false, false);
      window.setTimeout(settle, 400);
    });
    panel.addEventListener('click', function (e) { if (e.target.tagName === 'A') show(false, false); });

    document.body.appendChild(bar);
    document.body.classList.add('has-one-bar');
    settle();
    window.setTimeout(settle, 1500);
    window.setTimeout(settle, 4000);
    window.addEventListener('resize', settle);
    bar.addEventListener('one-bar-fit', fit);
    if (C.guide) {  /* the map of this site puts its own button in the bar */
      var guide = document.createElement('script');
      guide.src = root + C.guide;
      document.head.appendChild(guide);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
