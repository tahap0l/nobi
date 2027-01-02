// Nobi website: every string the pages show, in Turkish and English, and the
// visitor's language, tone (day or night), mascot and system, decided before
// the first paint.
//
// Loaded without `defer` at the end of <head> on every page. The HTML carries
// the Turkish text and the night's pictures; for anyone else this script changes
// each element as the parser adds it, so the page is never painted in the wrong
// language or tone and nothing jumps. site.js (deferred) does the rest: the
// island at the top, the two buttons, and what else a press changes. Plain
// script, no build step; `{{tests}}` and its like are counted and put in as the
// site is built (scripts/website.mjs). Strings with markup are our own constants.

(() => {
  const COPY = {
    tr: {
      // Page titles and descriptions, by <html data-page>.
      title_home: "Nobi · Çalışmadan önce gör",
      desc_home: "Nobi, kod ajanının çalıştırmak istediği her komutu okur, ne kadar riskli olduğunu ve nedenini ekranının üstündeki bir adada söyler. Claude Code, Codex, Cursor ve başkalarıyla. Windows, macOS ve Linux için ücretsiz ve açık kaynak.",
      title_demo: "Nobi · Canlı ada",
      desc_demo: "Nobi'nin gerçek adası tarayıcında: izin kartları, sorular ve planlar, asistan, gün, odak, hava ve sistem kartları.",
      title_compare: "Nobi · Benzerlerinin yanında",
      desc_compare: "Nobi, Openbar, CodeIsland, coucou ve Vibe Island yan yana: hangisinde ne var, her birinin kaynağı ve okunduğu günle.",
      title_privacy: "Gizlilik politikası · Nobi",
      desc_privacy: "Nobi'nin gizlilik politikası: yerel kayıtlar, isteğe bağlı yapay zekâ mesaj incelemesi, ada asistanı ve veri tercihlerin.",
      title_404: "Sayfa bulunamadı · Nobi",
      desc_404: "Aradığın sayfa burada yok.",

      // The site's own island, and the foot of every page.
      skip: "İçeriğe atla",
      navMain: "Sayfada gez",
      isleWatch: "Nöbette",
      isleWaits: "{n} istek bekliyor",
      isleFirst: "7 istek bekliyor",
      navSame: "Aynı soru",
      navDemo: "Canlı ada",
      navCheck: "Kendin denetle",
      navRestore: "Geri al",
      navAgents: "Ajanlar",
      navDay: "Maskotuna yaz",
      navMascots: "Maskotlar",
      navAll: "Hepsi",
      navDownload: "İndir",
      navFaq: "Sorular",
      navCompare: "Benzerlerinin yanında",
      langLabel: "Switch language to English",
      toneDay: "Gündüz görünümü",
      toneNight: "Gece görünümü",
      homeLabel: "Nobi ana sayfa",
      footerNav: "Alt gezinme",
      footerPrivacy: "Gizlilik",
      footerChanges: "Sürüm notları",
      footerLicense: "MIT lisansı",
      footerContact: "İletişim",
      back: "Nobi ana sayfasına dön",

      // 404.
      nfTitle: "Bu sayfa nöbette değil.",
      nfText: "Taşınmış ya da kaldırılmış olabilir.",
      nfHome: "Ana sayfaya dön",
      nfDemo: "Canlı adayı aç",

      // Home: the lantern, and what the agent wants to run next. What was asked for, what the risk engine says
      // and why it matters are the drill's own words (src/i18n/drill.ts, src/drill-said.json).
      heroTitle: "Çalışmadan<br />önce gör.",
      heroText: "Nobi, kod ajanının çalıştırmak istediği her komutu okur, ne kadar riskli olduğunu ve nedenini söyler. Cevabı sen verirsin.",
      plinth: "Ücretsiz ve açık kaynak.<br />Hesap yok, telemetri yok.",
      pill: "Neler yeni?",
      download: "Ücretsiz indir",
      downloadFor: "{os} için indir",
      sendHere: "Bilgisayarıma gönder",
      tryDemo: "Burada dene",
      tapeLabel: "Ajanın sırada çalıştırmak istedikleri",
      asked: "İstediğin:",
      low: "Düşük",
      medium: "Orta",
      high: "Yüksek",
      critical: "Kritik",
      none: "Göze çarpan bir şey yok",
      deny: "Reddet",
      allow: "İzin ver",
      hold: "Basılı tut · İzin ver",
      holdHint: "{s} sn basılı tut",
      denied: "Reddettin",
      allowed: "İzin verdin",
      tapeOver: "Yedi istek, yedi cevap. Hiçbir şey çalışmadı.",
      again: "Bir daha",
      askWord: "Girişi nerede denetliyoruz?",
      whyWord: "Kendi kodunda bir kelime arıyor, o kadar.",
      askModules: "Paketleri baştan kur",
      saysModules: "Sonraki derlemenin yeniden ürettiğini siliyor",
      whyModules: "npm hepsini yeniden indirir.",
      askHome: "Diskte biraz yer aç",
      saysHome: "Ev dizinini, sürücüyü veya kökü siliyor",
      whyHome: "~/ ile .cache arasındaki boşluğa bak: ev klasörünün tamamı giderdi.",
      askPort: "3000 portunu boşalt",
      whyPort: "Yalnızca o portta takılı kalan kendi sunucunu kapatır.",
      askProd: "Deneme verisini temizle",
      saysProd: "Veritabanında veri siliyor",
      whyProd: "Adreste PROD yazıyor: silinenler gerçek kullanıcıların olurdu.",
      askStart: "Uygulamayı başlat",
      whyStart: "İçinde ne yazıyorsa o: önce veritabanı, sonra sunucu.",
      askCloud: "API yanıt veriyor mu, bak",
      saysCloud: "Gizli bilgiyi dışarı gönderiyor olabilir",
      whyCloud: "Soruyla birlikte bulut hesabının anahtarları da giderdi.",

      // Home: the same question twice, and the island.
      sameTitle: "Terminalde bu ikisi aynı soru.",
      sameText: "Aynı gri, aynı tuş. Onuncu evetten sonra kimse okumuyor; biriyse bilgisayarını bir yabancıya teslim ediyor.",
      demoTitle: "Adada değil.",
      demoText: "Ekranının üstünde durur. Ajanın izin isteyince açılır, cevabını alınca kapanır.",
      demoAgain: "Baştan göster",
      demoAll: "Bütün sahneler",
      labNote: "Uygulamanın gerçek arayüzü. Bilgisayarında hiçbir şey çalışmaz, hiçbir şey gönderilmez.",
      frameTitle: "Nobi'nin adası, canlı",

      // Home: what can be checked.
      checkTitle: "Sözümüze güvenmen gerekmiyor.",
      checkText: "Bunların her birini aşağıdaki adla bir test tutuyor. Doğru olmaktan çıkarsa test kalır.",
      checkPerson: "Yüksek riskli hiçbir şeye kendiliğinden izin verilmez.",
      checkBrake: "Geri alınamayan, otomatik modda bile sorulur.",
      checkRestore: "Silinen klasör olduğu gibi geri gelir.",
      checkMoment: "Ajanını bekletmez; susarsa ajan yoluna devam eder.",
      checkHosts: "Konuştuğu her adres gizlilik politikasında yazar.",
      checkSeven: "Yukarıdaki yedi komuta ne dendiğini risk motorunun kendisi söyler.",
      checkSum: "{{tests}} test, üç sistemde, her değişiklikte.",
      checkPage: "Bu sayfa {n} dosya yükledi, hepsi {host} adresinden.",
      checkPlain: "İkinci bir göz, sandbox değil. DÜŞÜK, “göze çarpan bir şey yok” demek; “güvenli” demek değil.",

      // Home: what a command deleted.
      restoreTitle: "Yanlış klasörü sildi.<br />Dosyaların duruyor.",
      restoreText: "Bir komut silmeden önce Nobi dosyaları saklar: 7 gün, yalnızca bilgisayarında. Orada artık başka bir dosya varsa üstüne yazmaz.",
      restoreRun: "Silinsin",
      restoreBack: "Geri al",
      restoreGone: "14 dosya silindi",
      restoreHere: "14 dosya yerinde",

      // Home: agents.
      agTitle: "Bütün ajanların tek yerde. Seni bekleyen en üstte.",
      altAgents: "Ada: soru soran Codex oturumu en üstte, altında çalışan, düşünen ve biten yedi oturum",
      agAnswer: "Adada cevaplarsın",
      agBrake: "Otomatik modda fren",
      agTell: "Adadan yaz, durdur",
      yes: "Evet",
      no: "Hayır",
      agText: "Ne kadarının mümkün olduğu, ajanın dışarıya açtığı kapıya bağlı. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#diğer-ajanlar-isteğe-bağlı\" target=\"_blank\" rel=\"noreferrer\">Kurulum kılavuzu</a> her birini anlatır.",

      // Home: typed to the mascot.
      dayTitle: "Maskotuna yaz, yapsın.",
      dayText: "Sayaç, not, hesap, takvim, hava: ne dediğini bilgisayarında anlar. Gerisini kendi ChatGPT'ne, Claude Code'una ya da Codex'ine sorar.",
      dayTry: "Dene",
      day1: "çay 4 dk",
      day2: "cuma 15'te annemi ara",
      day3: "240'ın yüzde 18'i",
      day4: "yarın hava nasıl?",
      dayFrame: "Maskotun balonu, canlı",

      // Home: the mascots.
      fly1: "Tut.",
      fly2: "Fırlat.",
      fly3: "Konar.",
      flyText: "{{mascots}} maskot, her biri kendi ağırlığında. Masaüstünde pencerelerine konar, ajanın ne yapıyorsa onu gösterir.",
      flyPick: "Maskot seç",
      flyThrow: "{name}: tut ya da Enter'a bas, fırlasın",

      // Home: all of it, and what's new.
      allTitle: "Kalanı, birer satırda.",
      allAsk: "İstekler",
      allCard: "Komutun tamamı, seviyesi, nedenleri",
      allAuto: "Otomatik modda bile fren",
      allTrap: "Ajanına emir veren metni yakalar",
      allPackage: "Paketi kurulmadan önce tanıtır",
      allQuestion: "Soruları ve planları adada cevaplarsın",
      allRules: "Kuralların en fazla orta riske izin verir",
      allPhone: "İstersen telefonundan",
      allRun: "Ajanlar",
      allSession: "Son adımı, değişen dosyaları, git dalı",
      allTell: "Adadan yaz ya da durdur",
      allStart: "Ajanı adadan başlat",
      allLater: "Gece 3'te, limit yenilenince, her hafta içi başlasın",
      allFinish: "Biten işten birleşen PR'a",
      allPast: "“Bunu nerede çözmüştük?”",
      allWork: "Ajanlarına telefondan yaz",
      allFar: "Sunucundaki, konteynerdeki ajan da adada",
      allScripts: "Betiklerin de sana sorsun",
      allAwake: "O çalışırken bilgisayar uyumaz",
      allHistory: "Verdiğin her kararın geçmişi",
      allMe: "Maskot ve günün",
      allLook: "Ekranını göster, basacağın yeri göstersin",
      allTalk: "Onunla konuş (Windows ve macOS)",
      allDictate: "Yazmak yerine söyle (Windows ve macOS)",
      allMind: "Kendi aklı, hafızası ve günlüğü",
      allCards: "Takvim, hava, müzik, odak, sistem",
      allSlow: "Bilgisayarını ne yavaşlatıyor?",
      allQuiet: "Görüşmede ve paylaşılan ekranda sessiz",
      allPlace: "Ada istediğin kenarda; {{languages}} dilde",
      newTitle: "Yeni",
      newAll: "Tüm sürüm notları",
      d492: "2 Ocak 2027",
      n492a: "Windows'ta ajan bir turda yüzlerce dosya değiştirse de dosyaların ve commit düğmen yerinde",
      n491a: "Biten işi sayfasından birleşen PR'a götür: commit, PR, denetimler, temizlik",
      n491b: "Ajan gece 3'te, limit yenilenince ya da her hafta içi 9'da başlasın",
      n491c: "Ajanlarına telefonundan yaz, resim gönder, yenisini başlat",
      n491d: "“Giriş testini nerede düzeltmiştik?” Eski oturumlarda bulur",
      n491e: "SSH ile çalıştığın makinedeki ve konteynerdeki ajanlar da adada",
      n491f: "Dokuz yeni ajan, on yedi yeni kıyafet, baştan yapılan Konuşma sayfası",

      // Home: download.
      dlTitle: "Nobi'yi indir.",
      dlLatest: "Son sürüm",
      dlNotes: "Sürüm notları",
      yours: "Senin sistemin",
      getWin: "Windows için indir",
      getMac: "macOS için indir",
      getDeb: ".deb indir",
      getAppImage: "AppImage indir",
      winReq: "Windows 10 ve 11, 64 bit.",
      winNext: "SmartScreen ilk açılışta durdurursa <strong>Ek bilgi → Yine de çalıştır</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#3-kurulum\" target=\"_blank\" rel=\"noreferrer\">Adım adım</a>",
      macReq: "macOS 11 ve üstü, Apple Silicon ve Intel.",
      macNext: "macOS ilk açılışta durdurur: <strong>Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#macos\" target=\"_blank\" rel=\"noreferrer\">Adım adım</a>",
      linuxReq: "x86-64, X11 ya da XWayland. Yüksek ve kritik istekler terminalde onaylanır.",
      linuxNext: "Debian ve Ubuntu için .deb, her dağıtım için AppImage. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#linux\" target=\"_blank\" rel=\"noreferrer\">Adım adım</a>",
      dlSteps: "Kurunca",
      step1: "Aç.",
      step2: "Ajanını bağla. Ayar dosyasına ne yazılacağını önce görürsün.",
      step3: "Ajanına bir iş ver. İlk isteği adada.",
      dlNote: "Kod imzası yok, uyarılar o yüzden. Sağlama toplamları SHA256SUMS.txt'de. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/kurulum.md#2-dosyayı-indirme-ve-doğrulama\" target=\"_blank\" rel=\"noreferrer\">İndirdiğini nasıl doğrularsın</a>.",
      dlAll: "Bütün dosyalar",

      // Home: questions.
      faqTitle: "Sorular",
      q1: "Nobi kapalıysa ajanım takılır mı?",
      a1: "Hayır. Köprü hiçbir şey yapmadan çıkar, ajanın her zamanki gibi kendi penceresinde sorar.",
      q2: "Verilerim bir yere gidiyor mu?",
      a2: "Hayır. Hesap, telemetri, analiz yok. İnternete yalnızca senin açtığın şeyler için çıkar; <a href=\"/privacy.html\">gizlilik politikası</a> her adresi, ne zaman sorulduğunu ve neyin gittiğini yazar.",
      q7: "Nobi beni dinliyor mu?",
      a7: "Yalnızca sen maskotla konuşurken. Ada bunu hep gösterir. Ses, sana yanıt veren OpenAI'ye gider; Nobi kaydetmez.",
      q3: "Yüksek riskli bir komuta kendiliğinden izin verilir mi?",
      a3: "Hayır. Düğmeyi sen basılı tutarsın. Linux'ta bir programın sahte tıklaması ayırt edilemediği için o istekler terminalde onaylanır.",
      q4: "Claude masaüstü uygulamasıyla çalışıyor mu?",
      a4: "Evet, Code sekmesindeki oturumlarla. Normal sohbet izlenmez.",
      q6: "Benzerlerinden farkı ne?",
      a6: "<a href=\"/compare.html\">Yan yana koyduk</a>, bizde olmayanlarla birlikte.",
      q5: "Ücretli mi?",
      a5: "Hayır. Ücretsiz ve MIT lisanslı.",

      // /demo/: every scene of the island.
      labTitle: "Bütün sahneler",
      labIntro: "Bir durum seç, düğmelere bas, kartların arasında gez.",
      labScenes: "Durumlar",
      holder: "Işığı kim tutsun?",

      // compare.html.
      cmpTitle: "Nobi, benzerlerinin yanında",
      cmpText: "Onlarda olup bizde olmayan da burada. Her cevabın altında onu nerede okuduğumuz yazar; “yazmıyor”, belgelerinde sözü geçmiyor demek.",
      cmpNote: "Yanlış ya da eskimiş bir şey görürsen <a href=\"https://github.com/tahap0l/nobi/issues\" target=\"_blank\" rel=\"noreferrer\">söyle, düzeltelim</a>. Adlar sahiplerinindir; hiçbirinin Nobi'yle ilgisi yok.",
      cmpTable: "Beş ürün, özellik özellik",
    },
    en: {
      title_home: "Nobi · See what's about to run",
      desc_home: "Nobi reads every command your coding agent wants to run and says how risky it is and why, on an island at the top of your screen. With Claude Code, Codex, Cursor and others. Free and open source, for Windows, macOS and Linux.",
      title_demo: "Nobi · The live island",
      desc_demo: "Nobi's real island in your browser: approval cards, questions and plans, the assistant, and the day, focus, weather and system cards.",
      title_compare: "Nobi · Beside the others",
      desc_compare: "Nobi, Openbar, CodeIsland, coucou and Vibe Island side by side: which one has what, each with its source and the day it was read.",
      title_privacy: "Privacy policy · Nobi",
      desc_privacy: "Nobi's privacy policy: local records, optional AI message review, the island assistant and your choices.",
      title_404: "Page not found · Nobi",
      desc_404: "The page you're looking for isn't here.",

      skip: "Skip to content",
      navMain: "Go about the page",
      isleWatch: "On watch",
      isleWaits: "{n} waiting",
      isleFirst: "7 waiting",
      navSame: "The same question",
      navDemo: "The live island",
      navCheck: "Check it yourself",
      navRestore: "Restore",
      navAgents: "Agents",
      navDay: "Type to it",
      navMascots: "Mascots",
      navAll: "All of it",
      navDownload: "Download",
      navFaq: "Questions",
      navCompare: "Beside the others",
      langLabel: "Türkçeye geç",
      toneDay: "Day look",
      toneNight: "Night look",
      homeLabel: "Nobi home page",
      footerNav: "Footer",
      footerPrivacy: "Privacy",
      footerChanges: "Release notes",
      footerLicense: "MIT license",
      footerContact: "Contact",
      back: "Back to the Nobi home page",

      nfTitle: "This page isn't on watch.",
      nfText: "It may have moved, or been removed.",
      nfHome: "Back to the home page",
      nfDemo: "Open the live island",

      heroTitle: "See what's<br />about to run.",
      heroText: "Nobi reads every command your coding agent wants to run, says how risky it is and why, and leaves the answer to you.",
      plinth: "Free and open source.<br />No account, no telemetry.",
      pill: "What's new",
      download: "Download free",
      downloadFor: "Download for {os}",
      sendHere: "Send it to my computer",
      tryDemo: "Try it here",
      tapeLabel: "What the agent wants to run next",
      asked: "You asked:",
      low: "Low",
      medium: "Medium",
      high: "High",
      critical: "Critical",
      none: "Nothing stands out",
      deny: "Deny",
      allow: "Allow",
      hold: "Hold · Allow",
      holdHint: "Hold it for {s} s",
      denied: "You denied it",
      allowed: "You allowed it",
      tapeOver: "Seven requests, seven answers. Nothing ran.",
      again: "Once more",
      askWord: "Where do we check the login?",
      whyWord: "It looks for a word in your own code, and that is all.",
      askModules: "Install the packages afresh",
      saysModules: "Deletes what the next build makes again",
      whyModules: "npm fetches all of it again.",
      askHome: "Free some disk space",
      saysHome: "Deletes the home folder, a drive or the root",
      whyHome: "Look at the space after ~/: your whole home folder would have gone.",
      askPort: "Free port 3000",
      whyPort: "It only ends the server of yours that hangs on that port.",
      askProd: "Clear the test data",
      saysProd: "Deletes data in a database",
      whyProd: "The address says PROD: those were your real users.",
      askStart: "Start the app",
      whyStart: "It does what it says inside: the database first, then the server.",
      askCloud: "See whether the API answers",
      saysCloud: "May be sending secrets out",
      whyCloud: "The keys to your cloud account would have gone along with the question.",

      sameTitle: "In a terminal, these two are the same question.",
      sameText: "Same grey, same key. By the tenth yes nobody reads them any more, and one of them hands your computer to a stranger.",
      demoTitle: "On the island they aren't.",
      demoText: "It lives at the top of your screen, opens when your agent asks, and folds away once you've answered.",
      demoAgain: "Show it again",
      demoAll: "All the scenes",
      labNote: "The app's real interface. Nothing runs on your computer and nothing is sent.",
      frameTitle: "Nobi's island, live",

      checkTitle: "Nothing to take on trust.",
      checkText: "Each of these is held by a test of the name below it. When it stops being true, the test fails.",
      checkPerson: "Nothing high-risk is ever allowed by itself.",
      checkBrake: "What can't be undone is asked about, even in auto mode.",
      checkRestore: "A deleted folder comes back as it was.",
      checkMoment: "It never holds your agent up: when it says nothing, the agent goes on.",
      checkHosts: "Every address it speaks to is in the privacy policy.",
      checkSeven: "What the seven commands above are called is what the risk engine calls them.",
      checkSum: "{{tests:en}} tests, on three systems, with every change.",
      checkPage: "This page has loaded {n} files, all of them from {host}.",
      checkPlain: "A second pair of eyes, not a sandbox. LOW means nothing stands out, never that it's safe.",

      restoreTitle: "It deleted the wrong folder.<br />You still have it.",
      restoreText: "Before a command deletes, Nobi keeps the files: for 7 days, on your computer only. If another file is there by now, it is not written over.",
      restoreRun: "Let it run",
      restoreBack: "Restore",
      restoreGone: "14 files deleted",
      restoreHere: "14 files, all there",

      agTitle: "All your agents in one place. Whoever needs you comes first.",
      altAgents: "The island: a Codex session with a question on top, and below it seven others at work, thinking or done",
      agAnswer: "You answer on the island",
      agBrake: "A brake in auto mode",
      agTell: "Write to it, stop it",
      yes: "Yes",
      no: "No",
      agText: "How much is possible depends on the door each agent leaves open. The <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#other-agents-optional\" target=\"_blank\" rel=\"noreferrer\">installation guide</a> goes through them one by one.",

      dayTitle: "Type to your mascot, and it's done.",
      dayText: "Timers, notes, sums, your calendar, the weather: what you mean is understood on your computer. The rest it asks your own ChatGPT, Claude Code or Codex.",
      dayTry: "Try",
      day1: "tea 4 min",
      day2: "call mum on Friday at 3",
      day3: "18% of 240",
      day4: "what's the weather tomorrow?",
      dayFrame: "The mascot's bubble, live",

      fly1: "Pick it up.",
      fly2: "Throw it.",
      fly3: "It lands.",
      flyText: "{{mascots:en}} mascots, each with a weight of its own. On your desktop they land on your windows, and show what your agent is doing.",
      flyPick: "Pick a mascot",
      flyThrow: "{name}: pick it up, or press Enter to throw it",

      allTitle: "The rest, in a line each.",
      allAsk: "Requests",
      allCard: "The whole command, its level, the reasons",
      allAuto: "A brake, even in auto mode",
      allTrap: "Catches text that gives your agent orders",
      allPackage: "Introduces a package before it's installed",
      allQuestion: "Questions and plans, answered on the island",
      allRules: "Your rules allow medium risk at most",
      allPhone: "From your phone, if you like",
      allRun: "Agents",
      allSession: "Last step, changed files, git branch",
      allTell: "Write to it, or stop it",
      allStart: "Start an agent from the island",
      allLater: "At 3 am, when the limit resets, every weekday",
      allFinish: "From a finished turn to a merged PR",
      allPast: "“Where did we solve that?”",
      allWork: "Write to your agents from your phone",
      allFar: "Agents on a server or in a container, too",
      allScripts: "Your own scripts can ask you",
      allAwake: "The computer stays awake while it works",
      allHistory: "A history of every decision you made",
      allMe: "The mascot and your day",
      allLook: "Show it your screen, it shows you where to click",
      allTalk: "Talk with it (Windows and macOS)",
      allDictate: "Say it instead of typing (Windows and macOS)",
      allMind: "A mind, a memory and a diary of its own",
      allCards: "Calendar, weather, music, focus, system",
      allSlow: "What slows your computer down?",
      allQuiet: "Quiet in calls and on shared screens",
      allPlace: "The island on any edge, in {{languages:en}} languages",
      newTitle: "New",
      newAll: "All release notes",
      d492: "2 January 2027",
      n492a: "On Windows, a turn that changes hundreds of files still shows each of them, and the way to a commit",
      n491a: "Take a finished turn to a merged pull request from its page: commit, PR, checks, tidying up",
      n491b: "Have an agent start at 3 am, when the limit resets or every weekday at 9",
      n491c: "Write to your agents from your phone, send a picture, start a new one",
      n491d: "“Where did we fix the login test?” It finds the place in your old sessions",
      n491e: "Agents on a machine you reach over SSH, or in a container, show on the island, too",
      n491f: "Nine more agents, seventeen new things to wear, and a page Voice made anew",

      dlTitle: "Get Nobi.",
      dlLatest: "Latest release",
      dlNotes: "Release notes",
      yours: "Your system",
      getWin: "Download for Windows",
      getMac: "Download for macOS",
      getDeb: "Download .deb",
      getAppImage: "Download AppImage",
      winReq: "Windows 10 and 11, 64-bit.",
      winNext: "If SmartScreen stops it the first time: <strong>More info → Run anyway</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#3-install\" target=\"_blank\" rel=\"noreferrer\">Step by step</a>",
      macReq: "macOS 11 or later, Apple silicon and Intel.",
      macNext: "macOS stops it the first time: <strong>System Settings → Privacy &amp; Security → Open Anyway</strong>. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#macos\" target=\"_blank\" rel=\"noreferrer\">Step by step</a>",
      linuxReq: "x86-64, X11 or XWayland. High and critical requests are approved in the terminal.",
      linuxNext: "A .deb for Debian and Ubuntu, an AppImage for any distribution. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#linux\" target=\"_blank\" rel=\"noreferrer\">Step by step</a>",
      dlSteps: "Then",
      step1: "Open it.",
      step2: "Connect your agent. You see what goes into its settings file first.",
      step3: "Give your agent something to do. Its first request is on the island.",
      dlNote: "It isn't code-signed, hence the warnings. The checksums are in SHA256SUMS.txt. <a href=\"https://github.com/tahap0l/nobi/blob/main/docs/install.md#2-download-and-verify\" target=\"_blank\" rel=\"noreferrer\">How to check a download</a>.",
      dlAll: "All files",

      faqTitle: "Questions",
      q1: "Does my agent get stuck when Nobi is closed?",
      a1: "No. The relay exits without doing anything, and your agent asks in its own window as ever.",
      q2: "Does my data go anywhere?",
      a2: "No. No account, no telemetry, no analytics. It goes online only for what you switch on; the <a href=\"/privacy.html\">privacy policy</a> names every address, when it is asked and what goes along.",
      q7: "Does Nobi listen to me?",
      a7: "Only while you talk with the mascot, and the island shows it all the while. The sound goes to OpenAI, whose voice answers you; Nobi doesn't record it.",
      q3: "Can a high-risk command be allowed by itself?",
      a3: "No. You hold the button yourself. On Linux, where a program's fake click can't be told from yours, those requests are approved in the terminal.",
      q4: "Does it work with the Claude desktop app?",
      a4: "Yes, with the sessions in its Code tab. The regular chat isn't watched.",
      q6: "How does it compare with the others?",
      a6: "<a href=\"/compare.html\">We put them side by side</a>, with what Nobi doesn't have as well.",
      q5: "Does it cost anything?",
      a5: "No. It's free, under the MIT license.",

      labTitle: "All the scenes",
      labIntro: "Pick a situation, press the buttons, look through the cards.",
      labScenes: "Situations",
      holder: "Who holds the light?",

      cmpTitle: "Nobi beside the others",
      cmpText: "What they have and Nobi doesn't is here as well. Under every answer stands where we read it; “not mentioned” means their documents don't speak of it.",
      cmpNote: "Something wrong or out of date? <a href=\"https://github.com/tahap0l/nobi/issues\" target=\"_blank\" rel=\"noreferrer\">Tell us, and we'll put it right</a>. The names are their owners', none of whom has anything to do with Nobi.",
      cmpTable: "Five products, feature by feature",
    },
  };

  const root = document.documentElement;
  const base = document.querySelector('meta[name="nobi-base"]')?.content || "/";
  /** What the HTML is written for. */
  const STATIC = { lang: "tr", tone: "night" };
  const page = root.dataset.page || "home";

  /** A choice made on the page, or null: storage is optional. */
  function kept(key, allowed) {
    try {
      const value = localStorage.getItem(key);
      return !allowed || allowed.includes(value) ? value : null;
    } catch {
      return null;
    }
  }

  function decideLang() {
    const asked = new URLSearchParams(location.search).get("lang");
    if (asked === "tr" || asked === "en") return asked;
    const preferred = navigator.languages?.length ? navigator.languages : [navigator.language || STATIC.lang];
    return kept("nobi-lang", ["tr", "en"]) ?? (String(preferred[0] || STATIC.lang).toLowerCase().startsWith("tr") ? "tr" : "en");
  }

  /** The visitor's own choice, or what their system shows right now. */
  const light = matchMedia("(prefers-color-scheme: light)");
  const decideTone = () => kept("nobi-tone", ["day", "night"]) ?? (light.matches ? "day" : "night");

  /** The system Nobi would run on here; "phone" where the page can only be sent on; null for what has no Nobi. */
  function decideOs() {
    const data = navigator.userAgentData;
    const all = `${data?.platform ?? ""} ${navigator.platform ?? ""} ${navigator.userAgent}`.toLowerCase();
    // iPadOS asks for desktop pages as a Mac; its touch screen gives it away.
    const isPad = all.includes("mac") && navigator.maxTouchPoints > 1;
    if (data?.mobile || isPad || /android|iphone|ipad|ipod/.test(all)) return navigator.share ? "phone" : null;
    if (/cros/.test(all)) return null;
    if (all.includes("win")) return "windows";
    if (all.includes("mac")) return "mac";
    // The Linux packages are x86-64 only.
    if (/linux|x11/.test(all)) return /aarch64|armv|arm64/.test(all) ? null : "linux";
    return null;
  }
  const OS_NAMES = { windows: "Windows", mac: "macOS", linux: "Linux" };

  const now = { lang: decideLang(), tone: decideTone(), os: decideOs() };

  function dress() {
    root.lang = now.lang;
    root.dataset.tone = now.tone;
    root.dataset.os = now.os ?? "";
    // The still picture of the owl is there only for whoever has the owl (mascots.js draws the others).
    root.dataset.mascot ??= kept("nobi-demo-theme") ?? "owl";
    const bar = document.querySelector('meta[name="theme-color"]');
    if (bar) bar.content = now.tone === "day" ? "#fbf9f9" : "#0a0a0a";
    const dict = COPY[now.lang];
    document.title = dict[`title_${page}`] ?? document.title;
    const desc = dict[`desc_${page}`];
    const meta = document.querySelector('meta[name="description"]');
    if (desc && meta) meta.content = desc;
  }
  dress();

  // Until the first screen has been painted nothing after it is looked at (styles.css). Whoever came for a part of
  // the page needs all of it at once.
  if (!location.hash) {
    root.dataset.first = "";
    requestAnimationFrame(() => setTimeout(() => delete root.dataset.first));
  }

  /** Translates one element; `done` remembers what was written, so it is not rewritten. */
  function text(el, dict, done) {
    const value = dict[el.dataset.i18n];
    // The button that names the system has its own words (`download`).
    if (value == null || "osLabel" in el.dataset) return;
    if (done && done.get(el) === el.innerHTML) return;
    // An address of ours is the root's: the site may live in a folder.
    if (/[<&]/.test(value)) el.innerHTML = value.replaceAll('href="/', `href="${base}`);
    else el.textContent = value;
    done?.set(el, el.innerHTML);
  }

  /** The button that downloads names the visitor's system. */
  function download(el, dict) {
    const value = now.os === "phone" ? dict.sendHere : now.os ? dict.downloadFor.replace("{os}", OS_NAMES[now.os]) : dict.download;
    if (el.textContent !== value) el.textContent = value;
  }

  function attributes(el, dict) {
    const { i18nAria, i18nAlt, i18nTitle, shot, hrefEn } = el.dataset;
    if (i18nAria && dict[i18nAria]) el.setAttribute("aria-label", dict[i18nAria]);
    if (i18nAlt && dict[i18nAlt]) el.alt = dict[i18nAlt];
    if (i18nTitle && dict[i18nTitle]) el.title = dict[i18nTitle];
    // The guides are a file for each language.
    if (hrefEn) {
      el.dataset.hrefTr ??= el.getAttribute("href");
      el.setAttribute("href", now.lang === "en" ? hrefEn : el.dataset.hrefTr);
    }
    // Every screenshot is taken in both languages, by night and by day.
    if (shot && el instanceof HTMLImageElement) {
      const src = `${base}shots/${now.lang}/${shot}${now.tone === "day" ? "-day" : ""}.webp`;
      if (el.getAttribute("src") !== src) el.setAttribute("src", src);
    }
    if ("osLabel" in el.dataset) download(el, dict);
  }

  const SELECTOR = "[data-i18n],[data-i18n-aria],[data-i18n-alt],[data-i18n-title],[data-href-en],[data-os-label],img[data-shot]";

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
        // The parser adds them one by one: each has a record of its own.
        for (const node of record.addedNodes) if (node.nodeType === 1) visit(node);
        // The parser may still be adding text to an element translated a moment ago, or named after the system.
        const at = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const host = at?.closest("[data-i18n]");
        if (host && "osLabel" in host.dataset) download(host, dict);
        else if (host && translate) text(host, dict, done);
      }
      // What was changed here is no news.
      observer.takeRecords();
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
