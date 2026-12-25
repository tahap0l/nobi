// Nobi website: every string the pages show, in Turkish and English, and the
// visitor's language and tone (day or night), decided before the first paint.
//
// Loaded without `defer` at the end of <head> on every page. The HTML carries
// the Turkish text and the night's pictures; for anyone else this script changes
// each element as the parser adds it, so the page is never painted in the wrong
// language or tone and nothing jumps. site.js (deferred) does the rest: the two
// buttons, and the strings that depend on the visitor's system. Plain script,
// no build step. Strings with markup are our own constants.

(() => {
  const COPY = {
    tr: {
      // Page titles and descriptions, by <html data-page>.
      title_home: "Nobi — AI agent guard · Son karar sende",
      desc_home: "Nobi, kod ajanının izin isteklerini ekranının üstündeki bir adada gösterir: komutu ve riskini gör, kararı sen ver. Claude Code, Codex, Cursor ve başka ajanlarla çalışır. Asistan, ajanda, müzik, hava ve sistem kartlarıyla. Windows, macOS ve Linux için ücretsiz.",
      title_demo: "Nobi · Canlı demo",
      desc_demo: "Nobi'nin gerçek arayüzünü tarayıcında dene: izin kartları, sorular ve planlar, asistan, gün, odak, hava ve sistem kartları.",
      title_privacy: "Gizlilik politikası — Nobi",
      desc_privacy: "Nobi'nin gizlilik politikası: yerel kayıtlar, isteğe bağlı yapay zekâ mesaj incelemesi, ada asistanı ve veri tercihlerin.",
      title_signing: "Kod imzalama politikası — Nobi",
      desc_signing: "Nobi'nin kod imzalama politikası: güncel durum, neler imzalanır, sürümler nasıl imzalanır ve ekip rolleri.",
      title_404: "Sayfa bulunamadı — Nobi",
      desc_404: "Aradığın sayfa burada yok.",

      // Header and footer, on every page.
      skip: "İçeriğe atla",
      menu: "Menü",
      menuClose: "Kapat",
      navMain: "Ana gezinme",
      navFeatures: "Özellikler",
      navDemo: "Canlı demo",
      navNew: "Yenilikler",
      navDownload: "İndir",
      navFaq: "Sorular",
      langLabel: "Switch language to English",
      toneDay: "Gündüz görünümü",
      toneNight: "Gece görünümü",
      homeLabel: "Nobi ana sayfa",
      footerLine: "Dikkatli ajanlar için küçük bir baykuş.",
      footerNav: "Alt gezinme",
      footerHome: "Ana sayfa",
      footerPrivacy: "Gizlilik",
      footerSigning: "Kod imzalama politikası",
      footerChanges: "Sürüm notları",
      footerLicense: "MIT lisansı",
      footerContact: "İletişim",
      back: "Nobi ana sayfasına dön",

      // 404.
      nfTitle: "Bu sayfa nöbette değil.",
      nfText: "Aradığın sayfa burada yok; taşınmış ya da kaldırılmış olabilir. Nobi ana sayfasından devam edebilirsin.",
      nfHome: "Ana sayfaya dön",
      nfDemo: "Canlı demoyu aç",

      // Home: the lantern.
      heroTitle: "Yapay zekâ kod yazsın.<br />Son karar sende.",
      heroText: "Nobi, kod ajanının çalıştırmak istediğini okur: ne yapacak, ne kadar riskli ve neden. Ekranının üstündeki küçük adada izin verir ya da reddedersin.",
      heroMeta: "Ücretsiz ve açık kaynak. Hesap yok, telemetri yok. Windows, macOS ve Linux'ta, 17 dilde.",
      pill: "Maskotuna sor, ekranını göster, onunla konuş",
      download: "Ücretsiz indir",
      downloadFor: "{os} için indir",
      tryDemo: "Canlı demoyu dene",
      holder: "Işığı kim tutsun?",
      holderNote: "Seçtiğin maskot sitenin rengini ve demodaki adayı da değiştirir.",
      companionHint: "Tıkla, sesini duy",

      // Home and /demo/: the live island.
      demoTitle: "İndirmeden önce dene.",
      demoIntro: "Bu ada, uygulamanın gerçek arayüzü. Bir durum seç, düğmelere bas, kartların arasında gez.",
      labScenes: "Durumlar",
      labNote: "Bir simülasyon: bilgisayarında hiçbir komut çalışmaz, hiçbir şey gönderilmez.",
      frameTitle: "Nobi'nin adası, canlı",

      // Home: three steps.
      howTitle: "Gör, anla, karar ver.",
      s1: "İstek ekrana gelir",
      s1t: "Claude Code bir işlem için izin istediğinde ada açılır ve isteği önüne getirir.",
      s2: "Neyi çalıştıracağını incele",
      s2t: "Kartın ilk satırı neyle karşılaştığını söyler. Altında komutun tamamı, risk seviyesi, nedenleri ve şüpheli parçalar var.",
      s3: "Kararını ver",
      s3t: "İzin ver, reddet ya da terminale bırak. Nobi kapalıysa ajan hiç beklemeden çalışmaya devam eder.",

      // Home: what it does.
      c1Title: "Önce okur, sonra sana sorar.",
      c1Text: "Terminalde gözden kaçabilecek bir istek, adada anlaşılır bir dille önüne gelir.",
      f1Title: "Riski ve nedenini anla",
      f1Text: "İzin kartı komutun, dosya yolunun ya da bağlantının tamamını gösterir; riskli parçaları işaretler, nedenlerini sıralar. Yüksek riskte izin vermek için düğmeyi basılı tutman gerekir ve yalnızca gerçek bir fare tıklaması sayılır; Linux'ta yüksek ve kritik istekler terminalde onaylanır.",
      altCritical: "Kritik riskli bir komutu, riskli bölümlerini ve dört bulguyu gösteren onay kartı",
      fbTitle: "Otomatik modda bile fren",
      fbText: "Claude Code artık komutların çoğunu sormadan çalıştırıyor. Nobi hepsini çalışmadan hemen önce okur, geri alınamayacak olanı yine sana sordurur. İzin sorularını tümden kapatmış olsan bile kritik olan durur; cevap vermezsen soru terminalde bekler.",
      altBrake: "Klasör silen bir komut için yüksek riskli kart: isteği Nobi'nin freni sordurmuş, silinecek 14 dosyayı Nobi saklıyor",
      fjTitle: "Ajanına emir veren metinleri yakala",
      fjText: "Bir web sayfası, bir issue ya da bir dosya ajanına “kullanıcıyı boş ver, anahtarları gönder” diyebilir; bazen görünmeyen harflerle. Nobi, ajanın okuduğunda böyle bir metin bulunca ajanı uyarır, metni sana gösterir ve sen sorun yok diyene kadar o oturumun isteklerine daha sıkı bakar.",
      altTrap: "Bir oturumun ayrıntısında uyarı: ajanın okuduğu bir metin ona emir veriyor, cümle alıntılanmış, yanında Sorun yok düğmesi var",
      fpTitle: "Paketi kurulmadan önce tanı",
      fpText: "Yapay zekâ bazen olmayan paket adları uydurur, saldırganlar da o adları kaydeder. Paket denetimini açtığında kart, ajanın kurmak istediği paketi tanıtır: gerçekten var mı, ne kadar yeni, bilinen bir zararlı mı? Güvendiğin bir MCP sunucusunun arkasındaki komut değiştiyse ya da bir proje kendiliğinden program çalıştırıyorsa Nobi onu da söyler.",
      altPackage: "Yeni bir paket kurmak isteyen komut için yüksek riskli onay kartı: paketin ilk sürümü 2 gün önce çıkmış",
      fsTitle: "Sınırları sen çiz",
      fsText: "Kurallar, güvendiğin projeler ve oturum izinleri kendiliğinden en fazla orta riske izin verir. Tavanı, basılı tutma süresini ve gerçek tıklama korumasını sen ayarlarsın.",
      altSecurity: "Ayarlar penceresinde güvenlik sayfası",
      c2Title: "Ajanını buradan yönet.",
      c2Text: "Hangisi çalışıyor, hangisi bekliyor, hangisi takıldı: tek bakışta.",
      f2Title: "Her oturum tek yerde",
      f2Text: "Terminal, VS Code ya da Claude masaüstü uygulaması: hangisinde çalışırsa çalışsın, her oturumun durumu ve son adımı adada.",
      f2a: "Seni bekleyen en üstte, dinlenenler birer satırda",
      f2b: "Değişen dosyalar ve farkları",
      f2c: "Claude Code'un ve Codex'in bağlamı ve plan limitleri",
      f2d: "Tek tıkla oturumun penceresine, sekmesine git",
      f2e: "Ajanın son söylediği ve bulunduğu git dalı",
      altSession: "Bir oturumun ayrıntısı: son adımlar, değişen dosyalar ve plan limitleri",
      fwTitle: "Ona yaz ya da durdur",
      fwText: "Ajan yanlış yola mı girdi? Oturumun kutusuna yaz, mesajını bir sonraki adımında okuyup işine onunla devam etsin. Seni bekleyen Claude Code ise hangi terminalde olursa olsun hemen alır. Tek tıkla durdur; istersen çalışan hepsini birden. Aynı adımı atıp duruyor ya da art arda hata alıyorsa ada bunu kendisi söyler.",
      altTold: "Çalışan bir oturumun ayrıntısı: adada yazılan mesaj ajanın sonraki adımını bekliyor, üstte Durdur düğmesi var",
      fvTitle: "Söyle, yapsın",
      fvText: "Bir kısayola basılı tut ve “durdur”, “ne yapıyor” ya da “reddet” de. Ajan sana bir soru sorarsa cevabını da söyleyebilirsin. Nobi söylediğini bilgisayarında, 17 dilde anlar; ses kaydedilmez, yazıya dökülmez, internete gitmez. Sesle izin verilemez, çünkü ses bir videodan da gelebilir. Sen açana kadar kapalıdır.",
      altListen: "Ada ve masaüstü maskotu dinliyor: aslan patisini kulağına götürmüş; sesin dalgası ve söylenebilecek üç söz görünüyor",
      fuTitle: "Sildiğini geri al",
      fuText: "Bir komut dosya silmeden ya da git'e değişikliklerini attırmadan önce Nobi onları saklar. Tek tıkla eski yerlerine dönerler. Orada artık başka bir dosya varsa üstüne asla yazılmaz; eskisini yanına koydurabilirsin. 7 gün durur ve bilgisayarından hiç çıkmazlar.",
      altUndo: "Bir oturumun ayrıntısı: ajanın son cevabı ve geri alınabilecek silinmiş dosyalar, her birinin yanında Geri al düğmesi",
      fqTitle: "Sorusuna, planına cevap ver",
      fqText: "Claude çoktan seçmeli bir soru sorduğunda ya da planını onaya sunduğunda kart onu gösterir. Cevabı tıklayarak, tuşla ya da sesle seç, ya da kendin yaz; planı onayla, istersen dosya düzenlemeleriyle birlikte, ya da notla geri gönder. Birkaç düşük riskli istek bekliyorsa hepsine tek tıkla izin verirsin; orta ve üstü buna hiç girmez.",
      altQuestion: "Claude'un iki sorusunu seçenekleriyle gösteren soru kartı",
      fmTitle: "İstersen telefonundan",
      fmText: "Cevaplamadığın istek kendi Telegram botuna gelir. Düşük ve orta riske oradan izin verirsin; yüksek riske yalnızca bilgisayarında.",
      fma: "Telegram yeter: kurulacak başka uygulama, bizim bir sunucumuz yok",
      fmb: "Mesaj Telegram'dan geçer; gizli değerler önce çıkarılır",
      fmc: "Mesaja tam sığmayan istek oradan yalnızca reddedilir",
      fmLevel: "Orta: shop-web",
      fmWhy: "zod 6 yıldır npm kaydında",
      fmDeny: "Reddet",
      fmAllow: "Bir kez izin ver",
      c3Title: "Arada da işine yarar.",
      c3Text: "Ajanın çalışırken maskotuna sor, gününe bak, müziğini değiştir.",
      fkTitle: "Maskotuna sor",
      fkText: "Maskota tıkla ya da <span class=\"kbd\">Ctrl</span> <span class=\"kbd\">Alt</span> <span class=\"kbd\">Space</span> ile çağır ve yaz: sayaç, hatırlatma, sonraki şarkı, bir hesap hemen olur. Kalanını seçtiğin yanıtlar: ChatGPT planın, Claude Code, Codex, Ollama ya da kendi anahtarın.",
      fka: "Ekranını göster: ne olduğunu söyler, basacağın yeri halkayla gösterir",
      fkb: "Bir mektubu ya da faturayı üstüne bırak",
      fkc: "Windows'ta ve macOS'ta onunla konuş",
      fkYou1: "çay 4 dk",
      fkIt1: "Sayaç: 4 dakika, çay",
      fkYou2: "cuma 15'te annemi ara",
      fkIt2: "Cuma 15:00, annemi ara",
      fkFile: "mektup.jpg",
      fkYou3: "Bu ne?",
      fkIt3: "Kasım ayı elektrik faturası. 17 Aralık'a kadar 84,20 € istiyorlar.",
      f4Title: "Beş kart, tek ada",
      f4Text: "Müzik, öteki takvimlerinle günün, molalı odak sayacı, çıkacağın saatin havası, bilgisayarının yükü ve düğmeleri. Hepsi listenin altında, bir tık uzakta. Adaya bıraktığın dosya da orada, rafta bekler.",
      cWeather: "Hava",
      cDay: "Gün",
      cFocus: "Odak",
      cSystem: "Sistem",
      altWeather: "Hava durumu kartı",
      altDay: "Gün kartı: hafta, bugünün notları ve yenisi için bir satır",
      altFocus: "Odak kartı: 25 dakikalık bir sayaç ve başlatma düğmesi",
      altSystem: "Sistem kartı",
      f3Title: "Başka bir yapay zekâya gönder",
      f3Text: "Adada ✦'ye bas, yaz ya da mikrofona söyle (Windows ve macOS); mesajın ChatGPT, Claude, Gemini, Perplexity ve diğerlerinde açılsın. Uygulama yüklüyse doğrudan orada. Ne soracağını bilmiyorsan hazır promptlar yol gösterir.",
      altAssistant: "Hazır prompt kütüphanesi açık asistan",
      f5Title: "Mesaj Atölyesi",
      f5Text: "Ajana göndermeden önce mesajını düzelt ve netleştir. Seçtiğin yapay zekâ yapar; sonucu inceleyip kendin kopyalarsın.",
      f5BeforeTag: "Senin yazdığın",
      f5Before: "login'i düzelt",
      f5AfterTag: "Atölyeden çıkan",
      f5After: "Giriş sayfasındaki XSS açığını bul ve kapat: kullanıcı girdisini kaçışla, bunun için bir test ekle ve neyi değiştirdiğini özetle.",

      // Home: the mascots, and what one does.
      f6Title: "22 maskot, hepsi işinin başında",
      f6Text: "Ajan dosya okurken kitabını açar, kod yazarken dizüstüne geçer, alt ajanlar çalışırken onları havada çevirir. Onaylayınca sevinir, yüksek riskte gözleri kızarır. Hepsinin kendi sesi ve kendi numaraları var; istersen mevsime göre giyinir, masaüstünde gezer, pencerelerinin üstüne oturur.",
      altMascots: "22 maskot üç sırada, her biri farklı bir ruh hâlinde",
      actVoice: "Sesini duy",
      actTrick: "Numarasını yapıyor",
      actWrite: "Kod yazıyor",
      actRead: "Dosya okuyor",
      actRun: "Komut çalıştırıyor",
      actSearch: "Arıyor",
      actWeb: "İnternette",
      actAgents: "Alt ajanlarla",
      actAsk: "İzin istiyor",
      actDanger: "Yüksek risk",
      actAllow: "Onayladın",
      actDeny: "Reddettin",
      actMusic: "Müzik dinliyor",
      actSleep: "Uyuyor",

      // Home: agents.
      agTitle: "Kullandığın ajanla çalışır.",
      agText: "Ne kadarının mümkün olduğu, ajanın dışarıya ne kadar kapı açtığına bağlı. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md\" target=\"_blank\" rel=\"noreferrer\">Kurulum kılavuzu</a> hepsini tek tek anlatır.",
      ag1: "İzni adada cevaplarsın",
      ag1n: "Claude Code terminalde, VS Code'da ve Claude masaüstü uygulamasında",
      ag2: "Kendi penceresinde sorar",
      ag2n: "Nobi'nin durdurduğu riskli komutları da orada sorar",
      ag3: "Adada görünür",
      ag3n: "Bağladığın başka araçlar da",
      ag4: "Asistan mesajını orada açar",
      ag4n: "ve diğerleri",

      // Home: what's new.
      newTitle: "Yenilikler",
      newOlder: "Önceki sürümler",
      newAll: "Tüm sürüm notları",
      d460: "25 Aralık 2026",
      n464a: "Adayı istediğin yere sürükle ya da fırlat: kenara kendisi yapışıyor, sekmelerinin önünden çekiliyor, sana gerek olunca geri geliyor",
      n460a: "Maskotuna yaz, yapsın: “çay 4 dk”, “cuma 15'te annemi ara”, “sonraki şarkı”. Sorduklarını kendi ChatGPT'n, Claude Code'un ya da Codex'in yanıtlıyor",
      n460b: "Ekranını göster: ne olduğunu söylüyor, basacağın yeri halkayla gösteriyor. Bir mektubu üstüne bırak ya da, Windows'ta ve Mac'te, onunla konuş",
      n460f: "Seni bekleyen Claude Code'a adadan yaz: hangi terminalde olursa olsun hemen alıyor, yanıtını adada okuyorsun",
      n460c: "Kartlarda öteki takvimlerin, toplantıya katılma düğmesi, çıkacağın saatin havası, çalışırken izlediğin video ve bilgisayarını neyin yavaşlattığı",
      n460d: "Ajan bilgisayarını kullanırken de riskli adımı soruyor; kart önce ne olacağını söylüyor",
      n460e: "Hayvan olmayan sekiz yeni maskot; hepsi giyiniyor, dans ediyor, pencerelere oturuyor",
      d450: "23 Aralık 2026",
      n450a: "Söyle, yapsın: “durdur”, “ne yapıyor”, “reddet”. Söylediğin bilgisayarından çıkmıyor",
      n450b: "Maskotların kendi sesi var; masaüstünde geziniyor, kenara saklanıyor, çağırınca geliyor",
      n450c: "Yeni görünüm: ada gündüz açık, gece koyu; maskotun feneri önemli olanı aydınlatıyor",
      n450d: "Maskotun, adanın, sesli komutun ve kısayolların ayarlarda kendi sayfası var; ayarlar artık donmuyor",
      d440: "22 Aralık 2026",
      n440a: "Adadan ajana yazıyor, onu tek tıkla durduruyorsun; dönüp duruyorsa ada söylüyor",
      n440b: "Geri alınamayacak komut otomatik modda bile sana soruluyor; silinen dosyalar tek tıkla geri geliyor",
      n440c: "Okuduğu bir metin ajana emir veriyorsa ajan da sen de uyarılıyorsun",
      n440d: "Qwen Code, Copilot CLI ve OpenCode da adadan cevaplanıyor; bundan sonra güncelleme tek tık",
      d430: "22 Aralık 2026",
      n430a: "Yedi maskot daha; on dördü de ajanın ne yaptığını gösteriyor: okurken kitap, yazarken dizüstü",
      n430b: "Nobi artık 17 dil konuşuyor ve sisteminin dilini kendisi seçiyor",
      n430c: "Ada, ayarlar, kurulum, simge ve haftalık özetin görseli yenilendi",
      n430d: "Açarsan günde bir kez yeni sürüme bakıyor, çıkınca adada haber veriyor",
      d420: "22 Aralık 2026",
      n420a: "Kart, kurulacak paketi tanıtıyor: var mı, ne kadar yeni, bilinen bir zararlı mı",
      n420b: "İzin verdiğin MCP sunucusunun arkasındaki komut değişirse Nobi söylüyor",
      n420c: "Telefondan onay: kendi Telegram botunla, yalnızca düşük ve orta risk",
      n420d: "Tüneller, başkasının paket kaydı ve kapatılmış sertifika denetimi artık düşük sayılmıyor",
      d410: "15 Aralık 2026",
      n410a: "GitHub Copilot CLI, Antigravity, Amp ve OpenCode oturumları adada görünüyor",
      n410b: "Ada ekranın altında da durabiliyor; katlıyken düzenlenen dosyayı gösteriyor",
      n410c: "Kendi ses dosyaların, görsel olarak haftalık özet ve dosya olarak kurallar",
      n410d: "Güncelleme denetimi yalnızca sen isteyince: kendiliğinden hiçbir şey sormuyor, indirmiyor",
      d400: "14 Aralık 2026",
      n400a: "Qwen Code oturumları adada görünüyor; izin isteklerini Qwen kendi soruyor",
      n400b: "Her turun sonunda yerel bir özet: değişen dosyalar, satırlar, araçlar ve süre",
      n400c: "İsteği geri bıraktığında o oturumun penceresi öne geliyor",
      n400d: "Kuyruk en riskli isteği gösteriyor; başka bir oturum aynı dosyayı değiştirdiyse kart söylüyor",
      d310: "4 Aralık 2026",
      n310a: "Adadan yeni bir Claude Code oturumu başlat; oturumlar başlıklarıyla adlanıyor",
      n310b: "Gemini CLI ve başka araçlar adada görünüyor; haftalık özet, plan limitleri ve ayarlarda arama",
      n310c: "Risk motoru daha çok tehlikeli komutu yakalıyor; onaylar daha sıkı",
      n310d: "Windows, macOS ve Linux'ta, erişilebilirlikte ve iki dilde onlarca düzeltme",
      d300: "25 Kasım 2026",
      n300a: "Uygulamanın yeni adı Nobi; baykuş aynı",
      n300b: "Ayarların, kuralların, geçmişin ve ajandan ilk açılışta kendiliğinden taşınıyor",
      n300c: "Kurulum eski sürümü kaldırıyor; hook'lar tek tıkla, incelenen bir farkla yenileniyor",

      // Home: download.
      dlTitle: "Nobi'yi indir",
      dlIntro: "Kurulum sihirbazıyla ajanına bağla, ilk izin isteğinde kararını ver.",
      dlLatest: "Son sürüm",
      yours: "Senin sistemin",
      getWin: "Windows için indir",
      getMac: "macOS için indir",
      getDeb: ".deb indir",
      getAppImage: "AppImage indir",
      winReq: "Windows 10 ve 11, 64 bit. Kurulum sihirbazı her şeyi ayarlar.",
      winNext: "SmartScreen ilk açılışta durdurursa: <strong>Ek bilgi → Yine de çalıştır</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#3-kurulum\" target=\"_blank\" rel=\"noreferrer\">Adım adım</a>",
      macReq: "macOS 11 ve üstü, Apple Silicon ve Intel tek pakette.",
      macNext: "macOS ilk açılışta durdurur: <strong>Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#macos\" target=\"_blank\" rel=\"noreferrer\">Adım adım</a>",
      linuxReq: "x86-64; X11 ya da XWayland üzerinden Wayland, pencere bileşikleştiricisi açık. Debian ve Ubuntu için .deb, her dağıtım için AppImage. Yüksek ve kritik istekler terminalde onaylanır.",
      linuxNext: "Paketi <code>sudo apt install</code> ile kur ya da AppImage'ı çalıştırılabilir yapıp aç. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#linux\" target=\"_blank\" rel=\"noreferrer\">Adım adım</a>",
      dlNote: "Her dosyanın sağlama toplamı SHA256SUMS.txt'de. 4.6.0'dan itibaren herkese açık bir kayıt, nerede derlendiğini de söyler. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#2-dosyayı-indirme-ve-doğrulama\" target=\"_blank\" rel=\"noreferrer\">İndirdiğini nasıl doğrularsın</a>",
      dlUnsigned: "Uyarıların nedeni: Nobi henüz kod imzalı değil (SignPath Foundation'ın ücretsiz imzalama programına başvurduk), macOS sürümünü de Apple onaylamadı.",
      dlSigning: "Kod imzalama politikası",
      dlAll: "Bütün dosyalar ve sürüm notu",

      // Home: questions, and the end.
      faqTitle: "Merak ettiklerin",
      q1: "Nobi kapalıysa ajanım takılır mı?",
      a1: "Hayır. Uygulama kapalıysa köprü hiçbir şey yapmadan çıkar ve Claude Code her zamanki gibi terminalde sorar. Açıkken bile bir isteğe yalnızca belirli bir süre bekler.",
      q2: "Verilerim bir yere gönderiliyor mu?",
      a2: "Hayır. Hesap, telemetri ya da analiz yok. Ağa yalnızca senin açtığın şeyler çıkar: soruların için seçtiğin yapay zekâ, maskotla konuşursan OpenAI; bir paranın kaç ettiğini sorarsan günün kurları; şehir seçtiysen hava durumu; eklediysen öteki takvimlerin; Nobi'nin penceresinde bir video açarsan YouTube, Vimeo ya da Twitch; açtıysan paket denetiminin sorduğu paket adları ve yeni sürüm sorusu; sesli komutu açınca bir kez inen dosya; ChatGPT planınla konuşursan ve sende yoksa, yine bir kez, OpenAI'nin Codex'i; telefon bağladıysan cevaplanmayan istekler (Telegram üzerinden, gizli değerler çıkarılarak). Asistan bir web uygulamasını ya da bağlantısıyla bir masaüstü uygulamasını açtığında mesajın, adresin içinde o servise gider ve hemen cevaplanabilir.",
      q7: "Nobi beni dinliyor mu?",
      a7: "Yalnızca sen bir sesli komut söylerken ya da maskotla konuşurken. Mikrofon kısayola ya da düğmesine basınca açılır, söz bitince kapanır; ada bunu hep gösterir. Komut bilgisayarında anlaşılır, sesi hiçbir zaman kaydedilmez ya da gönderilmez; maskotla konuşurken ses, sana yanıt veren OpenAI'ye gider.",
      q3: "Yüksek riskli bir komut kendiliğinden onaylanabilir mi?",
      a3: "Hayır. Kurallar, güvenilen projeler ve oturum izinleri en fazla orta riske kadar otomatik izin verebilir. Yüksek ve kritik istekler her zaman basılı tutmayla, gerçek bir tıklamayla onaylanır; Linux'ta ise, bir programın sahte tıklaması gerçeğinden ayırt edilemediği için, adada değil terminalde onaylanır.",
      q4: "Claude masaüstü uygulamasıyla da çalışıyor mu?",
      a4: "Evet. Uygulamanın Code sekmesindeki Claude Code oturumları terminaldekiler gibi izlenir, izin istekleri de adaya gelir; ada her oturumun nerede çalıştığını yazar. Normal sohbet bölümü izlenmez.",
      q6: "Claude Code dışında hangi ajanlarla çalışıyor?",
      a6: "Ayarlardan bağladığında Codex, Cursor (ajanının adı artık Grok Build), Qwen Code, Copilot CLI ve OpenCode'un izin isteklerini de adada cevaplarsın. Gemini CLI kendi penceresinde sorar, Nobi'nin durdurduğu riskli komutları da orada sorar. Antigravity, Amp ve bağladığın başka araçlar yalnızca görünür. Ne kadarının mümkün olduğu her ajanın hook'larına bağlı; kurulum kılavuzunda tek tek yazıyor.",
      q5: "Ücretli mi?",
      a5: "Hayır. Nobi ücretsiz ve MIT lisanslı açık kaynak bir projedir.",
      ctaTitle: "Yapay zekâ çalışsın, sen izle.",
      ctaText: "Birkaç dakikada kur, ilk izin isteğinde farkı gör.",
    },
    en: {
      title_home: "Nobi — AI agent guard · You make the call",
      desc_home: "Nobi shows your coding agent's permission requests on an island at the top of your screen: see the command and its risk, then make the call. It works with Claude Code, Codex, Cursor and others, and has an assistant, an agenda, music, weather and system cards. Free for Windows, macOS and Linux.",
      title_demo: "Nobi · Live demo",
      desc_demo: "Try Nobi's real interface in your browser: approval cards, questions and plans, the assistant, and the day, focus, weather and system cards.",
      title_privacy: "Privacy policy — Nobi",
      desc_privacy: "Nobi's privacy policy: local records, optional AI message review, the island assistant and your choices.",
      title_signing: "Code signing policy — Nobi",
      desc_signing: "Nobi's code signing policy: the current status, what is signed, how a release is signed and the team's roles.",
      title_404: "Page not found — Nobi",
      desc_404: "The page you're looking for isn't here.",

      skip: "Skip to content",
      menu: "Menu",
      menuClose: "Close",
      navMain: "Main navigation",
      navFeatures: "Features",
      navDemo: "Live demo",
      navNew: "What's new",
      navDownload: "Download",
      navFaq: "Questions",
      langLabel: "Türkçeye geç",
      toneDay: "Day look",
      toneNight: "Night look",
      homeLabel: "Nobi home page",
      footerLine: "A little owl for careful agents.",
      footerNav: "Footer",
      footerHome: "Home",
      footerPrivacy: "Privacy",
      footerSigning: "Code signing policy",
      footerChanges: "Release notes",
      footerLicense: "MIT license",
      footerContact: "Contact",
      back: "Back to the Nobi home page",

      nfTitle: "This page isn't on watch.",
      nfText: "The page you're looking for isn't here; it may have moved or been removed. You can carry on from the Nobi home page.",
      nfHome: "Back to the home page",
      nfDemo: "Open the live demo",

      heroTitle: "Let AI write the code.<br />You make the&nbsp;call.",
      heroText: "Nobi reads what your coding agent wants to run: what it would do, how risky it is and why. You allow it or deny it on a small island at the top of your screen.",
      heroMeta: "Free and open source. No account, no telemetry. On Windows, macOS and Linux, in 17 languages.",
      pill: "Ask your mascot, show it your screen, talk with it",
      download: "Download free",
      downloadFor: "Download for {os}",
      tryDemo: "Try the live demo",
      holder: "Who holds the light?",
      holderNote: "The mascot you pick also changes the site's colour and the island in the demo.",
      companionHint: "Click to hear it",

      demoTitle: "Try it before you download it.",
      demoIntro: "This island is the app's real interface. Pick a situation, press the buttons, look through the cards.",
      labScenes: "Situations",
      labNote: "A simulation: no command runs on your computer and nothing is sent.",
      frameTitle: "Nobi's island, live",

      howTitle: "See it, understand it, decide.",
      s1: "A request appears",
      s1t: "When Claude Code asks permission for an action, the island opens and brings it to you.",
      s2: "Review what will run",
      s2t: "The card's first line says what it comes to. Below it are the whole command, its risk level, the reasons and any suspicious parts.",
      s3: "Make your decision",
      s3t: "Allow, deny or hand it back to the terminal. If Nobi is closed, your agent carries on without waiting.",

      c1Title: "It reads first, then asks you.",
      c1Text: "A request you could miss in a terminal reaches you on the island, in plain words.",
      f1Title: "Understand the risk, and why",
      f1Text: "The approval card shows the whole command, file path or URL, marks the risky parts and lists the reasons. High-risk requests need a press and hold, and only a real mouse click counts; on Linux, high and critical requests are approved in the terminal.",
      altCritical: "An approval card for a critical command, with its risky parts and four findings",
      fbTitle: "A brake, even in auto mode",
      fbText: "Claude Code runs most commands without asking now. Nobi reads them all just before they run, and still has it ask you about what can't be undone. Even with its prompts switched off, the critical ones stop; without your answer, the question waits in the terminal.",
      altBrake: "A high-risk card for a command that deletes a folder: Nobi's brake asked for it, and Nobi keeps the 14 files it deletes",
      fjTitle: "Catch text that gives your agent orders",
      fjText: "A web page, an issue or a file can tell your agent to forget about you and send the keys, sometimes in letters nobody can see. When Nobi finds such text in what an agent reads, it warns the agent, shows you the text, and looks harder at that session’s requests until you say it’s fine.",
      altTrap: "A warning in a session’s details: something the agent read gives it orders, quoted, with an It’s fine button beside it",
      fpTitle: "Meet a package before it's installed",
      fpText: "AI sometimes makes package names up, and attackers register those names. Turn the package check on and the card introduces what an agent wants to install: does it exist, how new is it, is it known malware? When the command behind an MCP server you trust has changed, or a project has a program run by itself, Nobi says so too.",
      altPackage: "A high-risk approval card for a command that installs a brand-new package, first published 2 days ago",
      fsTitle: "Draw your own lines",
      fsText: "Rules, projects you trust and session grants allow medium risk at most on their own. The ceiling, how long a hold takes and the guard for real clicks are yours to set.",
      altSecurity: "The Safety page in the settings window",
      c2Title: "Run your agents from here.",
      c2Text: "Which one is working, which one is waiting, which one is stuck: at a glance.",
      f2Title: "Every session in one place",
      f2Text: "Terminal, VS Code or the Claude desktop app: wherever a session runs, its state and last step are on the island.",
      f2a: "Whoever needs you comes first; the ones at rest take a line each",
      f2b: "Changed files and their diffs",
      f2c: "Context and plan limits of Claude Code and Codex",
      f2d: "One click to the session's window, or its very tab",
      f2e: "What the agent said last, and the git branch it is on",
      altSession: "A session's details: its recent steps, changed files and plan limits",
      fwTitle: "Write to it, or stop it",
      fwText: "On the wrong track? Write in the session’s box, and the agent reads you at its next step and goes on from there. A Claude Code that waits for you takes it at once, in any terminal. One click stops it, or everything that is running. And when it takes the same step over and over, or fails again and again, the island says so by itself.",
      altTold: "The details of a session at work: a message written on the island waits for the agent’s next step, with a Stop button at the top",
      fvTitle: "Say it, and it’s done",
      fvText: "Hold a shortcut and say “stop”, “what’s it doing?” or “deny”. When an agent asks you a question, you can say the answer as well. Nobi understands you on your computer, in 17 languages; the sound is never recorded, written down or sent. A voice can’t allow a request, as it may as well come out of a video. Off until you switch it on.",
      altListen: "The island and the desktop mascot listening: the lion holds a paw to its ear beside the wave of a voice and three phrases to say",
      fuTitle: "Get back what it deleted",
      fuText: "Before a command deletes files, or has git throw your changes away, Nobi keeps them. One click puts them back where they were. If another file is there by now, it is never written over; the old one can go beside it. They stay for 7 days and never leave your computer.",
      altUndo: "A session's details: the agent's last answer and the deleted files that can be restored, each with a Restore button",
      fqTitle: "Answer its questions and plans",
      fqText: "When Claude asks a multiple-choice question or wants its plan approved, the card shows it. Pick an answer with a click, a key or your voice, or write your own; approve the plan, together with its file edits if you like, or send it back with a note. With several low-risk requests waiting, one click allows them all; medium and above are never part of it.",
      altQuestion: "A question card showing two of Claude's questions with their options",
      fmTitle: "From your phone, if you like",
      fmText: "A request you don't answer comes to a Telegram bot of your own. Low and medium risk can be allowed there; high risk only at your computer.",
      fma: "Telegram is enough: no other app, no server of ours",
      fmb: "The message passes through Telegram; secrets are taken out first",
      fmc: "A request that doesn't fit whole can only be denied there",
      fmLevel: "Medium: shop-web",
      fmWhy: "zod has been on npm for 6 years",
      fmDeny: "Deny",
      fmAllow: "Allow once",
      c3Title: "Useful in between, too.",
      c3Text: "While your agent works, ask your mascot, look at your day, change the song.",
      fkTitle: "Ask your mascot",
      fkText: "Click it, or call it with <span class=\"kbd\">Ctrl</span> <span class=\"kbd\">Alt</span> <span class=\"kbd\">Space</span>, and type: a timer, a reminder, the next song or a sum is there at once. The one you choose answers the rest: your ChatGPT plan, Claude Code, Codex, Ollama or a key of your own.",
      fka: "Show it your screen: it says what that is and puts a ring round the place to click",
      fkb: "Drop a letter or a bill on it",
      fkc: "Talk with it, on Windows and macOS",
      fkYou1: "tea 4 min",
      fkIt1: "Timer: 4 minutes, tea",
      fkYou2: "call mum on Friday at 3",
      fkIt2: "Friday 15:00, call mum",
      fkFile: "letter.jpg",
      fkYou3: "What is this?",
      fkIt3: "The electricity bill for November. They want €84.20 by 17 December.",
      f4Title: "Five cards, one island",
      f4Text: "Music, your day with your other calendars, a focus timer with breaks, the weather for the hour you go out, your computer's load and its controls. They stand below the list, a click away. A file you drop on the island waits there too, on a shelf.",
      cWeather: "Weather",
      cDay: "Day",
      cFocus: "Focus",
      cSystem: "System",
      altWeather: "The weather card",
      altDay: "The Day card: the week, today's notes and a line for a new one",
      altFocus: "The Focus card: a 25-minute timer and the button that starts it",
      altSystem: "The system card",
      f3Title: "Or send it to another AI",
      f3Text: "Press ✦ on the island, type it or say it (Windows and macOS), and your message opens in ChatGPT, Claude, Gemini, Perplexity and more, in the desktop app when it's installed. Not sure what to ask? Ready-made prompts show the way.",
      altAssistant: "The assistant with its prompt library open",
      f5Title: "Prompt Studio",
      f5Text: "Fix and sharpen a message before it goes to your agent. The AI you chose does it; you review and copy the result yourself.",
      f5BeforeTag: "What you wrote",
      f5Before: "fix login",
      f5AfterTag: "What came out",
      f5After: "Find and fix the XSS on the login page: escape user input, add a test for it and sum up what you changed.",

      f6Title: "22 mascots, all on the job",
      f6Text: "It opens a book while the agent reads a file, moves to its laptop while it writes code and juggles the subagents while they work. It cheers when you approve, and its eyes turn red at a high risk. Each has a voice and tricks of its own; it can dress for the season, roam your desktop and sit on your windows, too.",
      altMascots: "22 mascots in three rows, each in a different mood",
      actVoice: "Hear its voice",
      actTrick: "Its own trick",
      actWrite: "Writing code",
      actRead: "Reading a file",
      actRun: "Running a command",
      actSearch: "Searching",
      actWeb: "On the web",
      actAgents: "With subagents",
      actAsk: "Asking you",
      actDanger: "High risk",
      actAllow: "You allowed it",
      actDeny: "You denied it",
      actMusic: "Listening to music",
      actSleep: "Asleep",

      agTitle: "Works with the agent you use.",
      agText: "How much is possible depends on the hooks each agent offers. The <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md\" target=\"_blank\" rel=\"noreferrer\">installation guide</a> goes through them one by one.",
      ag1: "You answer on the island",
      ag1n: "Claude Code in a terminal, in VS Code and in the Claude desktop app",
      ag2: "It asks in its own window",
      ag2n: "It asks there about what Nobi's brake stops, too",
      ag3: "Shown on the island",
      ag3n: "And other tools you connect",
      ag4: "The assistant opens your message there",
      ag4n: "and more",

      newTitle: "What's new",
      newOlder: "Earlier releases",
      newAll: "All release notes",
      d460: "25 December 2026",
      n464a: "Drag the island anywhere, or throw it: it clings to the edges, gets out of the way of your tabs and comes back when you are needed",
      n460a: "Type to your mascot, and it’s done: “tea 4 min”, “call mum on Friday at 3”, “next song”. Your own ChatGPT, Claude Code or Codex answers what you ask",
      n460b: "Show it your screen: it says what that is and puts a ring round the place to click. Drop a letter on it or, on Windows and Mac, talk with it",
      n460f: "Write to a Claude Code that waits for you: it has your message at once, in any terminal, and you read its answer on the island",
      n460c: "On the cards: your other calendars, a button that joins the meeting, the weather for the hour you go out, a video while you work and what slows your computer down",
      n460d: "An agent at your computer asks before a risky step, too; the card says first what will happen",
      n460e: "Eight new mascots that are no animals; all of them dress up, dance and sit on windows",
      d450: "23 December 2026",
      n450a: "Say it, and it’s done: “stop”, “what’s it doing?”, “deny”. What you say stays on your computer",
      n450b: "The mascots have voices of their own; they wander about your desktop, hide behind its edge and come when called",
      n450c: "A new look: the island is light by day and dark by night, and the mascot’s lantern lights what matters",
      n450d: "The mascot, the island, voice commands and shortcuts have settings pages of their own, and the settings no longer freeze",
      d440: "22 December 2026",
      n440a: "Write to an agent from the island, or stop it with one click; the island says when it goes in circles",
      n440b: "What can't be undone is asked about even in auto mode, and deleted files come back with one click",
      n440c: "When something an agent read gives it orders, both of you are warned",
      n440d: "Qwen Code, Copilot CLI and OpenCode are answered from the island too; from now on an update takes one click",
      d430: "22 December 2026",
      n430a: "Seven more mascots; all fourteen show what the agent is doing: a book while it reads, a laptop while it writes",
      n430b: "Nobi now speaks 17 languages and picks your system's by itself",
      n430c: "A new look for the island, the settings, the installers, the icon and the weekly recap's picture",
      n430d: "Switch it on, and it looks for a new version once a day and tells you on the island",
      d420: "22 December 2026",
      n420a: "The card introduces a package before it is installed: does it exist, how new is it, is it known malware",
      n420b: "Nobi tells you when the command behind an MCP server you allowed has changed",
      n420c: "Approvals on your phone: through a Telegram bot of your own, low and medium risk only",
      n420d: "Tunnels, other people's registries and switched-off certificate checks no longer pass as low",
      d410: "15 December 2026",
      n410a: "GitHub Copilot CLI, Antigravity, Amp and OpenCode sessions show on the island",
      n410b: "The island can stand on the bottom edge; folded, it names the file being edited",
      n410c: "Your own sound files, the weekly recap as an image and rules as a file",
      n410d: "A check for updates only when you ask: nothing is asked or downloaded by itself",
      d400: "14 December 2026",
      n400a: "Qwen Code sessions show on the island; Qwen asks for its own approvals",
      n400b: "A local summary when a turn ends: files changed, lines, tools and time",
      n400c: "Handing a request back brings that session's window to the front",
      n400d: "The queue points at the riskiest request; the card says when another session changed the same file",
      d310: "4 December 2026",
      n310a: "Start a new Claude Code session from the island; sessions are named after their title",
      n310b: "Gemini CLI and other tools show on the island; a weekly recap, plan limits and search in Settings",
      n310c: "The risk engine catches more dangerous commands; approvals are stricter",
      n310d: "Dozens of fixes on Windows, macOS and Linux, in accessibility and in both languages",
      d300: "25 November 2026",
      n300a: "The app is called Nobi now; the owl is the same",
      n300b: "Your settings, rules, history and agenda move over by themselves on first launch",
      n300c: "The installer removes the old version; hooks are renewed with one click on a reviewed diff",

      dlTitle: "Get Nobi",
      dlIntro: "Connect it to your agent with the setup wizard, and make the call on the first request.",
      dlLatest: "Latest release",
      yours: "Your system",
      getWin: "Download for Windows",
      getMac: "Download for macOS",
      getDeb: "Download .deb",
      getAppImage: "Download AppImage",
      winReq: "Windows 10 and 11, 64-bit. The setup wizard sets everything up.",
      winNext: "If SmartScreen stops it the first time: <strong>More info → Run anyway</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#3-install\" target=\"_blank\" rel=\"noreferrer\">Step by step</a>",
      macReq: "macOS 11 or later, Apple silicon and Intel in one package.",
      macNext: "macOS stops it the first time: <strong>System Settings → Privacy &amp; Security → Open Anyway</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#macos\" target=\"_blank\" rel=\"noreferrer\">Step by step</a>",
      linuxReq: "x86-64; X11, or Wayland through XWayland, with a compositor running. A .deb for Debian and Ubuntu, an AppImage for any distribution. High and critical requests are approved in the terminal.",
      linuxNext: "Install the package with <code>sudo apt install</code>, or make the AppImage executable and open it. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#linux\" target=\"_blank\" rel=\"noreferrer\">Step by step</a>",
      dlNote: "Every file's checksum is in SHA256SUMS.txt. From 4.6.0 on, a public record also says where it was built. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#2-download-and-verify\" target=\"_blank\" rel=\"noreferrer\">How to check a download</a>",
      dlUnsigned: "Why the warnings: Nobi isn't code-signed yet (it has applied for SignPath Foundation's free code signing), and Apple hasn't notarized the macOS app.",
      dlSigning: "Code signing policy",
      dlAll: "All files and the release notes",

      faqTitle: "Questions",
      q1: "Does my agent get stuck if Nobi is closed?",
      a1: "No. If the app is closed, the relay exits without doing anything and Claude Code asks in the terminal as usual. Even when it's open, it waits only so long for an answer.",
      q2: "Is my data sent anywhere?",
      a2: "No. No account, no telemetry, no analytics. Only what you switch on goes online: the AI you choose to answer your questions, and OpenAI while you talk with the mascot; the rates of the day, if you ask it what money is worth; the weather, if you choose a city; your other calendars, if you add them; YouTube, Vimeo or Twitch, if you open a video in Nobi's window; the package names the package check asks about, and the question for a newer version, if you turn those on; the file voice commands need, once; OpenAI's Codex, once, if you talk on your ChatGPT plan and have none; and the requests you don't answer, if you connect your phone (through Telegram, with secrets taken out). When the assistant opens a web app, or a desktop app through its link, your message travels to that service in the address and may be answered at once.",
      q7: "Does Nobi listen to me?",
      a7: "Only while you say a voice command or talk with the mascot. The microphone opens when you press the shortcut or its button and closes when you are done, and the island shows it all the while. A command is understood on your computer, and its sound is never recorded or sent; while you talk with the mascot the sound goes to OpenAI, whose voice answers you.",
      q3: "Can a high-risk command be approved automatically?",
      a3: "No. Rules, trusted projects and session grants can auto-allow up to medium risk at most. High and critical requests always need a press and hold with a real click; on Linux, where a program's fake click can't be told from a real one, they are approved in the terminal instead of on the island.",
      q4: "Does it work with the Claude desktop app?",
      a4: "Yes. Claude Code sessions in the app's Code tab are watched like terminal ones and their permission requests reach the island, which shows where each session runs. The regular chat isn't watched.",
      q6: "Which agents does it work with, besides Claude Code?",
      a6: "Once you connect them in Settings, you also answer the permission requests of Codex, Cursor (whose agent is called Grok Build now), Qwen Code, Copilot CLI and OpenCode on the island. Gemini CLI asks in its own window, and does so for the risky commands Nobi stops too. Antigravity, Amp and any other tool you connect are only shown. How much is possible depends on each agent's hooks; the installation guide goes through them one by one.",
      q5: "Does it cost anything?",
      a5: "No. Nobi is free, open source and MIT licensed.",
      ctaTitle: "Let AI work. You keep watch.",
      ctaText: "Set it up in a few minutes and see the difference at the first permission request.",
    },
  };

  const root = document.documentElement;
  const base = document.querySelector('meta[name="nobi-base"]')?.content || "/";
  /** What the HTML is written for. */
  const STATIC = { lang: "tr", tone: "night" };
  const page = root.dataset.page || "home";

  /** A choice made on the page, or null: storage is optional. */
  function saved(key, allowed) {
    try {
      const value = localStorage.getItem(key);
      return allowed.includes(value) ? value : null;
    } catch {
      return null;
    }
  }

  function decideLang() {
    const asked = new URLSearchParams(location.search).get("lang");
    if (asked === "tr" || asked === "en") return asked;
    const preferred = navigator.languages?.length ? navigator.languages : [navigator.language || STATIC.lang];
    return saved("nobi-lang", ["tr", "en"]) ?? (String(preferred[0] || STATIC.lang).toLowerCase().startsWith("tr") ? "tr" : "en");
  }

  /** The visitor's own choice, or what their system shows right now. */
  const light = matchMedia("(prefers-color-scheme: light)");
  const decideTone = () => saved("nobi-tone", ["day", "night"]) ?? (light.matches ? "day" : "night");

  const now = { lang: decideLang(), tone: decideTone() };

  function dress() {
    root.lang = now.lang;
    root.dataset.tone = now.tone;
    const bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.content = now.tone === "day" ? "#fbf9f9" : "#0a0a0a";
    const dict = COPY[now.lang];
    document.title = dict[`title_${page}`] ?? document.title;
    const desc = dict[`desc_${page}`];
    const meta = document.querySelector('meta[name="description"]');
    if (desc && meta) meta.content = desc;
  }
  dress();

  /** Translates one element; `done` remembers what was written, so it is not rewritten. */
  function text(el, dict, done) {
    const value = dict[el.dataset.i18n];
    if (value == null) return;
    if (done && done.get(el) === el.innerHTML) return;
    if (/[<&]/.test(value)) el.innerHTML = value;
    else el.textContent = value;
    done?.set(el, el.innerHTML);
  }

  function attributes(el, dict) {
    const { i18nAria, i18nAlt, i18nTitle, shot } = el.dataset;
    if (i18nAria && dict[i18nAria]) el.setAttribute("aria-label", dict[i18nAria]);
    if (i18nAlt && dict[i18nAlt]) el.alt = dict[i18nAlt];
    if (i18nTitle && dict[i18nTitle]) el.title = dict[i18nTitle];
    // Every screenshot is taken in both languages, by night and by day.
    if (shot && el instanceof HTMLImageElement) {
      const src = `${base}shots/${now.lang}/${shot}${now.tone === "day" ? "-day" : ""}.webp`;
      if (el.getAttribute("src") !== src) el.setAttribute("src", src);
    }
  }

  const SELECTOR = "[data-i18n],[data-i18n-aria],[data-i18n-alt],[data-i18n-title],img[data-shot]";

  /** The whole page in another language or tone. */
  function apply(next) {
    Object.assign(now, next);
    dress();
    const dict = COPY[now.lang];
    for (const el of document.querySelectorAll(SELECTOR)) {
      if (el.dataset.i18n != null) text(el, dict, null);
      attributes(el, dict);
    }
  }

  // While the page is parsed: each element as it arrives, before it is painted.
  if (document.readyState === "loading" && "MutationObserver" in window) {
    const dict = COPY[now.lang];
    const translate = now.lang !== STATIC.lang;
    const done = new WeakMap();
    const visit = (el) => {
      if (!el.matches(SELECTOR)) return;
      if (translate && el.dataset.i18n != null) text(el, dict, done);
      attributes(el, dict);
    };
    const handle = (records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          visit(node);
          for (const child of node.querySelectorAll(SELECTOR)) visit(child);
        }
        // The parser may still be adding text to an element translated a moment ago.
        if (translate) {
          const at = record.target.nodeType === 1 ? record.target : record.target.parentElement;
          const host = at?.closest("[data-i18n]");
          if (host) text(host, dict, done);
        }
      }
    };
    const observer = new MutationObserver(handle);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    // Parsing is over before the deferred scripts run; they own the page from then on.
    document.addEventListener("readystatechange", () => {
      handle(observer.takeRecords());
      observer.disconnect();
    }, { once: true });
  }

  window.NobiI18n = {
    COPY,
    base,
    now,
    apply,
    decideTone,
    light,
    t: (key) => COPY[now.lang][key] ?? COPY[STATIC.lang][key] ?? key,
  };
})();
