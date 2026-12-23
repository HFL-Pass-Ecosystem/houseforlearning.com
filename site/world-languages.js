/* World languages: every living language, by name or country, and what this site has in it today.
   One list with the language bar: the codes of its menu stand in site_world.json, see check_site_world.py.

   window.WorldLanguages.open(place, {query, pick, root, mark, lang, desk, contact, brand})
     place    an empty element; everything is drawn inside it
     query    what the visitor typed already
     pick     function (code) for a language of the menu; null on a private page: then no translation is offered
     root     folder of site_world.json and world-languages.css; mark: the version mark behind their names
     lang     the language of the words shown (15 languages; others in English)
     desk     address of our own request desk (JSON: name, email, message, topic, consent, website, brand, once)
     contact  address of the contact page, used where a site has no such desk
     brand    short name of the site, shown to the staff
   Nothing goes to an outside service from here, and nothing is sent before the visitor presses Send. */
(function () {
  'use strict';
  if (window.WorldLanguages) return;
  var W = {"en":{"find":"Type a language or a country","count":"Languages found: {n}","source":"{n} living languages, list of {d}. Sources: {s}.","both":"Spoken and written","spoken":"Spoken. We have not yet confirmed a written form.","sign":"Sign language","used":"Used in: {c}","writing":"Writing: {s}","ready":"Pages on this site are ready in this language","auto":"Automatic translation of public pages","none":"Nothing is ready in this language yet. You can ask us for it.","open":"Open in {l}","ask":"Ask us for {l}","private":"This page is private, so it is not sent for translation.","meanwhile":"Until then you can read in:","more":"Show more","name":"Your name","email":"Your email","need":"What do you need it for?","agree":"You may use my details to reply to this request.","send":"Send","back":"Back to the list","done":"Thank you. Your request has reached our team. Reference: {r}","failed":"The request was not sent. Please check your email address and try again.","nothing":"No language found. Check the spelling, or ask us for it.","broken":"The list did not load. Please try again.","voice":"A lesson voice can be prepared on request"},"ar":{"find":"اكتب اسم لغة أو بلد","count":"عدد اللغات: {n}","source":"{n} لغة حية، قائمة بتاريخ {d}. المصادر: {s}.","both":"منطوقة ومكتوبة","spoken":"منطوقة. لم نتأكد بعد من وجود شكل مكتوب لها.","sign":"لغة إشارة","used":"تُستخدم في: {c}","writing":"الكتابة: {s}","ready":"توجد صفحات جاهزة بهذه اللغة في هذا الموقع","auto":"ترجمة آلية للصفحات العامة","none":"لا يوجد شيء جاهز بهذه اللغة بعد. يمكنك أن تطلبها منا.","open":"افتح بلغة {l}","ask":"اطلب منا {l}","private":"هذه الصفحة خاصة، لذلك لا تُرسل للترجمة.","meanwhile":"إلى ذلك الحين يمكنك القراءة بـ:","more":"عرض المزيد","name":"اسمك","email":"بريدك الإلكتروني","need":"لماذا تحتاج إليها؟","agree":"يمكنكم استخدام بياناتي للرد على هذا الطلب.","send":"إرسال","back":"العودة إلى القائمة","done":"شكرًا لك. وصل طلبك إلى فريقنا. الرقم المرجعي: {r}","failed":"لم يُرسل الطلب. تحقق من بريدك الإلكتروني وحاول مرة أخرى.","nothing":"لم نجد أي لغة. تحقق من الكتابة، أو اطلبها منا.","broken":"لم يتم تحميل القائمة. حاول مرة أخرى.","voice":"يمكن إعداد صوت للدروس عند الطلب"},"hi":{"find":"भाषा या देश का नाम लिखें","count":"भाषाएँ मिलीं: {n}","source":"{n} जीवित भाषाएँ, {d} की सूची। स्रोत: {s}।","both":"बोली और लिखी जाती है","spoken":"बोली जाती है। इसके लिखित रूप की पुष्टि हमने अभी नहीं की है।","sign":"सांकेतिक भाषा","used":"इन देशों में: {c}","writing":"लिपि: {s}","ready":"इस साइट के पृष्ठ इस भाषा में तैयार हैं","auto":"सार्वजनिक पृष्ठों का स्वचालित अनुवाद","none":"इस भाषा में अभी कुछ तैयार नहीं है। आप हमसे इसकी माँग कर सकते हैं।","open":"{l} में खोलें","ask":"{l} के लिए अनुरोध करें","private":"यह पृष्ठ निजी है, इसलिए इसे अनुवाद के लिए नहीं भेजा जाता।","meanwhile":"तब तक आप इनमें पढ़ सकते हैं:","more":"और दिखाएँ","name":"आपका नाम","email":"आपका ईमेल","need":"आपको यह किसलिए चाहिए?","agree":"इस अनुरोध का उत्तर देने के लिए आप मेरी जानकारी का उपयोग कर सकते हैं।","send":"भेजें","back":"सूची पर वापस जाएँ","done":"धन्यवाद। आपका अनुरोध हमारी टीम तक पहुँच गया है। संदर्भ: {r}","failed":"अनुरोध नहीं भेजा गया। कृपया अपना ईमेल पता जाँचें और फिर कोशिश करें।","nothing":"कोई भाषा नहीं मिली। वर्तनी जाँचें या हमसे माँगें।","broken":"सूची नहीं खुली। कृपया फिर कोशिश करें।","voice":"अनुरोध पर पाठ की आवाज़ तैयार की जा सकती है"},"bn":{"find":"ভাষা বা দেশের নাম লিখুন","count":"পাওয়া ভাষা: {n}","source":"{n}টি জীবিত ভাষা, {d} তারিখের তালিকা। উৎস: {s}।","both":"কথ্য ও লিখিত","spoken":"কথ্য। এর লিখিত রূপ আমরা এখনও নিশ্চিত করিনি।","sign":"ইশারা ভাষা","used":"যেখানে ব্যবহৃত: {c}","writing":"লিপি: {s}","ready":"এই সাইটের পাতা এই ভাষায় তৈরি আছে","auto":"সর্বজনীন পাতার স্বয়ংক্রিয় অনুবাদ","none":"এই ভাষায় এখনও কিছু তৈরি নেই। আপনি আমাদের কাছে চাইতে পারেন।","open":"{l} ভাষায় খুলুন","ask":"{l} ভাষার জন্য অনুরোধ করুন","private":"এই পাতাটি ব্যক্তিগত, তাই অনুবাদের জন্য পাঠানো হয় না।","meanwhile":"ততদিন আপনি পড়তে পারেন:","more":"আরও দেখুন","name":"আপনার নাম","email":"আপনার ইমেল","need":"এটি কী কাজে দরকার?","agree":"এই অনুরোধের উত্তর দিতে আমার তথ্য ব্যবহার করা যাবে।","send":"পাঠান","back":"তালিকায় ফিরে যান","done":"ধন্যবাদ। আপনার অনুরোধ আমাদের দলের কাছে পৌঁছেছে। রেফারেন্স: {r}","failed":"অনুরোধ পাঠানো হয়নি। আপনার ইমেল ঠিকানা দেখে আবার চেষ্টা করুন।","nothing":"কোনো ভাষা পাওয়া যায়নি। বানান দেখুন, অথবা আমাদের কাছে চান।","broken":"তালিকা খোলেনি। আবার চেষ্টা করুন।","voice":"অনুরোধে পাঠের কণ্ঠস্বর তৈরি করা যায়"},"es":{"find":"Escriba un idioma o un país","count":"Idiomas encontrados: {n}","source":"{n} lenguas vivas, lista del {d}. Fuentes: {s}.","both":"Hablada y escrita","spoken":"Hablada. Aún no hemos confirmado una forma escrita.","sign":"Lengua de signos","used":"Se usa en: {c}","writing":"Escritura: {s}","ready":"Hay páginas de este sitio listas en este idioma","auto":"Traducción automática de las páginas públicas","none":"Todavía no hay nada listo en este idioma. Puede pedírnoslo.","open":"Abrir en {l}","ask":"Pedir {l}","private":"Esta página es privada, por eso no se envía a traducir.","meanwhile":"Mientras tanto puede leer en:","more":"Mostrar más","name":"Su nombre","email":"Su correo electrónico","need":"¿Para qué lo necesita?","agree":"Pueden usar mis datos para responder a esta solicitud.","send":"Enviar","back":"Volver a la lista","done":"Gracias. Su solicitud ha llegado a nuestro equipo. Referencia: {r}","failed":"La solicitud no se envió. Revise su correo electrónico e inténtelo de nuevo.","nothing":"No se encontró ningún idioma. Revise la ortografía o pídanoslo.","broken":"La lista no se cargó. Inténtelo de nuevo.","voice":"Se puede preparar una voz para las lecciones a petición"},"fr":{"find":"Saisissez une langue ou un pays","count":"Langues trouvées : {n}","source":"{n} langues vivantes, liste du {d}. Sources : {s}.","both":"Parlée et écrite","spoken":"Parlée. Nous n’avons pas encore confirmé de forme écrite.","sign":"Langue des signes","used":"Utilisée dans : {c}","writing":"Écriture : {s}","ready":"Des pages de ce site sont prêtes dans cette langue","auto":"Traduction automatique des pages publiques","none":"Rien n’est encore prêt dans cette langue. Vous pouvez nous la demander.","open":"Ouvrir en {l}","ask":"Demander {l}","private":"Cette page est privée, elle n’est donc pas envoyée à la traduction.","meanwhile":"En attendant, vous pouvez lire en :","more":"Afficher plus","name":"Votre nom","email":"Votre e-mail","need":"Pour quel usage ?","agree":"Vous pouvez utiliser mes coordonnées pour répondre à cette demande.","send":"Envoyer","back":"Retour à la liste","done":"Merci. Votre demande est arrivée à notre équipe. Référence : {r}","failed":"La demande n’a pas été envoyée. Vérifiez votre e-mail et réessayez.","nothing":"Aucune langue trouvée. Vérifiez l’orthographe ou demandez-la-nous.","broken":"La liste ne s’est pas chargée. Veuillez réessayer.","voice":"Une voix pour les leçons peut être préparée sur demande"},"id":{"find":"Ketik bahasa atau negara","count":"Bahasa ditemukan: {n}","source":"{n} bahasa yang masih hidup, daftar {d}. Sumber: {s}.","both":"Lisan dan tulis","spoken":"Lisan. Kami belum memastikan adanya bentuk tulis.","sign":"Bahasa isyarat","used":"Dipakai di: {c}","writing":"Tulisan: {s}","ready":"Halaman situs ini sudah siap dalam bahasa ini","auto":"Terjemahan otomatis halaman publik","none":"Belum ada yang siap dalam bahasa ini. Anda dapat memintanya kepada kami.","open":"Buka dalam {l}","ask":"Minta {l}","private":"Halaman ini pribadi, jadi tidak dikirim untuk diterjemahkan.","meanwhile":"Sementara itu Anda dapat membaca dalam:","more":"Tampilkan lagi","name":"Nama Anda","email":"Email Anda","need":"Untuk apa Anda membutuhkannya?","agree":"Data saya boleh dipakai untuk membalas permintaan ini.","send":"Kirim","back":"Kembali ke daftar","done":"Terima kasih. Permintaan Anda sudah sampai ke tim kami. Referensi: {r}","failed":"Permintaan tidak terkirim. Periksa alamat email Anda dan coba lagi.","nothing":"Bahasa tidak ditemukan. Periksa ejaannya, atau mintalah kepada kami.","broken":"Daftar tidak termuat. Silakan coba lagi.","voice":"Suara pelajaran dapat disiapkan atas permintaan"},"pt":{"find":"Escreva um idioma ou um país","count":"Idiomas encontrados: {n}","source":"{n} línguas vivas, lista de {d}. Fontes: {s}.","both":"Falada e escrita","spoken":"Falada. Ainda não confirmámos uma forma escrita.","sign":"Língua gestual","used":"Usada em: {c}","writing":"Escrita: {s}","ready":"Há páginas deste site prontas neste idioma","auto":"Tradução automática das páginas públicas","none":"Ainda não há nada pronto neste idioma. Pode pedi-lo a nós.","open":"Abrir em {l}","ask":"Pedir {l}","private":"Esta página é privada, por isso não é enviada para tradução.","meanwhile":"Até lá, pode ler em:","more":"Mostrar mais","name":"O seu nome","email":"O seu e-mail","need":"Para que precisa dele?","agree":"Podem usar os meus dados para responder a este pedido.","send":"Enviar","back":"Voltar à lista","done":"Obrigado. O seu pedido chegou à nossa equipa. Referência: {r}","failed":"O pedido não foi enviado. Verifique o seu e-mail e tente de novo.","nothing":"Nenhum idioma encontrado. Verifique a ortografia ou peça-o a nós.","broken":"A lista não carregou. Tente de novo.","voice":"Uma voz para as lições pode ser preparada a pedido"},"ru":{"find":"Введите язык или страну","count":"Найдено языков: {n}","source":"Живых языков: {n}, список от {d}. Источники: {s}.","both":"Устный и письменный","spoken":"Устный. Мы ещё не подтвердили наличие письменной формы.","sign":"Жестовый язык","used":"Где используется: {c}","writing":"Письменность: {s}","ready":"На этом языке есть готовые страницы сайта","auto":"Автоматический перевод открытых страниц","none":"На этом языке пока ничего не готово. Вы можете попросить нас о нём.","open":"Открыть: {l}","ask":"Запросить: {l}","private":"Эта страница личная, поэтому она не отправляется на перевод.","meanwhile":"Пока вы можете читать на:","more":"Показать ещё","name":"Ваше имя","email":"Ваш e-mail","need":"Для чего он вам нужен?","agree":"Мои данные можно использовать для ответа на этот запрос.","send":"Отправить","back":"Назад к списку","done":"Спасибо. Ваш запрос получен нашей командой. Номер: {r}","failed":"Запрос не отправлен. Проверьте адрес e-mail и попробуйте снова.","nothing":"Язык не найден. Проверьте написание или запросите его у нас.","broken":"Список не загрузился. Попробуйте ещё раз.","voice":"Голос для уроков можно подготовить по запросу"},"sw":{"find":"Andika lugha au nchi","count":"Lugha zilizopatikana: {n}","source":"Lugha hai {n}, orodha ya {d}. Vyanzo: {s}.","both":"Huzungumzwa na kuandikwa","spoken":"Huzungumzwa. Bado hatujathibitisha kama huandikwa.","sign":"Lugha ya ishara","used":"Hutumika: {c}","writing":"Maandishi: {s}","ready":"Kurasa za tovuti hii ziko tayari kwa lugha hii","auto":"Tafsiri ya kiotomatiki ya kurasa za umma","none":"Bado hakuna kilicho tayari kwa lugha hii. Unaweza kutuomba.","open":"Fungua kwa {l}","ask":"Tuombe {l}","private":"Ukurasa huu ni wa faragha, kwa hiyo hautumwi kutafsiriwa.","meanwhile":"Kwa sasa unaweza kusoma kwa:","more":"Onyesha zaidi","name":"Jina lako","email":"Barua pepe yako","need":"Unaihitaji kwa ajili gani?","agree":"Mnaweza kutumia taarifa zangu kujibu ombi hili.","send":"Tuma","back":"Rudi kwenye orodha","done":"Asante. Ombi lako limefika kwa timu yetu. Kumbukumbu: {r}","failed":"Ombi halikutumwa. Angalia barua pepe yako kisha ujaribu tena.","nothing":"Hakuna lugha iliyopatikana. Angalia tahajia, au tuombe.","broken":"Orodha haikufunguka. Tafadhali jaribu tena.","voice":"Sauti ya masomo inaweza kuandaliwa ukiomba"},"ta":{"find":"மொழி அல்லது நாட்டின் பெயரை எழுதுங்கள்","count":"கிடைத்த மொழிகள்: {n}","source":"{n} வாழும் மொழிகள், {d} தேதியிட்ட பட்டியல். ஆதாரங்கள்: {s}.","both":"பேச்சு மற்றும் எழுத்து மொழி","spoken":"பேச்சு மொழி. இதன் எழுத்து வடிவத்தை நாங்கள் இன்னும் உறுதிசெய்யவில்லை.","sign":"சைகை மொழி","used":"பயன்படும் இடங்கள்: {c}","writing":"எழுத்து: {s}","ready":"இந்தத் தளத்தின் பக்கங்கள் இந்த மொழியில் தயாராக உள்ளன","auto":"பொதுப் பக்கங்களின் தானியங்கி மொழிபெயர்ப்பு","none":"இந்த மொழியில் இன்னும் எதுவும் தயாராக இல்லை. எங்களிடம் கேட்கலாம்.","open":"{l} மொழியில் திற","ask":"{l} வேண்டும் எனக் கேளுங்கள்","private":"இது தனிப்பட்ட பக்கம், எனவே மொழிபெயர்ப்புக்கு அனுப்பப்படாது.","meanwhile":"அதுவரை இவற்றில் படிக்கலாம்:","more":"மேலும் காட்டு","name":"உங்கள் பெயர்","email":"உங்கள் மின்னஞ்சல்","need":"இது எதற்காகத் தேவை?","agree":"இந்தக் கோரிக்கைக்குப் பதிலளிக்க என் விவரங்களைப் பயன்படுத்தலாம்.","send":"அனுப்பு","back":"பட்டியலுக்குத் திரும்பு","done":"நன்றி. உங்கள் கோரிக்கை எங்கள் குழுவுக்கு வந்துவிட்டது. குறிப்பு எண்: {r}","failed":"கோரிக்கை அனுப்பப்படவில்லை. மின்னஞ்சல் முகவரியைச் சரிபார்த்து மீண்டும் முயலுங்கள்.","nothing":"எந்த மொழியும் கிடைக்கவில்லை. எழுத்துப்பிழையைச் சரிபார்க்கவும் அல்லது எங்களிடம் கேட்கவும்.","broken":"பட்டியல் திறக்கவில்லை. மீண்டும் முயலுங்கள்.","voice":"கேட்டால் பாடங்களுக்கான குரல் தயாரிக்கப்படும்"},"tr":{"find":"Bir dil veya ülke yazın","count":"Bulunan dil: {n}","source":"{n} yaşayan dil, {d} tarihli liste. Kaynaklar: {s}.","both":"Konuşulan ve yazılan","spoken":"Konuşulan. Yazılı biçimini henüz doğrulamadık.","sign":"İşaret dili","used":"Kullanıldığı yerler: {c}","writing":"Yazı: {s}","ready":"Bu sitenin sayfaları bu dilde hazır","auto":"Herkese açık sayfaların otomatik çevirisi","none":"Bu dilde henüz hazır bir şey yok. Bizden isteyebilirsiniz.","open":"Aç: {l}","ask":"Bizden isteyin: {l}","private":"Bu sayfa özeldir, bu yüzden çeviriye gönderilmez.","meanwhile":"O zamana kadar şu dillerde okuyabilirsiniz:","more":"Daha fazla göster","name":"Adınız","email":"E-postanız","need":"Ne için gerekiyor?","agree":"Bilgilerimi bu isteği yanıtlamak için kullanabilirsiniz.","send":"Gönder","back":"Listeye dön","done":"Teşekkürler. İsteğiniz ekibimize ulaştı. Referans: {r}","failed":"İstek gönderilmedi. E-posta adresinizi kontrol edip yeniden deneyin.","nothing":"Dil bulunamadı. Yazımı kontrol edin veya bizden isteyin.","broken":"Liste yüklenmedi. Lütfen yeniden deneyin.","voice":"İstek üzerine ders sesi hazırlanabilir"},"ur":{"find":"زبان یا ملک کا نام لکھیں","count":"ملنے والی زبانیں: {n}","source":"{n} زندہ زبانیں، {d} کی فہرست۔ ذرائع: {s}۔","both":"بولی اور لکھی جاتی ہے","spoken":"بولی جاتی ہے۔ ہم نے ابھی اس کی تحریری شکل کی تصدیق نہیں کی۔","sign":"اشاروں کی زبان","used":"جہاں استعمال ہوتی ہے: {c}","writing":"رسم الخط: {s}","ready":"اس سائٹ کے صفحات اس زبان میں تیار ہیں","auto":"عوامی صفحات کا خودکار ترجمہ","none":"اس زبان میں ابھی کچھ تیار نہیں۔ آپ ہم سے درخواست کر سکتے ہیں۔","open":"{l} میں کھولیں","ask":"{l} کے لیے درخواست کریں","private":"یہ صفحہ نجی ہے، اس لیے ترجمے کے لیے نہیں بھیجا جاتا۔","meanwhile":"تب تک آپ ان میں پڑھ سکتے ہیں:","more":"مزید دکھائیں","name":"آپ کا نام","email":"آپ کا ای میل","need":"آپ کو یہ کس لیے چاہیے؟","agree":"اس درخواست کا جواب دینے کے لیے میری معلومات استعمال کی جا سکتی ہیں۔","send":"بھیجیں","back":"فہرست پر واپس جائیں","done":"شکریہ۔ آپ کی درخواست ہماری ٹیم تک پہنچ گئی ہے۔ حوالہ: {r}","failed":"درخواست نہیں بھیجی گئی۔ اپنا ای میل پتہ دیکھیں اور دوبارہ کوشش کریں۔","nothing":"کوئی زبان نہیں ملی۔ ہجے دیکھیں یا ہم سے درخواست کریں۔","broken":"فہرست نہیں کھلی۔ دوبارہ کوشش کریں۔","voice":"درخواست پر اسباق کی آواز تیار کی جا سکتی ہے"},"vi":{"find":"Nhập tên ngôn ngữ hoặc quốc gia","count":"Số ngôn ngữ tìm thấy: {n}","source":"{n} ngôn ngữ đang được sử dụng, danh sách ngày {d}. Nguồn: {s}.","both":"Có tiếng nói và chữ viết","spoken":"Có tiếng nói. Chúng tôi chưa xác nhận có chữ viết.","sign":"Ngôn ngữ ký hiệu","used":"Dùng ở: {c}","writing":"Chữ viết: {s}","ready":"Trang web này đã có trang bằng ngôn ngữ này","auto":"Dịch tự động các trang công khai","none":"Chưa có gì sẵn bằng ngôn ngữ này. Bạn có thể yêu cầu chúng tôi.","open":"Mở bằng {l}","ask":"Yêu cầu {l}","private":"Trang này là trang riêng tư nên không được gửi đi dịch.","meanwhile":"Trong lúc chờ, bạn có thể đọc bằng:","more":"Xem thêm","name":"Tên của bạn","email":"Email của bạn","need":"Bạn cần ngôn ngữ này để làm gì?","agree":"Có thể dùng thông tin của tôi để trả lời yêu cầu này.","send":"Gửi","back":"Quay lại danh sách","done":"Cảm ơn bạn. Yêu cầu đã đến nhóm của chúng tôi. Mã tham chiếu: {r}","failed":"Yêu cầu chưa được gửi. Hãy kiểm tra địa chỉ email và thử lại.","nothing":"Không tìm thấy ngôn ngữ. Hãy kiểm tra chính tả hoặc yêu cầu chúng tôi.","broken":"Danh sách không tải được. Vui lòng thử lại.","voice":"Có thể chuẩn bị giọng đọc bài học theo yêu cầu"},"zh":{"find":"输入语言或国家名称","count":"找到的语言：{n}","source":"{n} 种现存语言，列表日期 {d}。来源：{s}。","both":"口语和书面语","spoken":"口语。我们尚未确认其有书面形式。","sign":"手语","used":"使用地区：{c}","writing":"文字：{s}","ready":"本网站已有该语言的页面","auto":"公开页面的自动翻译","none":"该语言暂时没有现成内容。您可以向我们提出需求。","open":"用{l}打开","ask":"向我们申请{l}","private":"此页面为私人页面，因此不会发送去翻译。","meanwhile":"在此之前，您可以阅读：","more":"显示更多","name":"您的姓名","email":"您的电子邮箱","need":"您需要它做什么？","agree":"你们可以使用我的信息来回复此请求。","send":"发送","back":"返回列表","done":"谢谢。您的请求已送达我们的团队。编号：{r}","failed":"请求未发送。请检查您的邮箱地址后重试。","nothing":"未找到语言。请检查拼写，或向我们提出需求。","broken":"列表未能加载。请重试。","voice":"可应要求准备课程语音"}};  // made by make_words.py
  var STEP = 30, SIGN = 1, FREE = 4, WRITTEN = 128, made = 0, loading = {};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function plain(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function fill(text, v) { return text.replace(/\{(\w)\}/g, function (all, k) { return v[k] == null ? all : v[k]; }); }
  function load(address) {
    if (!loading[address]) {
      loading[address] = fetch(address).then(function (r) { if (!r.ok) throw r.status; return r.json(); });
      loading[address].catch(function () { delete loading[address]; });
    }
    return loading[address];
  }
  function namer(lang, type) {  /* the browser knows most names in the visitor's own language */
    try { var d = new Intl.DisplayNames([lang], { type: type, fallback: 'none' }); return function (c) { try { return d.of(c) || ''; } catch (e) { return ''; } }; }
    catch (e) { return function () { return ''; }; }
  }

  function open(place, o) {
    o = o || {};
    var l = String(o.lang || 'en').toLowerCase().split('-')[0], lang = W[l] ? l : 'en', T = W[lang], root = o.root || '', mark = o.mark || '', id = 'wl' + (++made);
    var live, list, more, find, data, rows, shown = 0, hits = [], timer, view, ready = {};
    var number = function (n) { try { return n.toLocaleString(lang); } catch (e) { return String(n); } };

    if (!document.querySelector('link[data-world-languages]')) {
      var css = el('link');
      css.rel = 'stylesheet'; css.href = root + 'world-languages.css' + mark; css.setAttribute('data-world-languages', '');
      document.head.appendChild(css);
    }
    place.textContent = '';
    var box = el('div', 'wl');
    box.lang = lang; box.dir = lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr';
    box.addEventListener('click', function (e) { e.stopPropagation(); });  /* a redrawn button is no click outside the box */
    place.appendChild(box);
    [].forEach.call(document.querySelectorAll('link[rel~="alternate"][hreflang], #langs a[hreflang]'), function (a) {  /* this page in other languages, on this site */
      try { if (new URL(a.href, location.href).host === location.host) ready[a.getAttribute('hreflang').toLowerCase()] = a.href; } catch (e) {}
    });

    view = el('div');
    var label = el('label', 'wl-label', T.find);
    find = el('input', 'sc-find wl-find');
    find.type = 'search'; find.id = id; label.htmlFor = id; find.autocomplete = 'off'; find.value = o.query || '';
    live = el('p', 'wl-count'); live.setAttribute('role', 'status');
    list = el('ul', 'wl-list');
    more = button('wl-more', T.more, function () { var n = shown; draw(); var next = list.children[n]; if (next) next.querySelector('button').focus(); });
    more.hidden = true;
    [label, find, live, list, more].forEach(function (e) { view.appendChild(e); });
    box.appendChild(view);
    find.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(search, 120); });

    load(root + 'site_world.json' + mark).then(function (d) {
      data = d;
      var country = namer(lang, 'region'), own = namer(lang, 'language'), script = namer(lang, 'script'), english = namer('en', 'script');
      data.land = {};
      Object.keys(d.countries).forEach(function (c) { data.land[c] = [country(c) || d.countries[c], plain(country(c) + '|' + d.countries[c])]; });
      rows = d.languages.map(function (r) {
        var codes = r[6] ? r[6].split(' ') : [], mine = codes.length ? own(codes[0].replace(/^(\w+)-.*$/, '$1')) : '';
        return { iso: r[0], name: mine || r[1], english: r[1], own: r[2], lands: r[3] ? r[3].split(' ') : [], codes: codes, flags: r[5],
          writing: r[4] ? script(d.scripts[r[4] - 1]) || english(d.scripts[r[4] - 1]) || d.scripts[r[4] - 1] : '',
          rtl: r[5] & 2, words: [r[1], r[2], mine].concat(r[7].split(', '), codes.map(function (c) { return d.menu[c][0]; })).filter(Boolean).map(plain) };
      });
      view.appendChild(el('p', 'wl-source', fill(T.source, { n: number(d.living), d: day(d.date), s: d.source })));
      search();
    }).catch(function () { if (!data) live.textContent = T.broken; });
    find.focus();

    function day(d) { try { return new Date(d + 'T12:00:00Z').toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } }
    function button(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
    function readyAt(r) {
      return r.codes.concat(r.iso).map(function (c) { return ready[c.toLowerCase()]; }).filter(Boolean)[0];
    }

    function first(r) { return r.codes[0] === 'en'; }  /* the sites are written in English */

    /* name first, then what this site already has, then the number of people (the order of the file) */
    function search() {
      if (!data) return;
      var q = plain(find.value.trim()), lands = {};
      if (q.length > 1) Object.keys(data.land).forEach(function (c) { if (data.land[c][1].split('|').some(function (w) { return w.indexOf(q) === 0 || w.indexOf(' ' + q) > 0; })) lands[c] = data.land[c][1].split('|').indexOf(q) >= 0 ? 2 : 1; });
      hits = [];
      rows.forEach(function (r, i) {
        var s = 9;
        if (!q) s = 5;
        else {
          if (r.iso === q || r.codes.indexOf(q) >= 0) s = 1;
          r.words.forEach(function (w) { var at = w.indexOf(q); if (at === 0) s = Math.min(s, w.length === q.length ? 0 : 2); else if (at > 0) s = Math.min(s, w.charAt(at - 1) === ' ' ? 3 : 7); });
          r.lands.forEach(function (c) { if (lands[c]) s = Math.min(s, lands[c] !== 2 ? 5 : r.codes.length && (data.main[c] || '').split(' ').indexOf(r.codes[0]) >= 0 ? 1.2 : 1.5); });  /* a full country name comes before part of a language name, its official languages first */
        }
        if (s < 9) hits.push([s, r.codes.length ? 0 : 1, i, r]);
      });
      hits.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]; });
      list.textContent = ''; shown = 0;
      live.textContent = hits.length ? fill(T.count, { n: number(hits.length) }) : T.nothing;
      if (!hits.length) {
        var typed = find.value.trim(), li = el('li', 'wl-item');
        li.appendChild(asking({ name: typed, english: typed, iso: '' }));
        list.appendChild(li);
      }
      draw();
    }
    function draw() {
      hits.slice(shown, shown + STEP).forEach(function (h) { list.appendChild(item(h[3])); });
      shown = Math.min(hits.length, shown + STEP);
      more.hidden = shown >= hits.length;
    }

    function item(r) {
      var li = el('li', 'wl-item'), b = button('wl-name', '', function () {
        var on = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', on);
        if (on && !li.querySelector('.wl-more-about')) li.appendChild(about(r));
        li.lastChild.hidden = !on;
      });
      b.setAttribute('aria-expanded', 'false');
      b.appendChild(el('strong', '', r.name));
      if (r.own && plain(r.own) !== plain(r.name)) { var own = el('span', 'wl-own', r.own); own.dir = r.rtl ? 'rtl' : 'ltr'; own.lang = r.codes[0] || r.iso; b.appendChild(own); }
      var tag = readyAt(r) || first(r) ? 'ready' : r.codes.length && o.pick ? 'auto' : '';
      if (tag) b.appendChild(el('small', 'wl-tag wl-' + tag, T[tag]));
      li.appendChild(b);
      return li;
    }
    function about(r) {
      var d = el('div', 'wl-more-about'), ul = el('ul', 'wl-facts'), at = readyAt(r), acts = el('div', 'wl-acts');
      function fact(t) { ul.appendChild(el('li', '', t)); }
      fact(r.flags & SIGN ? T.sign : r.flags & WRITTEN ? T.both : T.spoken);
      if (r.flags & WRITTEN && r.writing) fact(fill(T.writing, { s: r.writing }));
      if (r.lands.length) fact(fill(T.used, { c: r.lands.slice(0, 8).map(function (c) { return data.land[c][0]; }).join(', ') + (r.lands.length > 8 ? ' +' + number(r.lands.length - 8) : '') }));
      if (at || first(r)) fact(T.ready);
      else if (r.codes.length) fact(o.pick ? T.auto : T.private);
      if (r.flags & FREE) fact(T.voice);
      if (!at && !r.codes.length) fact(T.none);
      d.appendChild(ul);
      if (at) { var a = el('a', 'wl-go', fill(T.open, { l: r.name })); a.href = at; acts.appendChild(a); }
      else if (o.pick) r.codes.forEach(function (c) {
        acts.appendChild(button('wl-go', fill(T.open, { l: r.codes.length > 1 ? data.menu[c][0] : r.name }), function () { o.pick(c); }));
      });
      if (!at && !first(r)) acts.appendChild(asking(r));
      d.appendChild(acts);
      if (!at && !r.codes.length && o.pick) {  /* never left with nothing: what this site has for the same countries */
        var other = [];
        r.lands.slice(0, 3).forEach(function (c) { (data.main[c] || '').split(' ').forEach(function (m) { if (m && other.indexOf(m) < 0) other.push(m); }); });
        if (other.indexOf('en') < 0) other.push('en');
        d.appendChild(el('p', 'wl-until', T.meanwhile));
        var p = el('div', 'wl-acts');
        other.slice(0, 4).forEach(function (c) {
          var b = button('wl-ask', data.menu[c][0], function () { o.pick(c); });
          b.lang = c; if (data.menu[c][2]) b.dir = 'rtl';
          p.appendChild(b);
        });
        d.appendChild(p);
      }
      return d;
    }

    /* ---- the request ---- */
    function asking(r) {
      var text = fill(T.ask, { l: r.name });
      if (o.desk) { var b = button('wl-ask', text, function () { form(r, b); }); return b; }
      if (o.contact) { var a = el('a', 'wl-ask', text); a.href = o.contact; return a; }
      return el('span');
    }
    function form(r, from) {
      var f = el('form', 'wl-form'), once = '', note = el('p', 'wl-note'), send;
      f.noValidate = true;
      note.setAttribute('role', 'alert');
      try { once = [].map.call(crypto.getRandomValues(new Uint8Array(16)), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } catch (e) {}
      function back() { f.remove(); view.hidden = false; (from.isConnected ? from : find).focus(); }
      function field(key, tag, type) {
        var i = el(tag, 'wl-in'), lb = el('label', 'wl-label', T[key]);
        i.id = id + key; i.name = key; lb.htmlFor = i.id;
        if (type) i.type = type;
        f.appendChild(lb); f.appendChild(i);
        return i;
      }
      f.appendChild(button('wl-back', T.back, back));
      var h = el('p', 'wl-title', fill(T.ask, { l: r.name })); h.tabIndex = -1; f.appendChild(h);
      var name = field('name', 'input', 'text'), email = field('email', 'input', 'email'), need = field('need', 'textarea');
      name.autocomplete = 'name'; email.autocomplete = 'email'; email.required = true; email.dir = 'ltr'; name.maxLength = 120; email.maxLength = 200; need.maxLength = 1500; need.rows = 3;
      var trap = el('input'); trap.name = 'website'; trap.tabIndex = -1; trap.autocomplete = 'off'; trap.className = 'wl-trap'; trap.setAttribute('aria-hidden', 'true'); f.appendChild(trap);
      var row = el('label', 'wl-agree'), agree = el('input'); agree.type = 'checkbox'; agree.name = 'agree'; row.appendChild(agree); row.appendChild(el('span', '', T.agree)); f.appendChild(row);
      send = el('button', 'wl-go', T.send); send.type = 'submit'; f.appendChild(send); f.appendChild(note);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        note.textContent = '';
        var wrong = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? email : !agree.checked ? agree : null;
        [email, agree].forEach(function (i) { i.setAttribute('aria-invalid', String(i === wrong)); });
        if (wrong) { note.textContent = wrong === email ? T.failed : T.agree; wrong.focus(); return; }
        send.disabled = true;
        fetch(o.desk, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({
          name: name.value.trim(), email: email.value.trim(), topic: 'general', consent: true, website: trap.value, brand: String(o.brand || '').slice(0, 20), once: once,
          message: 'Language request: ' + r.english + (r.iso ? ' (' + r.iso + ')' : '') + '\n' + need.value.trim() })
        }).then(function (a) { return a.json().then(function (j) { if (!a.ok || !j.ok) throw 0; return j; }); }).then(function (j) {
          f.textContent = '';
          var p = el('p', 'wl-done', fill(T.done, { r: '\u2068' + j.reference + '\u2069' })); p.setAttribute('role', 'status'); p.tabIndex = -1;
          f.appendChild(p); f.appendChild(button('wl-back', T.back, back)); p.focus();
        }).catch(function () { send.disabled = false; note.textContent = T.failed; send.focus(); });
      });
      view.hidden = true;
      box.appendChild(f);
      h.focus();
    }
  }
  window.WorldLanguages = { open: open };
})();
