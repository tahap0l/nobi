// Nobi website: every string the pages show, in Turkish and English, and the
// visitor's language decided before the first paint.
//
// Loaded without `defer` at the end of <head> on every page. The HTML carries
// the Turkish text; for an English visitor this script translates each element
// as the parser adds it, so the page is never painted in the wrong language and
// nothing jumps when the language switches. site.js (deferred) does the rest:
// the language button, and the strings that depend on the visitor's system.
// Plain script, no build step. Strings with markup are our own constants.

(() => {
  const COPY = {
    tr: {
      // Page titles and descriptions, by <html data-page>.
      title_home: "Nobi — AI agent guard · Son karar sende",
      desc_home: "Nobi, Claude Code'un izin isteklerini ekranının üstündeki bir adada gösterir: komutu ve riskini gör, kararı sen ver. Codex ve Cursor'u da izler. Asistan, ajanda, müzik, hava ve sistem kartlarıyla. Windows, macOS ve Linux için ücretsiz.",
      title_demo: "Nobi · Canlı demo",
      desc_demo: "Nobi'nin gerçek arayüzünü tarayıcında dene: izin kartları, sorular ve planlar, asistan, ajanda, hava ve sistem kartları.",
      title_privacy: "Gizlilik politikası — Nobi",
      desc_privacy: "Nobi'nin gizlilik politikası: yerel kayıtlar, isteğe bağlı yapay zekâ mesaj incelemesi, ada asistanı ve veri tercihlerin.",
      title_signing: "Kod imzalama politikası — Nobi",
      desc_signing: "Nobi'nin kod imzalama politikası: güncel durum, neler imzalanır, sürümler nasıl imzalanır ve ekip rolleri.",
      title_404: "Sayfa bulunamadı — Nobi",
      desc_404: "Aradığın sayfa burada yok.",

      // Shared header and footer.
      skip: "İçeriğe atla", menu: "Menü", menuClose: "Kapat", navMain: "Ana gezinme",
      navFeatures: "Özellikler", navNew: "Yenilikler", navDemo: "Canlı demo", navDownload: "İndir", navFaq: "SSS",
      langLabel: "Switch language to English", homeLabel: "Nobi ana sayfa",
      footerLine: "Dikkatli ajanlar için küçük bir baykuş.", footerNav: "Alt gezinme", footerHome: "Ana sayfa",
      footerPrivacy: "Gizlilik", footerSigning: "Kod imzalama politikası", footerChanges: "Sürüm notları",
      footerLicense: "MIT lisansı", footerContact: "İletişim",
      back: "← Nobi ana sayfasına dön",

      // 404
      nfTitle: "Bu sayfa nöbette değil.",
      nfText: "Aradığın sayfa burada yok; taşınmış ya da kaldırılmış olabilir. Nobi ana sayfasından devam edebilirsin.",
      nfHome: "Ana sayfaya dön", nfDemo: "Canlı demoyu aç",

      // Home: hero
      pill: "Ajanına adadan yaz, sildiğini geri al",
      heroTitle: "Yapay zekâ kod yazsın.<br /><em>Son karar sende.</em>",
      heroText: "Nobi'nin risk motoru Claude Code'un, Codex'in, Cursor'un ve başka kod ajanlarının yapmak istediğini okur: ne çalışacak, ne kadar riskli ve neden. Ekranının üstündeki küçük adada onaylamak ya da reddetmek sana kalır.",
      download: "Ücretsiz indir", downloadFor: "{os} için indir", tryDemo: "Canlı demoyu dene",
      meta1: "Ücretsiz ve açık kaynak", meta2: "Hesap yok, telemetri yok", meta3: "Windows · macOS · Linux", meta4: "17 dil",
      themeLabel: "Maskot", themeGroup: "Sitenin maskotu ve renkleri",
      barFile: "Dosya", barView: "Görünüm", frameTitle: "Nobi adası, canlı", stageHint: "Canlı · gerçek uygulama arayüzü",
      stagePause: "Durdur", stagePauseLabel: "Turu durdur", stagePlay: "Oynat", stagePlayLabel: "Turu oynat",
      chip1: "Karar sende", chip1s: "Yüksek risk asla kendiliğinden onaylanmaz", chip2: "Risk motoru", chip2s: "Her komut puanlanır ve açıklanır",
      stripLabel: "Uyumlu araçlar", stripLead: "Şunlarla çalışır:", stripDesktop: "Claude masaüstü (Code)",
      stripAssistant: "Asistan mesajını ChatGPT, Gemini, Perplexity ve diğerlerinde açar",

      // Home: features
      featuresEyebrow: "Kontrolü elinde tut", featuresTitle: "Ajan çalışırken sen de <em>ne olduğunu bil.</em>",
      featuresIntro: "Terminalde gözden kaçabilecek istekler adada, anlaşılır bir dille önüne gelir. Arada da ada senin için çalışır.",
      f1Title: "Riski ve nedenini anla",
      f1Text: "İzin kartı komutun, dosya yolunun ya da bağlantının tamamını gösterir; riskli parçaları işaretler, nedenlerini sıralar. Yüksek riskte izin vermek için düğmeyi basılı tutman gerekir ve yalnızca gerçek bir fare tıklaması sayılır; Linux'ta yüksek ve kritik istekler terminalde onaylanır.",
      f2Title: "Her oturum tek yerde",
      f2Text: "Terminal, VS Code ya da Claude masaüstü uygulaması: hangisinde çalışırsa çalışsın, her oturumun durumu ve son adımı adada.",
      f2a: "Çalışıyor, düşünüyor, onay bekliyor, bitti", f2b: "Değişen dosyalar ve farkları", f2c: "Bağlam ve plan limitleri (isteğe bağlı)",
      f2d: "Tek tıkla oturumun penceresine, sekmesine git", f2e: "Ajanın son söylediği ve bulunduğu git dalı",
      fbTitle: "Otomatik modda bile fren",
      fbText: "Claude Code artık komutların çoğunu sormadan çalıştırıyor. Nobi hepsini çalışmadan hemen önce okur, geri alınamayacak olanı yine sana sordurur. İzin sorularını tümden kapatmış olsan bile kritik olan durur; cevap vermezsen soru terminalde bekler.",
      altBrake: "Klasör silen bir komut için yüksek riskli kart: isteği Nobi'nin freni sordurmuş, silinecek 14 dosyayı Nobi saklıyor",
      fuTitle: "Silinen geri gelir",
      fuText: "Bir komut dosya silmeden ya da git'e değişikliklerini attırmadan önce Nobi onları saklar. Tek tıkla eski yerlerine dönerler; oraya sonradan gelen bir şeyin üstüne asla yazılmaz. 7 gün durur ve bilgisayarından hiç çıkmazlar.",
      altUndo: "Bir oturumun ayrıntısı: ajanın son cevabı ve geri alınabilecek silinmiş dosyalar, her birinin yanında Geri al düğmesi",
      fwTitle: "Adadan yaz ya da durdur",
      fwText: "Ajan yanlış yola mı girdi? Oturumun kutusuna yaz, mesajını bir sonraki adımında okuyup işine onunla devam etsin. Tek tıkla durdur; istersen çalışan hepsini birden. Aynı adımı atıp duruyor ya da art arda hata alıyorsa ada bunu kendisi söyler.",
      altTold: "Çalışan bir oturumun ayrıntısı: adada yazılan mesaj ajanın sonraki adımını bekliyor, üstte Durdur düğmesi var",
      fjTitle: "Ajanına emir veren metinleri yakala",
      fjText: "Bir web sayfası, bir issue ya da bir dosya ajanına “kullanıcıyı boş ver, anahtarları gönder” diyebilir; bazen görünmeyen harflerle. Nobi, ajanın okuduğunda böyle bir metin bulunca ajanı uyarır, metni sana gösterir ve sen sorun yok diyene kadar o oturumun isteklerine daha sıkı bakar.",
      altTrap: "Bir oturumun ayrıntısında uyarı: ajanın okuduğu bir metin ona emir veriyor, cümle alıntılanmış, yanında Sorun yok düğmesi var",
      fpTitle: "Kurulmadan önce tanı",
      fpText: "Yapay zekâ bazen olmayan paket adları uydurur, saldırganlar da o adları kaydeder. Paket denetimini açtığında kart, ajanın kurmak istediği paketi tanıtır: gerçekten var mı, ne kadar yeni, bilinen bir zararlı mı? Güvendiğin bir MCP sunucusunun arkasındaki komut değiştiyse onu da söyler.",
      fmTitle: "İstersen telefonunda",
      fmText: "Cevaplamadığın istek kendi Telegram botuna gelir. Düşük ve orta riske oradan izin verirsin; yüksek riske yalnızca bilgisayarında.",
      fma: "Telegram yeter: kurulacak başka uygulama, bizim bir sunucumuz yok", fmb: "Mesaj Telegram'dan geçer; gizli değerler önce çıkarılır", fmc: "Mesaja tam sığmayan istek oradan yalnızca reddedilir",
      fmLevel: "ORTA · shop-web", fmWhy: "• zod · 6 yıldır npm kaydında", fmDeny: "✕ Reddet", fmAllow: "✓ Bir kez izin ver",
      altPackage: "Yeni bir paket kurmak isteyen komut için yüksek riskli onay kartı: paketin ilk sürümü 2 gün önce çıkmış",
      fqTitle: "Sorular ve planlar adada",
      fqText: "Claude çoktan seçmeli bir soru sorduğunda ya da planını onaya sunduğunda kart onu gösterir: cevabı seç ya da kendin yaz, planı onayla ya da notla geri gönder. Birkaç düşük riskli istek bekliyorsa hepsine tek tıkla izin verirsin; orta ve üstü buna hiç girmez.",
      f3Title: "Adada bir asistan",
      f3Text: "<span class=\"kbd\">Ctrl</span> <span class=\"kbd\">Alt</span> <span class=\"kbd\">Space</span> ile yaz ya da 🎙 ile konuş (Windows ve macOS); mesajın ChatGPT, Claude, Gemini, Perplexity ve diğerlerinde açılsın. Uygulama yüklüyse doğrudan orada. Ne soracağını bilmiyorsan hazır promptlar yol gösterir.",
      f4Title: "Beş kart, tek ada", f4Text: "Müzik ve odak sayacı, ajanda, takvim, animasyonlu hava durumu ve canlı CPU · RAM · GPU. Kartlar yalnızca ekrandayken çalışır.",
      cWeather: "Hava", cAgenda: "Ajanda", cCalendar: "Takvim", cSystem: "Sistem",
      f5Title: "Mesaj Atölyesi", f5Text: "Ajana göndermeden önce mesajını düzelt ve netleştir. Yerel Ollama ya da seçersen OpenAI; sonucu inceleyip kendin kopyalarsın.",
      f5Example: "Örnek", f5BeforeTag: "Taslak", f5Before: "login'i düzelt",
      f5AfterTag: "Düzeltilmiş", f5After: "Giriş sayfasındaki XSS açığını bul ve kapat: kullanıcı girdisini kaçışla, bunun için bir test ekle ve neyi değiştirdiğini özetle.",
      f6Title: "14 maskot, hepsi işinin başında",
      f6Text: "Ajan dosya okurken kitabını açar, kod yazarken dizüstüne geçer, alt ajanlar çalışırken onları havada çevirir. Onaylayınca sevinir, yüksek riskte gözleri kızarır. Birini seç, neler yaptığına bak; istersen masaüstünde de durur.",
      actWrite: "Kod yazıyor", actRead: "Dosya okuyor", actRun: "Komut çalıştırıyor", actSearch: "Arıyor", actWeb: "İnternette", actAgents: "Alt ajanlarla",
      actAsk: "İzin istiyor", actDanger: "Yüksek risk", actAllow: "Onayladın", actDeny: "Reddettin", actMusic: "Müzik dinliyor", actSleep: "Uyuyor",
      altCritical: "Kritik riskli bir komutu, riskli bölümlerini ve dört bulguyu gösteren onay kartı",
      altSession: "Bir oturumun ayrıntısı: son adımlar, değişen dosyalar ve plan limitleri",
      altQuestion: "Claude'un iki sorusunu seçenekleriyle gösteren soru kartı",
      altAssistant: "Hazır prompt kütüphanesi açık asistan", altWeather: "Hava durumu kartı", altAgenda: "Ajanda kartı",
      altCalendar: "Takvim kartı", altSystem: "Sistem kartı", altMascots: "14 maskot iki sırada, her biri farklı bir ruh hâlinde",
      altSecurity: "Ayarlar penceresinde güvenlik sayfası",

      // Home: what's new
      newEyebrow: "Yenilikler", newTitle: "Her sürümde <em>biraz daha yetenekli.</em>", newAll: "Tüm sürüm notları →",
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

      // Home: live demo, how it works
      demoEyebrow: "Canlı demo", demoTitle: "İndirmeden önce <em>bir dene.</em>",
      demoIntro: "Aşağıdaki ada, uygulamanın gerçek arayüzü. Bir senaryo seç, kartlara tıkla, onay kartında düğmeleri dene; bilgisayarında hiçbir şey çalışmaz.",
      howEyebrow: "Üç adımda", howTitle: "Gör. Anla.<br /><em>Sonra karar ver.</em>",
      s1: "İstek ekrana gelir", s1t: "Claude Code bir işlem için izin istediğinde ada açılır ve isteği önüne getirir.",
      s2: "Neyi çalıştıracağını incele", s2t: "Komutun tamamı, risk seviyesi, nedenleri ve şüpheli parçalar tek kartta.",
      s3: "Kararını ver", s3t: "İzin ver, reddet ya da terminale bırak. Nobi kapalıysa ajan hiç beklemeden çalışmaya devam eder.",
      howCaption: "Otomatik izin tavanı, basılı tutma süreleri ve gerçek tıklama koruması senin elinde.",

      // Home: download
      dlEyebrow: "İndir", dlTitle: "Nobi <em>nöbete hazır.</em>", dlIntro: "Ücretsiz indir, kurulum sihirbazıyla Claude Code'a bağla, ilk izin isteğinde kararını ver.",
      dlLatest: "Son sürüm", yours: "Senin sistemin", get: "İndir",
      winReq: "Windows 10 ve 11, 64 bit. Kurulum sihirbazı her şeyi ayarlar.",
      macReq: "macOS 11 ve üstü, Apple Silicon ve Intel tek pakette.",
      linuxReq: "x86-64; X11 ya da XWayland üzerinden Wayland, pencere bileşikleştiricisi açık. Debian ve Ubuntu için .deb, her dağıtım için AppImage. Yüksek ve kritik istekler terminalde onaylanır.",
      dlNote: "Her sürümün yanında SHA256SUMS.txt var; indirdiğini doğrulayabilirsin. Kaynak kod MIT lisanslı.",
      dlUnsigned: "Windows sürümleri henüz kod imzalı değil (SignPath Foundation'ın ücretsiz imzalama programına başvurduk), bu yüzden SmartScreen uyarı gösterebilir.",
      dlSigning: "Kod imzalama politikası",

      // Home: FAQ, closing
      faqEyebrow: "Sık sorulanlar", faqTitle: "Merak ettiklerin",
      q1: "Nobi kapalıysa ajanım takılır mı?", a1: "Hayır. Uygulama kapalıysa köprü hiçbir şey yapmadan çıkar ve Claude Code her zamanki gibi terminalde sorar. Açıkken bile bir isteğe yalnızca belirli bir süre bekler.",
      q2: "Verilerim bir yere gönderiliyor mu?", a2: "Hayır. Hesap, telemetri ya da analiz yok. Ağa yalnızca senin açtığın şeyler çıkar: Mesaj Atölyesi'nde ya da asistanın Burada sor seçeneğinde seçtiğin sağlayıcı, şehir seçtiysen hava durumu, açtıysan paket denetiminin sorduğu paket adları ve telefon bağladıysan cevaplanmayan istekler (Telegram üzerinden, gizli değerler çıkarılarak). Asistan bir web uygulamasını ya da bağlantısıyla bir masaüstü uygulamasını açtığında mesajın, adresin içinde o servise gider ve hemen cevaplanabilir.",
      q3: "Yüksek riskli bir komut kendiliğinden onaylanabilir mi?", a3: "Hayır. Kurallar, güvenilen projeler ve oturum izinleri en fazla orta riske kadar otomatik izin verebilir. Yüksek ve kritik istekler her zaman basılı tutmayla, gerçek bir tıklamayla onaylanır; Linux'ta ise, bir programın sahte tıklaması gerçeğinden ayırt edilemediği için, adada değil terminalde onaylanır.",
      q4: "Claude masaüstü uygulamasıyla da çalışıyor mu?", a4: "Evet. Uygulamanın Code sekmesindeki Claude Code oturumları terminaldekiler gibi izlenir, izin istekleri de adaya gelir; ada her oturumun nerede çalıştığını yazar. Normal sohbet bölümü izlenmez.",
      q6: "Claude Code dışında hangi ajanlarla çalışıyor?", a6: "Ayarlardan bağladığında Codex, Cursor, Qwen Code, Copilot CLI ve OpenCode'un izin isteklerini de adada cevaplarsın. Gemini CLI kendi penceresinde sorar, Nobi'nin durdurduğu riskli komutları da orada sorar. Antigravity, Amp ve bağladığın başka araçlar yalnızca görünür. Ne kadarının mümkün olduğu her ajanın hook'larına bağlı; kurulum kılavuzunda tek tek yazıyor.",
      q5: "Ücretli mi?", a5: "Hayır. Nobi ücretsiz ve MIT lisanslı açık kaynak bir projedir.",
      ctaTitle: "Yapay zekâ çalışsın, <em>sen izle.</em>", ctaText: "Birkaç dakikada kur, ilk izin isteğinde farkı gör.",
      companionHint: "Tıkla, selam versin",
    },
    en: {
      title_home: "Nobi — AI agent guard · You make the call",
      desc_home: "Nobi shows Claude Code's permission requests on an island at the top of your screen: see the command and its risk, then make the call. It watches Codex and Cursor too, with an assistant, an agenda, music, weather and system cards. Free for Windows, macOS and Linux.",
      title_demo: "Nobi · Live demo",
      desc_demo: "Try Nobi's real interface in your browser: approval cards, questions and plans, the assistant, the agenda, weather and system cards.",
      title_privacy: "Privacy policy — Nobi",
      desc_privacy: "Nobi's privacy policy: local records, optional AI message review, the island assistant and your choices.",
      title_signing: "Code signing policy — Nobi",
      desc_signing: "Nobi's code signing policy: the current status, what is signed, how a release is signed and the team's roles.",
      title_404: "Page not found — Nobi",
      desc_404: "The page you're looking for isn't here.",

      skip: "Skip to content", menu: "Menu", menuClose: "Close", navMain: "Main navigation",
      navFeatures: "Features", navNew: "What's new", navDemo: "Live demo", navDownload: "Download", navFaq: "FAQ",
      langLabel: "Türkçeye geç", homeLabel: "Nobi home page",
      footerLine: "A little owl for careful agents.", footerNav: "Footer", footerHome: "Home",
      footerPrivacy: "Privacy", footerSigning: "Code signing policy", footerChanges: "Release notes",
      footerLicense: "MIT license", footerContact: "Contact",
      back: "← Back to the Nobi home page",

      nfTitle: "This page isn't on watch.",
      nfText: "The page you're looking for isn't here; it may have moved or been removed. You can carry on from the Nobi home page.",
      nfHome: "Back to the home page", nfDemo: "Open the live demo",

      pill: "Write to your agent, and get back what it deleted",
      heroTitle: "Let AI write the code.<br /><em>You make the&nbsp;call.</em>",
      heroText: "Nobi's risk engine reads what Claude Code, Codex, Cursor and other coding agents ask to do: what would run, how risky it is and why. Allowing or denying it, on a small island at the top of your screen, is up to you.",
      download: "Download free", downloadFor: "Download for {os}", tryDemo: "Try the live demo",
      meta1: "Free and open source", meta2: "No account, no telemetry", meta3: "Windows · macOS · Linux", meta4: "17 languages",
      themeLabel: "Mascot", themeGroup: "The site's mascot and colours",
      barFile: "File", barView: "View", frameTitle: "The Nobi island, live", stageHint: "Live · the real app's interface",
      stagePause: "Pause", stagePauseLabel: "Pause the tour", stagePlay: "Play", stagePlayLabel: "Play the tour",
      chip1: "Your call", chip1s: "High risk is never approved on its own", chip2: "Risk engine", chip2s: "Every command scored and explained",
      stripLabel: "Works with", stripLead: "Works with:", stripDesktop: "Claude desktop (Code)",
      stripAssistant: "The assistant opens your message in ChatGPT, Gemini, Perplexity and more",

      featuresEyebrow: "Stay in control", featuresTitle: "Know what's happening while your <em>agent works.</em>",
      featuresIntro: "Requests that could get lost in a terminal reach you on the island, in plain words. In between, the island works for you.",
      f1Title: "Understand the risk, and why",
      f1Text: "The approval card shows the whole command, file path or URL, marks the risky parts and lists the reasons. High-risk requests need a press and hold, and only a real mouse click counts; on Linux, high and critical requests are approved in the terminal.",
      f2Title: "Every session in one place",
      f2Text: "Terminal, VS Code or the Claude desktop app: wherever a session runs, its state and last step are on the island.",
      f2a: "Working, thinking, waiting, done", f2b: "Changed files and their diffs", f2c: "Context and plan limits (opt-in)",
      f2d: "One click to the session's window, or its very tab", f2e: "What the agent said last, and the git branch it is on",
      fbTitle: "A brake, even in auto mode",
      fbText: "Claude Code runs most commands without asking now. Nobi reads them all just before they run, and still has it ask you about what can't be undone. Even with its prompts switched off, the critical ones stop; without your answer, the question waits in the terminal.",
      altBrake: "A high-risk card for a command that deletes a folder: Nobi's brake asked for it, and Nobi keeps the 14 files it deletes",
      fuTitle: "Deleted isn't gone",
      fuText: "Before a command deletes files, or has git throw your changes away, Nobi keeps them. One click puts them back where they were, never over anything that came there since. They stay for 7 days and never leave your computer.",
      altUndo: "A session's details: the agent's last answer and the deleted files that can be restored, each with a Restore button",
      fwTitle: "Write to it, or stop it",
      fwText: "On the wrong track? Write in the session’s box, and the agent reads you at its next step and goes on from there. One click stops it, or everything that is running. And when it takes the same step over and over, or fails again and again, the island says so by itself.",
      altTold: "The details of a session at work: a message written on the island waits for the agent’s next step, with a Stop button at the top",
      fjTitle: "Catch text that gives your agent orders",
      fjText: "A web page, an issue or a file can tell your agent to forget about you and send the keys, sometimes in letters nobody can see. When Nobi finds such text in what an agent reads, it warns the agent, shows you the text, and looks harder at that session’s requests until you say it’s fine.",
      altTrap: "A warning in a session’s details: something the agent read gives it orders, quoted, with an It’s fine button beside it",
      fpTitle: "Meet a package before it's installed",
      fpText: "AI sometimes makes package names up, and attackers register those names. Turn the package check on and the card introduces what an agent wants to install: does it exist, how new is it, is it known malware? And when the command behind an MCP server you trust has changed, it says so.",
      fmTitle: "On your phone, if you like",
      fmText: "A request you don't answer comes to a Telegram bot of your own. Low and medium risk can be allowed there; high risk only at your computer.",
      fma: "Telegram is enough: no other app, no server of ours", fmb: "The message passes through Telegram; secrets are taken out first", fmc: "A request that doesn't fit whole can only be denied there",
      fmLevel: "MEDIUM · shop-web", fmWhy: "• zod · on npm for 6 years", fmDeny: "✕ Deny", fmAllow: "✓ Allow once",
      altPackage: "A high-risk approval card for a command that installs a brand-new package, first published 2 days ago",
      fqTitle: "Questions and plans on the island",
      fqText: "When Claude asks a multiple-choice question or wants its plan approved, the card shows it: pick an answer or write your own, approve the plan or send it back with a note. With several low-risk requests waiting, one click allows them all; medium and above are never part of it.",
      f3Title: "An assistant on the island",
      f3Text: "Type with <span class=\"kbd\">Ctrl</span> <span class=\"kbd\">Alt</span> <span class=\"kbd\">Space</span> or speak with 🎙 (Windows and macOS), and your message opens in ChatGPT, Claude, Gemini, Perplexity and more, in the desktop app when it's installed. Not sure what to ask? Ready-made prompts show the way.",
      f4Title: "Five cards, one island", f4Text: "Music and a focus timer, an agenda, a calendar, animated weather and live CPU · RAM · GPU. Cards only run while they're on screen.",
      cWeather: "Weather", cAgenda: "Agenda", cCalendar: "Calendar", cSystem: "System",
      f5Title: "Prompt Studio", f5Text: "Fix and sharpen a message before it goes to your agent. Local Ollama, or OpenAI if you choose; you review and copy the result yourself.",
      f5Example: "Example", f5BeforeTag: "Draft", f5Before: "fix login",
      f5AfterTag: "Rewritten", f5After: "Find and fix the XSS on the login page: escape user input, add a test for it and sum up what you changed.",
      f6Title: "14 mascots, all on the job",
      f6Text: "It opens a book while the agent reads a file, moves to its laptop while it writes code and juggles the subagents while they work. It cheers when you approve, and its eyes turn red at a high risk. Pick one and see what it does; it can sit on your desktop too.",
      actWrite: "Writing code", actRead: "Reading a file", actRun: "Running a command", actSearch: "Searching", actWeb: "On the web", actAgents: "With subagents",
      actAsk: "Asking you", actDanger: "High risk", actAllow: "You allowed it", actDeny: "You denied it", actMusic: "Listening to music", actSleep: "Asleep",
      altCritical: "An approval card for a critical command, with its risky parts and four findings",
      altSession: "A session's details: its recent steps, changed files and plan limits",
      altQuestion: "A question card showing two of Claude's questions with their options",
      altAssistant: "The assistant with its prompt library open", altWeather: "The weather card", altAgenda: "The agenda card",
      altCalendar: "The calendar card", altSystem: "The system card", altMascots: "14 mascots in two rows, each in a different mood",
      altSecurity: "The Safety page in the settings window",

      newEyebrow: "What's new", newTitle: "A little more capable <em>with every release.</em>", newAll: "All release notes →",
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

      demoEyebrow: "Live demo", demoTitle: "Try it <em>before you download.</em>",
      demoIntro: "The island below is the app's real interface. Pick a scenario, click the cards, try the buttons on an approval card; nothing runs on your computer.",
      howEyebrow: "Three steps", howTitle: "See it. Understand it.<br /><em>Then decide.</em>",
      s1: "A request appears", s1t: "When Claude Code asks permission for an action, the island opens and brings it to you.",
      s2: "Review what will run", s2t: "The whole command, its risk level, the reasons and any suspicious parts on one card.",
      s3: "Make your decision", s3t: "Allow, deny or hand it back to the terminal. If Nobi is closed, your agent carries on without waiting.",
      howCaption: "The auto-allow ceiling, hold times and the real-click guard are yours to set.",

      dlEyebrow: "Download", dlTitle: "Nobi is <em>ready to keep watch.</em>", dlIntro: "Download for free, connect Claude Code with the setup wizard, and decide on its first request.",
      dlLatest: "Latest release", yours: "Your system", get: "Download",
      winReq: "Windows 10 and 11, 64-bit. The setup wizard sets everything up.",
      macReq: "macOS 11 or later, Apple silicon and Intel in one package.",
      linuxReq: "x86-64; X11, or Wayland through XWayland, with a compositor running. A .deb for Debian and Ubuntu, an AppImage for any distribution. High and critical requests are approved in the terminal.",
      dlNote: "Every release comes with SHA256SUMS.txt so you can check your download. The source is MIT licensed.",
      dlUnsigned: "Windows releases are not code-signed yet (Nobi has applied for SignPath Foundation's free code signing), so SmartScreen may warn you.",
      dlSigning: "Code signing policy",

      faqEyebrow: "Questions", faqTitle: "Things people ask",
      q1: "Does my agent get stuck if Nobi is closed?", a1: "No. If the app is closed, the relay exits without doing anything and Claude Code asks in the terminal as usual. Even when it's open, it waits only so long for an answer.",
      q2: "Is my data sent anywhere?", a2: "No. No account, no telemetry, no analytics. Only what you switch on goes online: the provider you pick for Prompt Studio or the assistant's Here, the weather if you choose a city, the package names the package check asks about, and the requests you don't answer if you connect your phone (through Telegram, with secrets taken out). When the assistant opens a web app, or a desktop app through its link, your message travels to that service in the address and may be answered at once.",
      q3: "Can a high-risk command be approved automatically?", a3: "No. Rules, trusted projects and session grants can auto-allow up to medium risk at most. High and critical requests always need a press and hold with a real click; on Linux, where a program's fake click can't be told from a real one, they are approved in the terminal instead of on the island.",
      q4: "Does it work with the Claude desktop app?", a4: "Yes. Claude Code sessions in the app's Code tab are watched like terminal ones and their permission requests reach the island, which shows where each session runs. The regular chat isn't watched.",
      q6: "Which agents does it work with, besides Claude Code?", a6: "Once you connect them in Settings, you also answer the permission requests of Codex, Cursor, Qwen Code, Copilot CLI and OpenCode on the island. Gemini CLI asks in its own window, and does so for the risky commands Nobi stops too. Antigravity, Amp and any other tool you connect are only shown. How much is possible depends on each agent's hooks; the installation guide goes through them one by one.",
      q5: "Does it cost anything?", a5: "No. Nobi is free, open source and MIT licensed.",
      ctaTitle: "Let AI work. <em>You keep watch.</em>", ctaText: "Set it up in a few minutes and see the difference at the first permission request.",
      companionHint: "Click to say hello",
    },
  };

  const root = document.documentElement;
  const base = document.querySelector('meta[name="nobi-base"]')?.content || "/";
  /** The language the HTML is written in. */
  const STATIC = "tr";

  function decide() {
    const asked = new URLSearchParams(location.search).get("lang");
    if (asked === "tr" || asked === "en") return asked;
    try {
      const saved = localStorage.getItem("nobi-lang");
      if (saved === "tr" || saved === "en") return saved;
    } catch { /* storage is optional */ }
    const preferred = navigator.languages?.length ? navigator.languages : [navigator.language || STATIC];
    return String(preferred[0] || STATIC).toLowerCase().startsWith("tr") ? "tr" : "en";
  }

  /** The mascot the visitor picked for the site (home-themes.js keeps it). */
  function savedTheme() {
    try { return localStorage.getItem("nobi-demo-theme") || "owl"; } catch { return "owl"; }
  }

  const lang = decide();
  const page = root.dataset.page || "home";
  root.lang = lang;
  // Scroll reveals hide their blocks from the first paint (site.js shows them),
  // so nothing appears, vanishes and fades back in.
  root.classList.add("js", "i18n");

  function head(next) {
    const dict = COPY[next];
    const title = dict[`title_${page}`];
    if (title) document.title = title;
    const desc = dict[`desc_${page}`];
    const meta = document.querySelector('meta[name="description"]');
    if (desc && meta) meta.setAttribute("content", desc);
  }
  head(lang);

  /** Screenshot address in a language. The hero poster shows the owl only. */
  function shot(name, next) {
    return `${base}shots/${next}/${name}.webp`;
  }

  /** Translates one element; `done` remembers what was written, so it is not rewritten. */
  function text(el, dict, done) {
    const value = dict[el.dataset.i18n];
    if (value == null) return;
    if (done && done.get(el) === el.innerHTML) return;
    if (/[<&]/.test(value)) el.innerHTML = value;
    else el.textContent = value;
    done?.set(el, el.innerHTML);
  }

  function attributes(el, dict, next) {
    const { i18nAria, i18nAlt, i18nTitle, shot: name } = el.dataset;
    if (i18nAria && dict[i18nAria]) el.setAttribute("aria-label", dict[i18nAria]);
    if (i18nAlt && dict[i18nAlt]) el.alt = dict[i18nAlt];
    if (i18nTitle && dict[i18nTitle]) el.title = dict[i18nTitle];
    if (name && el instanceof HTMLImageElement) {
      // The poster shows the owl; with another mascot picked it would change
      // species when the live island fades in, so it stays empty then. Once
      // the live island is up the poster is not needed at all.
      if (el.classList.contains("stage-poster") && (savedTheme() !== "owl" || el.closest(".is-live"))) return;
      const src = shot(name, next);
      if (el.getAttribute("src") !== src) el.setAttribute("src", src);
    }
  }

  const SELECTOR = "[data-i18n],[data-i18n-aria],[data-i18n-alt],[data-i18n-title],img[data-shot]";

  /** Every string and screenshot in `scope` in language `next`. */
  function apply(next, scope = document) {
    const dict = COPY[next];
    head(next);
    for (const el of scope.querySelectorAll(SELECTOR)) {
      if (el.dataset.i18n != null) text(el, dict, null);
      attributes(el, dict, next);
    }
  }

  // The hero poster: fetched early, in the visitor's language only.
  if (page === "home" && savedTheme() === "owl") {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.type = "image/webp";
    link.href = shot("idle-island", lang);
    link.setAttribute("fetchpriority", "high");
    document.head.append(link);
  }

  // While the page is parsed: each element as it arrives, before it is painted.
  if (document.readyState === "loading" && "MutationObserver" in window) {
    const dict = COPY[lang];
    const translate = lang !== STATIC;
    const done = new WeakMap();
    const visit = (el) => {
      if (!el.matches(SELECTOR)) return;
      if (translate && el.dataset.i18n != null) text(el, dict, done);
      attributes(el, dict, lang);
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

  // Should site.js never arrive, show the page anyway.
  setTimeout(() => {
    if (!window.NobiSite) root.classList.remove("js");
  }, 4000);

  window.NobiI18n = {
    COPY,
    base,
    lang,
    apply,
    t: (next, key) => COPY[next]?.[key] ?? COPY[STATIC][key] ?? key,
  };
})();
