"""The services the bar offers on the Ajan-side sites (see one_bar.py). Every address here is a page that is open today.

Keep this file the same in every place it is kept: websites/yantra-global-v2/src, websites/hfl-phygital-markets, tools
(hflglobalinvestments.com), ahfl-platform/tools (hfl-pass.com) and houseforlearning.com's own tools folder.
Only Ajan-side sites belong here.
"""
HFL = "https://houseforlearning.com/"
AHFL = "https://hflglobalinvestments.com/"
PASS = "https://hfl-pass.com/"
HPM = "https://hfl-phygital-markets.com/"
YG = "https://yantra-global.com/"

ICONS = {
    "home": "M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z",
    "learn": "M5 13.18v4L12 21l7-3.82v-4L12 17l-7-3.82zM12 3L1 9l11 6 9-4.91V17h2V9L12 3z",
    "market": "M20 4H4v2h16V4zm1 10v-2l-1-5H4l-1 5v2h1v6h10v-6h4v6h2v-6h1zm-9 4H6v-4h6v4z",
    "work": "M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z",
    "pass": "M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z",
    "app": "M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z",
    "more": "M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z",
    "bag": "M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm6 16H6V8h2v2c0 .55.45 1 1 1s1-.45 1-1V8h4v2c0 .55.45 1 1 1s1-.45 1-1V8h2v12z",
    "spanner": "M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z",
    "page": "M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z",
    "path": "M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z",
    "people": "M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z",
    "building": "M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z",
    "bolt": "M7 2v11h3v9l7-12h-4l4-8z",
    "book": "M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4z",
    "growth": "M5 9.2h3V19H5zM10.6 5h2.8v14h-2.8zm5.6 8H19v6h-2.8z",
    "desk": "M20 18c1.1 0 1.99-.9 1.99-2L22 6c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2H0v2h24v-2h-4zM4 6h16v10H4V6z",
    "box": "M20 2H4c-1 0-2 .9-2 2v3.01c0 .72.43 1.34 1 1.69V20c0 1.1 1.1 2 2 2h14c.9 0 2-.9 2-2V8.7c.57-.35 1-.97 1-1.69V4c0-1.1-1-2-2-2zm-5 12H9v-2h6v2zm5-7H4V4h16v3z",
    "help": "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H8c0-2.21 1.79-4 4-4s4 1.79 4 4c0 .88-.36 1.68-.93 2.25z",
    "chip": "M15 9H9v6h6V9zm-2 4h-2v-2h2v2zm8-2V9h-2V7c0-1.1-.9-2-2-2h-2V3h-2v2h-2V3H9v2H7c-1.1 0-2 .9-2 2v2H3v2h2v2H3v2h2v2c0 1.1.9 2 2 2h2v2h2v-2h2v2h2v-2h2c1.1 0 2-.9 2-2v-2h2v-2h-2v-2h2zm-4 6H7V7h10v10z",
    "date": "M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11zM7 11h5v5H7z",
    "check": "M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z",
}

PLACE_LABELS = {"home": "Home", "learn": "Learn", "market": "Market", "work": "Work", "pass": "My Pass"}
PLACES = {"home": "index.html", "learn": PASS + "pathways", "market": PASS + "marketplace", "work": PASS + "jobs",
          "pass": PASS + "start"}
APP = PASS + "app/"
APP_LABEL = "Open the app"

# After the five places, in the order the bar shows them as the screen gets wider: (label, icon, address).
BAR = [
    ("Shop", "bag", HPM + "shop.html"),
    ("Services", "spanner", YG + "services/"),
    ("Get a quote", "page", YG + "contact/"),
    ("Pathways", "path", HFL + "career-pathways.html"),
    ("Careers", "people", PASS + "careers"),
    ("Industries", "building", YG + "industries/"),
    ("Energy", "bolt", YG + "energy/"),
    ("Library", "book", YG + "library/"),
    ("Invest", "growth", AHFL + "partners.html"),
    ("Co-working", "desk", YG + "members/spaces/"),
    ("HFL One", "chip", PASS + "one/"),
    ("Business apps", "chip", PASS + "apps"),
    ("My order", "box", YG + "order/"),
    ("Help", "help", HFL + "support.html"),
]

# The "All services" panel.
GROUPS = [
    ("Choose your space", [
        ("House for Learning: learners, partners, staff", HFL + "choose-your-space.html"),
        ("HFL Global: institutions, partners, staff", AHFL + "choose-your-space.html"),
        ("HFL-Pass: members, partners, staff", PASS + "for"),
        ("Phygital Markets: shoppers, sellers, staff", HPM + "choose-your-space.html"),
        ("Yantra Global: buyers, partners, staff", YG + "for/"),
    ]),
    ("Learn", [
        ("House for Learning courses", HFL + "catalogue.html"),
        ("Career pathways", HFL + "career-pathways.html"),
        ("Foundation course", HFL + "foundation.html"),
        ("Yantra Global courses", YG + "courses/"),
        ("HFL Global programmes", AHFL + "programmes.html"),
        ("BIM academy", HFL + "bim-academy.html"),
        ("Electrical academy", HFL + "electrical-academy.html"),
        ("Webinars and live classes", HFL + "webinars.html"),
        ("Craft Guild", HPM + "guild.html"),
        ("Yoga for life", HFL + "yoga.html"),
        ("Study and work in Canada", HFL + "canada-pathways.html"),
    ]),
    ("Shop", [
        ("All offers", HPM + "shop.html"),
        ("Goods made to order", HPM + "goods.html"),
        ("Fashion", HPM + "fashion.html"),
        ("HFL Classics e-books", HPM + "classics.html"),
        ("Packaging", HPM + "shop.html?type=packaging"),
        ("Custom request", HPM + "custom.html"),
        ("HFL-Pass marketplace", PASS + "marketplace"),
        ("Sell with us", HPM + "sell.html"),
        ("Delivery and returns", HPM + "returns.html"),
        ("Your cart", HPM + "cart.html"),
    ]),
    ("Trade and supply", [
        ("Yantra Global marketplace", YG + "marketplace/"),
        ("Product catalogue", YG + "catalogue/"),
        ("Upload a bill of materials", YG + "trade/rfq-bom/"),
        ("Get a written quote", YG + "contact/"),
        ("Bulk buyers", YG + "bulk-buyer/"),
        ("Line cards", YG + "line-cards/"),
        ("Business desk", HPM + "business.html"),
        ("Your order", YG + "order/"),
    ]),
    ("Services and technology", [
        ("All services", YG + "services/"),
        ("Turnkey solutions", YG + "services/turnkey-solutions/"),
        ("Engineering and technical", YG + "services/technical-services/"),
        ("Licence services", YG + "services/licence-services/"),
        ("Technology", YG + "technology/"),
        ("AI development", YG + "marketplace/ai-development/"),
        ("Energy", YG + "energy/"),
        ("Industries", YG + "industries/"),
        ("Solutions for organisations", AHFL + "enterprise-solutions.html"),
    ]),
    ("Work and careers", [
        ("Jobs", PASS + "jobs"),
        ("Careers by sector", PASS + "careers"),
        ("Work board: 51 fields", HPM + "work.html"),
        ("Kinds of work", YG + "marketplace/workplace/"),
        ("Join as a professional", YG + "members/participate/"),
        ("Earn with us", HPM + "earn.html"),
        ("Co-working spaces", YG + "members/spaces/"),
        ("HFL Global careers and skills", AHFL + "careers.html"),
    ]),
    ("Invest and partner", [
        ("Invest and partner", AHFL + "partners.html"),
        ("Opportunities", AHFL + "grow-opportunities.html"),
        ("Large energy projects", AHFL + "energy-projects.html"),
        ("50 sector communities", AHFL + "communities.html"),
        ("Small business support", AHFL + "grow-msme-channel-development.html"),
        ("Incubators and accelerators", AHFL + "grow-incubators.html"),
        ("Become a certified partner", YG + "certified-partner/"),
        ("Partner with House for Learning", HFL + "partner.html"),
    ]),
    ("Tools and library", [
        ("Business apps", PASS + "apps"),
        ("HFL One", PASS + "one/"),
        ("Studio: images, PDFs, media", HFL + "studio/index.html"),
        ("Busbar weight", PASS + "calc/busbar-weight"),
        ("Power factor correction", PASS + "calc/power-factor-correction"),
        ("Three-phase load", PASS + "calc/three-phase-load"),
        ("Yantra Global library", YG + "library/"),
        ("HFL Global library", AHFL + "library/"),
        ("Story library", HFL + "stories.html"),
    ]),
    ("My account and help", [
        ("Join", PASS + "join"),
        ("Sign in", PASS + "login"),
        ("Membership fees", PASS + "fees"),
        ("HFL Circle", HPM + "club.html"),
        ("Learner support", HFL + "support.html"),
        ("Questions and answers", HFL + "faq.html"),
        ("Help from HFL Global", AHFL + "help.html"),
        ("Contact us", HFL + "contact.html"),
    ]),
    ("Our sites", [
        ("House for Learning", HFL),
        ("HFL Global Investments", AHFL),
        ("HFL-Pass", PASS),
        ("HFL Phygital Markets", HPM),
        ("Yantra Global", YG),
    ]),
]

_LABELS = ["Home", "Learn", "Market", "Work", "My Pass", "Open the app", "All services", "Shop", "Services", "Get a quote",
           "Pathways", "Careers", "Industries", "Energy", "Library", "Invest", "Co-working", "Business apps", "My order", "Help"]
# The bar's labels in the languages the sites publish, in the order of _LABELS.
_WORDS = {
    "hi": "होम|सीखें|बाज़ार|काम|मेरा पास|ऐप खोलें|सभी सेवाएँ|दुकान|सेवाएँ|कोटेशन लें|मार्ग|करियर|उद्योग|ऊर्जा|पुस्तकालय|निवेश|को-वर्किंग|बिज़नेस ऐप|मेरा ऑर्डर|मदद",
    "ar": "الرئيسية|تعلّم|السوق|العمل|بطاقتي|افتح التطبيق|كل الخدمات|المتجر|الخدمات|اطلب عرض سعر|المسارات|الوظائف|القطاعات|الطاقة|المكتبة|الاستثمار|العمل المشترك|تطبيقات الأعمال|طلبي|المساعدة",
    "ur": "ہوم|سیکھیں|بازار|کام|میرا پاس|ایپ کھولیں|تمام خدمات|دکان|خدمات|کوٹیشن لیں|راستے|کیریئر|صنعتیں|توانائی|لائبریری|سرمایہ کاری|کو ورکنگ|کاروباری ایپس|میرا آرڈر|مدد",
    "zh": "首页|学习|市场|工作|我的通行证|打开应用|全部服务|商店|服务|获取报价|路径|职业|行业|能源|图书馆|投资|联合办公|商务应用|我的订单|帮助",
    "es": "Inicio|Aprender|Mercado|Trabajo|Mi Pase|Abrir la app|Todos los servicios|Tienda|Servicios|Pedir precio|Itinerarios|Carreras|Sectores|Energía|Biblioteca|Invertir|Coworking|Apps de empresa|Mi pedido|Ayuda",
    "fr": "Accueil|Apprendre|Marché|Travail|Mon Pass|Ouvrir l'appli|Tous les services|Boutique|Services|Devis|Parcours|Carrières|Secteurs|Énergie|Bibliothèque|Investir|Coworking|Applis métier|Ma commande|Aide",
    "pt": "Início|Aprender|Mercado|Trabalho|Meu Passe|Abrir o app|Todos os serviços|Loja|Serviços|Pedir cotação|Percursos|Carreiras|Setores|Energia|Biblioteca|Investir|Coworking|Apps de negócios|Meu pedido|Ajuda",
    "ru": "Главная|Учёба|Рынок|Работа|Мой пропуск|Открыть приложение|Все услуги|Магазин|Услуги|Запрос цены|Маршруты|Карьера|Отрасли|Энергия|Библиотека|Инвестиции|Коворкинг|Бизнес-приложения|Мой заказ|Помощь",
    "bn": "হোম|শিখুন|বাজার|কাজ|আমার পাস|অ্যাপ খুলুন|সব সেবা|দোকান|সেবা|দর জানুন|পথ|ক্যারিয়ার|শিল্প|শক্তি|গ্রন্থাগার|বিনিয়োগ|কো-ওয়ার্কিং|ব্যবসার অ্যাপ|আমার অর্ডার|সাহায্য",
    "id": "Beranda|Belajar|Pasar|Kerja|Pass Saya|Buka aplikasi|Semua layanan|Toko|Layanan|Minta harga|Jalur|Karier|Industri|Energi|Perpustakaan|Investasi|Coworking|Aplikasi bisnis|Pesanan saya|Bantuan",
    "sw": "Mwanzo|Jifunze|Soko|Kazi|Pasi Yangu|Fungua programu|Huduma zote|Duka|Huduma|Omba bei|Njia|Ajira|Sekta|Nishati|Maktaba|Wekeza|Ofisi shirikishi|Programu za biashara|Oda yangu|Msaada",
    "tr": "Ana sayfa|Öğren|Pazar|İş|Pass'im|Uygulamayı aç|Tüm hizmetler|Mağaza|Hizmetler|Teklif al|Yollar|Kariyer|Sektörler|Enerji|Kütüphane|Yatırım|Ortak ofis|İş uygulamaları|Siparişim|Yardım",
    "vi": "Trang chủ|Học|Chợ|Việc làm|Pass của tôi|Mở ứng dụng|Tất cả dịch vụ|Cửa hàng|Dịch vụ|Báo giá|Lộ trình|Nghề nghiệp|Ngành|Năng lượng|Thư viện|Đầu tư|Làm việc chung|Ứng dụng kinh doanh|Đơn hàng|Trợ giúp",
    "ta": "முகப்பு|கற்க|சந்தை|வேலை|என் பாஸ்|செயலியைத் திற|அனைத்து சேவைகள்|கடை|சேவைகள்|விலை கேட்க|பாதைகள்|தொழில்கள்|துறைகள்|ஆற்றல்|நூலகம்|முதலீடு|கூட்டுப் பணியிடம்|வணிகச் செயலிகள்|என் ஆர்டர்|உதவி",
}
WORDS = {code: dict(zip(_LABELS, line.split("|"))) for code, line in _WORDS.items()}
WORDS["en"] = {}
assert all(len(line.split("|")) == len(_LABELS) for line in _WORDS.values())
