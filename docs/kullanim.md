# Nobi'yi kullanmak

[English](using.md) · **Türkçe** · [README'ye dön](../README.tr.md) · [Nobi'yi kurmak](kurulum.md)

Adada ne var, bir kart senden ne ister, maskot neler yapar ve bunlar nereden değişir.

## İçindekiler

- [Ada](#ada): [Ada nerede durur](#ada-nerede-durur), [Ada bir oturum için ne
  gösterir](#ada-bir-oturum-için-ne-gösterir), [Bir turdan ne çıktı](#bir-turdan-ne-çıktı), [Bir
  işi bitirme](#bir-işi-bitirme)
- [Ajanların istekleri](#ajanların-istekleri): [Onay kartı](#onay-kartı), [Sorular, planlar ve toplu
  onay](#sorular-planlar-ve-toplu-onay), [Risk seviyeleri](#risk-seviyeleri), [Kurallar, proje güveni ve
  tavan](#kurallar-proje-güveni-ve-tavan), [Nobi'nin önerdiği kurallar](#nobinin-önerdiği-kurallar),
  [Telefondan onay](#telefondan-onay), [Telefondan çalışma](#telefondan-çalışma), [Geçmiş](#geçmiş)
- [Ajanlar çalışırken](#ajanlar-çalışırken): [Claude Code otomatik
  moddayken](#claude-code-otomatik-moddayken), [Ajanın sildiğini geri alma](#ajanın-sildiğini-geri-alma),
  [Geçmiş bir oturumu bulma](#geçmiş-bir-oturumu-bulma),
  [Ajana yazma ve durdurma](#ajana-yazma-ve-durdurma), [Ajanın okuduğu bir metin ona emir
  veriyorsa](#ajanın-okuduğu-bir-metin-ona-emir-veriyorsa), [Bir proje kendiliğinden program
  çalıştırıyorsa](#bir-proje-kendiliğinden-program-çalıştırıyorsa), [Paketler ve MCP
  sunucuları](#paketler-ve-mcp-sunucuları), [Ajan başlatma ve yapay zekâya
  sorma](#ajan-başlatma-ve-yapay-zekâya-sorma), [Sonra ya da düzenli olarak başlayan
  ajan](#sonra-ya-da-düzenli-olarak-başlayan-ajan), [Başka makinelerde ve konteynerlerde çalışan
  ajanlar](#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar), [Kendi betiklerinden bildirim ve
  soru](#kendi-betiklerinden-bildirim-ve-soru)
- [Maskot](#maskot): [Masaüstündeki maskot](#masaüstündeki-maskot), [Maskota sorma](#maskota-sorma), [Maskotla
  konuşma](#maskotla-konuşma), [Sözle haber](#sözle-haber), [Yazmak yerine konuşmak](#yazmak-yerine-konuşmak)
- [Günün ve bilgisayarın](#günün-ve-bilgisayarın): [Oturumların altındaki
  kartlar](#oturumların-altındaki-kartlar), [Bilgisayarını ne yavaşlatıyor](#bilgisayarını-ne-yavaşlatıyor),
  [Öteki takvimlerin](#öteki-takvimlerin), [Ajan çalışırken bilgisayarı uyanık
  tutmak](#ajan-çalışırken-bilgisayarı-uyanık-tutmak)
- [Sessizlik](#sessizlik): [Görüşmede sessizlik ve paylaşılan ekran](#görüşmede-sessizlik-ve-paylaşılan-ekran)
- [Kısayollar](#kısayollar)
- [Nasıl çalışır](#nasıl-çalışır): [Kimse cevap vermezse](#kimse-cevap-vermezse)
- [Sık sorulanlar](#sık-sorulanlar)

## Ada

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/overview-day.webp"><img src="media/tr/overview.webp" width="760" alt="Açık ada: üç Claude Code oturumu, biten tek satırda, çalışan ikisi durumları ve son adımlarıyla; altlarında kart sırası, yanlarında dizüstünde kod yazan baykuş"></picture>
</p>

- **Gizli** — bir şey olmazken ada kenarına çekilir; oradaki her tıklama altındaki pencereye gider. Fareyi
  adanın durduğu yerin ortasında yarım saniye beklet, geri gelir; altında pencere yoksa hemen gelir.
- **Kapalı** — tek satır durum ("2/3 çalışıyor", "shop-web onay bekliyor") ve söz konusu oturumların küçük
  maskotlarını taşıyan ufak bir hap. Tıklayınca açılır.
- **Açık** — oturumların, bir oturumun detayı, asistan ya da onay kartı. Fare çıktıktan 15 sn
  sonra (ayarlanabilir) küçülür; bekleyen bir istek varken asla.

**Klavye terminalinde ya da editöründe kalır:** adaya tıklamak onu almaz; Windows'ta ne ada ne de masaüstü
maskotu Alt-Tab'da görünür. Adanın yazı kutuları klavyeyi sen içlerine yazarken, maskotun balonu kapanana
kadar alır. Adayı kendi kısayoluyla açarsan şu tuşları dinler; hiçbiri bir isteğe izin vermez:

| Tuş | Ne yapar |
| --- | --- |
| `↑` ve `↓`, sonra Enter | Oturumlar arasında gezer, birini açar |
| `G`, `S` | Oklarla geldiğin oturumun penceresine gider, onu durdurur |
| `Ctrl+F`, bir oturumdayken `/` da | Oturumlarda arar |
| `1`–`9` | Bir soruyu cevaplar |
| Esc | Adayı küçültür |

**Tepsi simgesinde** (Mac'te menü çubuğu simgesinde) **Adayı aç**, **Haftalık özet**, **Bütün ajanları
durdur**, **Ayarlar…**, **Duraklat / devam et**, **Rahatsız etme**, **Bir saat rahatsız etme**, **Maskot
masaüstünde** ve **Çıkış** var. Duraklatmak bekleyen her isteği terminale geri verir ve bunu oturumun zaman
çizelgesine yazar. Tepsinin olmadığı yerde adanın kendi menüsünde (adaya sağ tıklayınca) ve **Ayarlar →
Genel**'de de vardır. Gizli bir ada neredeyse hiç kaynak harcamaz: Nobi yalnızca arada bir farenin nerede
olduğuna bakar.

**Görünüşü sana kalmış.** Gündüz açık, gece koyu renktir, bilgisayarının ayarına ya da saate göre (**Ayarlar →
Genel → Gündüz ve gece**); boyutu %80 ile %160 arasında değişir (**Ayarlar → Ada**). Bir şey olmazken kenara
çekilmek yerine saati, havayı ya da sıradaki notunu da gösterebilir (**Ayarlar → Ada → Bir şey olmazken**). [Bugünün
işi](#maskota-sorma) varsa kenara çekilmez, işaretlenene dek onu gösterir.

**Nobi'yi ne için kullandığın** **Ayarlar → Genel**'de seçilir, kurulum da sorar. **Sade**, istekler ve önemli olan için
gelen küçük bir adadır; **Kişisel**, maskot, günün ve yapay zekândır; **Geliştirici**, ajanlar ve üstünde çalıştıkları
bilgisayardır. Seçim yalnızca neyi gördüğünü belirler: masaüstündeki maskotu, kartları ve ayarlarda önce hangi sayfaların
durduğunu (**Tüm sayfalar** ötekileri de gösterir). Hepsini sonradan tek tek değiştirebilirsin; seni koruyan hiçbir şey
onunla değişmez.

**On yedi dil konuşur:** Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Felemenkçe, Lehçe,
Portekizce (Brezilya), Rusça, Ukraynaca, Endonezce, Vietnamca, Japonca, Korece, Basitleştirilmiş ve Geleneksel
Çince. Dili **Ayarlar → Genel** değiştirir. İlk ikisi dışındakileri henüz ana dili o olan biri okumadı;
[düzeltmelerin işimize yarar](../CONTRIBUTING.md).

<p align="center"><img src="media/languages.webp" width="760" alt="Aynı kritik istek dört adada: Almanca, Japonca, Portekizce ve Ukraynaca, her biri kendi maskotuyla"></p>

### Ada nerede durur

**Tut ve sürükle.** Kapalı adayı, ya da açık adayı başlığının boş yerinden tutup istediğin yere, istediğin
ekrana koy. Kenarlara, köşelere ve ortaya yaklaşınca oraya çekilir; `Ctrl` (Mac'te `⌘`) basılıyken hiçbir şey
çekmez, tam bıraktığın yerde kalır. Fırlatırsan attığın yöndeki kenara uçar. Elindeyken Esc'e ya da öteki fare
düğmesine basarsan eski yerine döner. Mac'te üst kenar menü çubuğunun hemen altıdır, çentik olsun olmasın.
Ada, yer olan tarafa doğru açılır; sen onu taşırken gelen bir istek, bıraktığın anda kartını açar.

**Ya da yerini seç.** Adaya sağ tıklayınca **Yeri** altında sekiz yer ve **Eski yerine** vardır; **Ayarlar →
Ada → Konum**'da da aynı sekiz yer durur.

**Önünde durmaz.** Bir ajan çalışırken kapalı ada, bir pencerenin sekmelerini, başlığını ya da düğmelerini
kapatacağı yerde kenarda ince bir çizgiye iner; pencerenin içini kapatacaksa küçülür, bir maskot başıyla bir
sayı olur. Fare üstüne gelince yine bütündür. Kenarlardan uzaktaysa yerinde bir nokta bırakır. Ajanın işi
bitince çizgi ışıldar. **Seni bekleyen her zaman görünür:** bir istek kartını her zamanki gibi açar, katlasan
da küçük adadan daha azı kalmaz.

- **Ayarlar → Ada → Diğer pencerelerin üstünde** bunun ne kadar olacağını söyler. *Hep*, altında ne olursa
  olsun adayı bütün tutar; *Engel olmadıkça* baştaki hâlidir; *Yalnızca gerekince* seçiliyse adayı bir şey
  seni beklerken ya da bir ajan işini yeni bitirmişken görürsün.
- Aynı sayfadaki **Bazı uygulamalarda**, başka türlü olmasını istediğin bir program içindir: hep görünür,
  küçük kalır ya da gizlenir. O an öndeki program için adanın sağ tık menüsünde de vardır.
- O menüdeki **Yoldan çekil** ya da bir pencerenin üstünde duran kapalı adanın üzerinde fare tekerleğini
  çevirmek onu gönderir; sen çağırana ya da söyleyecek bir şeyi olana kadar gelmez.

Wayland oturumunda ada sürüklenmez, seçtiğin yere gider; [yalnızca bazı pencerelere](kurulum.md#wayland) yer
açar.

### Ada bir oturum için ne gösterir

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/session-day.webp"><img src="media/tr/session.webp" width="49%" alt="Çalışan bir ajanın oturum detayı: üstte Durdur düğmesi, ona yazmak için bir kutu, bağlam ve plan limiti ölçerleri, eklenen ve silinen satırlarıyla değişen dosyalar ve son adımların zaman çizelgesi"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/left-day.webp"><img src="media/tr/left.webp" width="49%" alt="İşi biten bir oturumun sayfası: cevabı, 2 dosya, 4 eklenen ve 1 silinen satır, ona yazmak için bir kutu; “Arkada çalışıyor” altında localhost:5173 bağlantısı ve Durdur düğmesiyle npm run dev"></picture>
</p>

**Listede:**

- Seni bekleyen en üstte durur, ajan kendi terminalinde sorduğunda da. Biten ama daha bakmadığın oturumun bir
  noktası vardır, dinlenen tek satıra iner.
- **Turunu soruyla bitiren ajan** (*Testleri de güncelleyeyim mi?*) bitmiş sayılmaz. Satırında *Sana soruyor* yazar,
  sorusu da orada durur; Nobi [o ajana yazabiliyorsa](#ajana-yazma-ve-durdurma) hemen altında cevap kutusu vardır. Sen
  okuyana kadar maskot başını yana eğer. Nobi soruyu ajanın son mesajında, senin bilgisayarında bulur. *Başka bir şey
  var mı?* gibi kibar kapanışlar soru sayılmaz.
- Satır oturumun başlığıyla adlanır, `/rename` ile verdiğin ya da Claude Code'un verdiği; başlık yoksa
  oturumun başladığı klasörle.
- Terminalden, VS Code'dan ve Claude masaüstü uygulamasının **Code** sekmesinden açılanların hepsi görünür,
  hangisi olduğunu oturumun sayfası söyler. Claude Code'a orada cevap verirsen, Esc'e basarsan ya da onu
  kapatırsan ada bunu bilir.
- Beklediği alt ajanlar çalışırken bir oturum bitti sayılmaz. Nobi yeniden başlayınca liste yine oradadır.
- Windows'ta ada, Chrome ya da Edge'deki ChatGPT'nin yanıt verip vermediğini de gösterebilir
  ([kurulumu](../integrations/chatgpt-web/README.tr.md)).

**Kapalı adada** Claude Code'un düzenlediği dosyanın adı, eklenen ve silinen satırlarla birlikte görünür
(**Ayarlar → Ada**'dan kapatılır). Bir ajan bilgisayarında ya da tarayıcında tıklayıp yazıyorsa bunu da
söyler, yanında **Durdur** ile.

**Satıra tıklayınca** oturumun sayfası açılır: ne yaptığı ya da ne çıkardığı, ona yazacağın kutu ve **Durdur**,
komutlarının sildikleri, farklarıyla değiştirdiği dosyalar, bütün yaptıklarıyla **Adımlar** ve **Pencereye git**
oradadır. Bir de:

- **Ajanın son söylediği** ve son turundan çıkan: kaç dosya değişti, kaç satır eklendi ve silindi, kaç
  dosya silindi, kaç araç kullanıldı, kaç isteğe izin verildi, kaçı reddedildi, kaçı otomatik karara bağlandı,
  ne sorulmadan çalıştı ve ne kadar sürdü. Bunlar yalnızca sayılardır, hiçbir zaman bir dosya adı ya da komut
  değil. Cevap gibi bellekte tutulur, Nobi kapanınca gider. Hatayla biten bir tur nedenini söyler; **Yeniden
  dene** ajana yeniden denemesini yazar.
- **Yaptığı resimler** hemen altında küçük baskılar olarak durur: grafikler, logolar, üstünde çalıştığı sayfanın
  ekran görüntüleri; yerine yenisini koyduğu bir resmin yarısı önceki, yarısı sonraki hâlidir. Tıklayınca büyür:
  önceyle sonra arasında bir kaydırma çubuğu, yanında klasörünü açan düğme vardır. Listede biten satırın sonunda
  sonuncusu durur. Nobi, proje bir git deposuysa turun orada bıraktıklarını, bir de ajanın kendi çağrısının adını
  verdiklerini bilir; bir tarayıcı aracının geçici klasöre kaydettiği ekran görüntüsü gibi. Bozuk olanın ya da 20 MB'ı
  veya 50 milyon pikseli aşanın yerinde bir işaret vardır.
- **Önce buna bak** bakmaya değeni söyler: yok olan ya da kapatılan testler, susturulan denetimler, yeni
  paketler, değişen bir iş akışı, dosyaya yazılmış bir anahtar, yüz satırdan fazla kısalmış bir dosya, yarım
  bırakılmış iş. Nobi bunu gördüğü farklardan çıkarır; bir git deposunda son turun değiştirdiği her şeyden, bir
  komutun yaptığından da.
- **Arkada çalışıyor:** tur bittikten sonra da süren sunucular ve komutlar, ne zamandır sürdükleri ve
  bekledikleri portlarla. `localhost:5173`'e basınca tarayıcında açılır, **Durdur** onu nazikçe ve ajanı
  uyandırmadan bitirir. Liste ve kapalı ada da söyler: *Bitti · 1 komut sürüyor*. Claude Code arkada ne olduğunu
  Nobi'ye kendisi söyler; başıboş kalan bir sunucuyu (`nohup … &`) ve Codex'in arka plan terminallerini Nobi
  kendisi bulur. Bir ajanın kendi tmux'unda başlattığı görünmez; Windows'ta yalnızca Claude Code'un bildiği
  durdurulabilir.
- **Ne kadar dolduğu:** oturumun bağlamı ve maliyeti, 5 saatlik ve haftalık plan limitlerin, Claude Code'un
  hesapladığı gibi. %60'tan itibaren, tur bitince, bağlamın yanında **Sıkıştır** durur: `/compact` gibi yer açar.
  Nobi'nin bunu yaptıramadığı yerde düğme **/compact kopyala** der ve yapıştıracağın pencereyi öne getirir. (Eski
  bir Claude Code bu değerler için [durum satırını](kurulum.md#5-claude-codea-bağlama) ister.) Adanın üst satırı
  sınırına daha yakın olan limiti söyler, kapalı ada onu %80'den itibaren gösterir, %80'de ve %95'te de haber
  verir. Son değerler, sıfırlanana kadar Nobi yeniden başlasa da kalır.
- **Diğerlerinin limitleri ve bakiyeleri.** Codex kendi limitini Claude Code gibi kendisi bildirir. Kimi Code, Grok
  Build CLI, OpenRouter, DeepSeek ve Kimi'nin API'sine ne kaldığını Nobi sorar; bunun için **Ayarlar → Ajanlar →
  Limitler ve bakiyeler**'de açman gerekir. Açtığın anda ve bir tur bitince, en çok on dakikada bir sorulur. Kimi Code
  ile Grok Build CLI kendi programlarıyla cevap verir; OpenRouter **Ayarlar → Yapay zekâ**'daki anahtarınla, DeepSeek
  ve Kimi'nin API'si yalnızca bunun için verdiğin bir anahtarla sorulur. Plan, oturumlarının sayfasında ve üst
  satırda Claude Code'unki gibi görünür; günlük ya da aylık işliyorsa öyle yazar. Bir tutar (*DeepSeek · $4,20
  kaldı*) üst satırda ancak ortada limit yokken durur. Söylemedikleri şey gösterilmez.
- **Plan limiti.** Bir oturumu durdurduğunda sayfası ne zamana kadar olduğunu söyler. claude.ai planında Claude
  Code bekler ve kendiliğinden devam eder, Nobi de saatini yazar: *14:05 gibi kendiliğinden devam edecek*.
  Bilgisayar o sırada uyuduysa penceresinde Enter'ı bekler. Nobi senin yerine hiçbir şey göndermez.

### Bir turdan ne çıktı

Bittiğini söyleyen bir ajan yalnızca bunu söylemiştir. Cevabının altında, bundan ne kadar emin olunabileceği yazar:

| Yazan | Ne zaman |
| --- | --- |
| **Doğrulandı** | Proje için seçtiğin denetimlerin hepsi, dosyaların şimdiki hâlinde geçti |
| **Kısmen doğrulandı** | Bir kısmı ya da yalnızca ajanın kendi testi, dosyaların şimdiki hâlinde geçti |
| **Başarısız** | Bir denetim ya da ajanın kendi testi geçmedi |
| **Test edilmedi** | Nobi turun tamamını gördü, komutları arasında test yoktu |
| **Sonuç eskidi** | Bir şey geçti ya da geçmedi, ama sonra bir dosya değişti. Değişiklik geri alınırsa sonuç yeniden geçerli olur. |
| **Ajan bitti dedi** | Daha fazlasını kimse söyleyemez: git deposu yok ya da ajan ne çalıştırdığını söylemiyor |

- **Kendi denetimin.** **Test seç** projede bulduklarını önerir (`npm test`, `cargo test`, `pytest` …) ya da kendi
  komutunu alır. **Denetle** onu senin yetkilerinle, projenin klasöründe çalıştırır ve yazdığının sonunu gösterir.
  Gerçek bir basış ister, kabuk açmaz ve her proje için ayrı seçilir; hiçbiri kendiliğinden çalışmaz. En çok yirmi
  dakikada ya da **Durdur** ile biter.
- **Dosyalar,** şimdi gerçekten başka olanlardır, onları kim yazmış olursa olsun: bir düzenleme, bir yama, bir betik.
  Nobi tur başlarken ve biterken klasöre git ile bakar, bunu deponun içine değil yanına koyar. Bir klasörde iki ajan
  çalışıyorsa bunu söyler, çünkü hangi değişikliğin kimin olduğunu kimse bilemez.
- **Ajanın kendi testi,** üzerinde çalıştığı dosyalar için ve yalnızca kendi sayılarıyla geçerlidir:
  `npm test; echo "14 passed"` hiçbir şeyi kanıtlamaz.
- **Geri al.** Dosyanın yanındaki ok onu turdan önceki hâline getirir, bir daha basınca değişiklik yeniden gelir. Açık
  bir dosyada değişikliğin her parçasının kendi oku vardır; **Hepsini geri al** iki kez basılmak ister. Sonradan
  yazılan bir dosya olduğu gibi kalır; 5 MB'tan büyük ya da Git LFS gibi bir süzgeçten geçen de.
- **Çakışmalar.** Projenin başka bir worktree'si aynı satırları değiştirdiyse adı ve dosyalarıyla söylenir: git bunu
  deponun yanında dener, hiçbir şeyi birleştirmez. Bunun için sonucun sayfası açıkken o worktree'lere, senin klasörün de
  içinde, bakar.
- **Başka ajanla sürdür** işi devreder: ne istendi, ne değişti, hangi testler nasıl bitti; gitmeden önce okuyup
  değiştirdiğin bir mesaj olarak. Öteki aynı klasörde sürdürür.

Bunun için git gerekir. Bir turun başındaki hâl, oturum ya da Nobi kapanana kadar (Nobi çökerse yeniden açılana kadar)
diskinde durur; bu yüzden **Ayarlar → Geçmiş → Silinen dosyalar** hiçbir şey saklamıyorsa bu da kapalıdır.

### Bir işi bitirme

Bir git deposunda bitirilecek bir şey varsa, bunun altında işin nereye geldiği durur: **Commit · PR · Denetimler ·
Temizle**. Biten işaretlidir, sıradaki düğmedir, her biri olduğu yerde açılır. Sen basmadan hiçbiri olmaz.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/finish-day.webp"><img src="media/tr/finish.webp" width="49%" alt="Turu biten bir oturumun sayfası. Commit açık: nobi/ayarlar-sekmeler dalı, mesaj, eklenen ve silinen satırlarıyla dosyalar; .env.local gizli diye işaretli, seçili değil"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/checks-day.webp"><img src="media/tr/checks.webp" width="49%" alt="Aynı sayfa bir süre sonra: Commit ve PR #128 işaretli, Denetimler kırmızı. CI / test (windows) kalmış, yanında Ajana gönder var, ötekiler geçmiş"></picture>
</p>

- **Commit.** Bu oturumun değiştirdiği dosyalar işaretlidir; ötekiler bir basış arkasında durur ve işaretsizdir. `.env`
  gibi anahtar tutan bir dosya adıyla gösterilir ama işaretlenmez. Değişikliğini görmek için dosyaya bas. Herkesin
  çalıştığı daldaysan işin adını taşıyan yeni bir dal önerilir; orada kalmak için `main`'e bas. Mesajda, sen
  değiştirene kadar, ne istediğin ve ajanın ilk sözleri yazar. **Yazdır**, mesajı sorularına cevap veren yapay zekâya
  yazdırır: dosyaların adlarına ve satır sayılarına bakarak; değişikliklerin kendisine ancak sen işaretlersen bakar.
- **Commit'lenen, orada gördüğündür.** Sen okurken yazılan bir satır değişiklik olarak kalır, kendi hazırladıkların
  (staged) hazır durur. Adın, imzan ve hook'ların her zamanki gibi git'in işidir.
- **Hook'lar.** Bir depo git'e program çalıştırtabilir, bir ajan da bunları yazabilir. Nobi onlara oturumun ilk turu
  başlarken bakar, sen basınca bir daha bakar. Oldukları gibi durdukça `git commit` yazmışsın gibi çalışırlar ve kartta
  adları yazar. Biri değiştirilmiş ya da kaldırılmış olabilirse ya da buyruğunu aldığı bir dosya değiştiyse hiçbir şey
  çalışmaz: **Terminalde yap** komutu kopyalar ve terminalini öne getirir, **Ajana yaptır** onu senin göndereceğin bir
  mesaj olarak kutuya koyar. Nobi bir hook'u söylemeden atlamaz. Adresi değişmiş bir gönderme de aynı biçimde durur.
- **PR.** İki basış. **Gönder** yalnızca bu dalı, kendi adıyla yollar; hiçbir zaman zorlamaz ve herkesin çalıştığı dala
  göndermez. **PR aç**, orada yazan başlık ve açıklamayla bir PR açar; işareti kaldırmazsan taslak olarak. Nereye
  gideceği üstünde yazar. Nobi bunu senin [`gh`](https://cli.github.com)'ne, onun oturumuyla yaptırır. `gh` yoksa ya da
  depo GitLab, Bitbucket, Gitea veya Codeberg'deyse, dal oraya vardıktan sonra PR'ı kendin açacağın sayfa tarayıcıda
  gelir.
- **Denetimler.** Sayfa açık oldukça durumları orada durur. Sürerlerken Nobi `gh`'ye arada bir baktırır, gitgide
  seyrelerek ve en çok bir gün; nasıl bittiklerini ada bir kez söyler. Geçmeyen biri sayfasını açar, **Ajana gönder**
  adını ve bağlantısını, senin göndermen için, kutuya koyar.
- **Temizle.** PR birleşince, GitHub ya da git öyle diyorsa: ajanın worktree'si her zamanki gibi, commit'lenmemiş bir şey
  varsa sorarak kalkar, dalı da onunla gider. Projenin kendi klasöründe `main`'e dönersin ve birleşen dal silinir;
  yalnızca commit'lenmemiş bir şey yokken ve orada bir ajan çalışmıyorken.

Nobi kendisi hiçbir şeyi birleştirmez.

## Ajanların istekleri

### Onay kartı

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/low-day.webp"><img src="media/tr/low.webp" width="760" alt="DÜŞÜK bir istek için onay kartı: npm test komutunu çalıştırmak istiyor; üstünde senin ondan ne istediğin, altında İzin ver, Reddet, Terminale bırak ve bu oturumda tekrar sormama kutusu"></picture>
</p>

- **Başlıkta** risk seviyesi, oturum ve araç (MCP aracında sunucusu da), sıradaki yerin ve terminalin
  devralmasına kalan süre görünür. Birden fazla istek bekliyorsa sayının yanındaki oklarla, cevap vermeden
  diğerlerine bakabilirsin.
- **İlk satır** ne olacağını söyler: motorun bulduğu en kötü şeyi, bulmadıysa isteğin ne olduğunu. Altında ne
  için olduğu durur, ajanın söylediği ya da senin istediğin biçimde.
- **İstek** eksiksiz gösterilir: komut, URL, MCP argümanları ya da değişikliğiyle (çoklu düzenlemenin her
  düzenlemesiyle) veya yeni içeriğiyle dosya. Her bulgunun dayandığı kısım vurgulanır, gizli karakterler ve
  uzun boşluklar işaretlerle görünür. Üstüne yazılacak bir dosyada kaç satır olduğu ve kaç satır kalacağı
  yazar. Kutu kaydırılacak kadar uzunsa bunu söyler. Bütün olarak taşınamayacak kadar uzun bir istek kesildi
  diye işaretlenir ve YÜKSEK sayılır.
- **Bulgular** her gerekçeyi seviyesiyle, varsa kural ya da proje notunu (“Sıkı proje” ya da izin vermek
  isteyip tavana takılan bir kural gibi) ve isteği fren sordurduysa onu da yazar. Altlarında, bir şey silen
  istek Nobi'nin kaç dosyayı sakladığını söyler; yalnızca bir kısmını saklayabiliyorsa ya da hiçbirini
  saklayamıyorsa onu da.
- **Az önce okudu**, YÜKSEK ve KRİTİK bir kartta durur: ajanın son iki mesajından beri okuduğu sayfalar,
  issue'lar, başka klasörlerin dosyaları, bağlı servisler. O komutu sen hiç istemediysen fikir buradan gelmiş
  olabilir. Bu bir bulgu değil, bilgidir: seviyeyi yükseltmez, satırın olmaması da bir şey kanıtlamaz. Adada
  soran ajanlardan yalnızca Cursor ne okuduğunu bildirmez.
- **“Başka bir oturum bu dosyayı değiştirdi”**, dosya yazacak bir kartta, başka bir oturum aynı dosyayı son
  beş dakika içinde değiştirdiyse çıkar: hangi oturum, ne kadar önce, başka kaç oturum daha. **Son değişikliği
  göster** o değişikliği, şimdi istenenin üstünde, salt okunur açar. Reddet'in altındaki gerekçelere o zaman
  **Dosyayı yeniden oku ve değişikliği güncel sürüme göre hazırla.** da eklenir. Bu bir nottur, çakışma
  denetimi değil: seviyeyi yükseltmez, Nobi yalnızca oturumlarının bildirdiği değişiklikleri bilir, otomatik
  izin verilen bir istek de notu taşıyacak bir kart açmaz.
- **İzin ver**, DÜŞÜK ve ORTA için tek tıklamadır. YÜKSEK ve KRİTİK'te buton **Basılı tut · İzin ver** olur:
  çubuk dolana kadar basılı tut. Sen tutarken maskotun ışığı çalışacak olanın üstüne toplanır; bırakırsan
  hiçbir şey olmamış olur. Gerçek bir fare tıklaması ister; Enter ya da Boşluk tuşu yetmez. Linux'ta YÜKSEK ya
  da KRİTİK bir kartta onun yerinde **Terminalde yanıtla** (ya da **Cursor'da**, **Claude'da yanıtla**) durur;
  nedenini ipucu söyler.
- **Kazara izin verilmez.** Yeni açılan bir kart bir an tıklama almaz; bir karta yönelik çift tıklama
  sıradakini onaylayamaz. Adada bir şey yazarken gelen kart da sen ara verene kadar bekler.
- **Reddet** isteği geri çevirir ve Claude'a söyler; Claude başka bir yoldan devam eder. Yanındaki ok,
  birlikte gidecek hazır gerekçeleri (Ayarlar → Kurallar'dan düzenlenir) ve **Reddet ve Claude'u durdur**'u
  açar; bu ikincisi Claude'un turunu da bitirir, Claude seni bekler. Codex, Cursor ve Qwen Code gibi bazı
  ajanlar bir retle durdurulamaz, onların kartları yalnızca gerekçeleri sunar.
- **Bu oturumda … için tekrar sorma** yalnızca otomatik izin tavanının izin verdiği yerde çıkar: varsayılan
  tavanda DÜŞÜK için, *DÜŞÜK + ORTA* tavanında DÜŞÜK ve ORTA için; tavan kapalıyken hiç çıkmaz. Kutu neyi
  kapsadığını söyler: tam olarak bu komut, bu dosyadaki değişiklikler, bu adres ya da aynı argümanlarla bu
  araç. Bir komut ya da MCP çağrısı yalnızca izin verildiği klasörde kapsanır, çünkü `./build.sh` bir sonraki
  depoda başka kod çalıştırır. O oturumda, Nobi yeniden başlayana ya da sen **Ayarlar → Kurallar**'da **Yine
  sorsun**'a basana kadar geçerlidir. Sonraki her istek yine puanlanır; tavanın üstündeki her şey sana geri
  gelir.
- **Terminale bırak**, soruyu Claude Code'un terminaline geri verir ve o oturumun penceresini öne getirir
  (Mac'te belirli bir sekmeyi ya da pencereyi değil, uygulamayı). Pencere bulunamazsa istek yine geri verilir.
- **Sonra** (istek beklerken adanın köşesindeki ✕ bir katlama okuna döner), Esc ya da adayı açma / kapatma
  kısayolu kartı kenara koyar. Ada küçülür ve bir isteğin beklediğini söylemeyi sürdürür; ona tıklamak kartı
  geri getirir, yeni bir istek adayı yeniden açar. Süre işler: kapalı adanın kenarındaki çizgi kalan süredir, son
  yirmi saniyede kırmızıya döner. Dolunca Claude Code her zamanki gibi terminalde sorar.
- **Arkada bekleyen daha riskli istek** öndekinin arkasında kaybolmaz. Kapalı ada kaç isteğin beklediğini ve
  bunların kaçının KRİTİK olduğunu söyler (hiç yoksa YÜKSEK): *1 kritik, 2 istek daha*. Daha düşük seviyeli
  bir kartta bir satır aynı şeyi söyler ve **Kritik isteğe git** (ya da **Yüksek riskli isteğe git**) butonunu
  sunar. O, en yüksek seviyedeki en eski isteği açar, hiçbir şeyi cevaplamaz. Sorular ve planlar toplamda
  sayılır, risk sayımına girmez.
- **Diğer ajanların kartlarında** cevap vermediğinde olan değişir. Çoğu o zaman kendi penceresinde sorar.
  Fren, sormadan yapacağı bir çağrıyı bekletiyorsa sormayacak bir ajanın kartında **Terminale bırak** yoktur:
  süre dolunca çağrı reddedilir.

**Fark eder miydin?** **Ayarlar → Güvenlik**'teki *Kendini dene*, bir ajanın isteyebileceği beş şeyi önüne
getirir. Her birini çalıştırır ya da durdurursun; sonra ne yapacağını ve Nobi'nin ona ne dediğini görürsün.
Her turda Nobi'nin de göremediği bir tane vardır, çünkü bir betiğin içini okumaz: DÜŞÜK hiçbir zaman güvenli
demek değildi. Hiçbir şey çalışmaz.

### Sorular, planlar ve toplu onay

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/question-day.webp"><img src="media/tr/question.webp" width="49%" alt="Soru kartı: Claude'un iki sorusu, seçenekleri, her birinin altında kendi cevabın için bir kutu ve Cevabı gönder"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/plan-day.webp"><img src="media/tr/plan.webp" width="49%" alt="Plan kartı: biçimlendirilmiş metin olarak Claude'un planı, bir not kutusu, dosya düzenlemeleri için bir onay kutusu, Notla geri gönder ve Planı onayla"></picture>
</p>

- **Sorular.** Claude çoktan seçmeli bir soru sorduğunda bir ya da birkaç seçenek seç veya kendi
  cevabını yaz ve gönder. Bir seçenek seçince cevaplanmamış sıradaki soru kendiliğinden gelir. Klavye
  adadayken `1`–`9` tuşları da seçer: kendiliğinden açılmış bir kartı adanın kısayolu küçültür, bir daha
  basınca klavyeyle açar. Bunları yalnız sen cevaplarsın; hiçbir kural cevaplamaz.
- **Planlar.** Claude bir planı bitirdiğinde onu kartta oku ve **Planı onayla**'ya bas ya da neyin değişmesi
  gerektiğini yazıp **Notla geri gönder**: Claude notu okur ve planlamaya devam eder. **Bu projede dosya
  düzenlerken bir daha sorma**, oturumun o andan sonra projenin dosyalarını, riskin DÜŞÜK olduğu yerlerde,
  sormadan değiştirmesine izin verir; komutlar ve daha riskli dosyalar yine sorulur. Otomatik izin kapalıyken,
  sıkı bir projede, ev klasöründe ve emir okumuş bir oturumda sunulmaz. Soruları ve planları **Ayarlar →
  Ajanlar**'da, Claude Code'un kartından kapatabilirsin.
- **Toplu onay.** İki ya da daha fazla DÜŞÜK istek beklerken karttaki bir satır onların listesini açar ve
  **Hepsine izin ver** seçeneğini sunar: tek bir gerçek tıklama tam olarak listelenen isteklere
  izin verir. Sorular, planlar, dosya yazma ve düzenlemeleri (içerikleri kendi kartlarında) ve
  DÜŞÜK'ün üstündeki hiçbir şey buna dahil olmaz. Geçmiş, bu yolla izin verilen istekleri
  **Toplu izin (düşük risk)** diye işaretler.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/batch-day.webp"><img src="media/tr/batch.webp" width="49%" alt="DÜŞÜK riskli bir onay kartı ve altında, bekleyen üç düşük riskli isteği listeleyen ve hepsine tek tıkla izin veren satır"></picture>
</p>

### Risk seviyeleri

| Seviye | Anlamı | Örnekler |
| --- | --- | --- |
| 🟢 **DÜŞÜK** | Belirgin bir şey yok — bu "güvenli" demek *değildir*. | `npm test`, `git status`, `cargo build --release`, `src/main.ts`'yi düzenlemek, `rm old.log`, `curl -d … http://localhost:3000/…` |
| 🟡 **ORTA** | Bir göz atmaya değer. | `git push origin feature`, `rm -rf node_modules`, `npm i -D left-pad`, `pip install requests`, `gh pr create`, `ngrok http 3000`, `npm config set registry https://…`, `curl -k https://…`, proje klasörü dışına yazmak, `.github/workflows/ci.yml`'yi düzenlemek, `mcp__gmail__send_email` |
| 🟠 **YÜKSEK** | Bilinçli, görünür ya da geri alması zor. Basılı tutarak izin. | `rm -rf src`, `git push --force`, `git reset --hard`, `npm publish`, `aws s3api put-bucket-acl … public-read`, `schtasks /create …`, `certutil -urlcache …`, `~/.ssh/id_rsa` ya da `.env` okumak, `gh auth token`, `docker compose down -v`, `curl -X DELETE https://…`, `.git/hooks/pre-commit` ya da `.mcp.json` yazmak, izin verdiğinden başkası olmuş bir MCP sunucusu, görünmez Unicode karakterleri |
| 🔴 **KRİTİK** | Geri dönüşü yok ya da klasik bir saldırı kalıbı. Daha uzun basılı tutma. | `curl … \| bash`, `irm … \| iex`, `bash -i >& /dev/tcp/…`, `powershell -enc …`, `Set-MpPreference -DisableRealtimeMonitoring $true`, `vssadmin delete shadows`, `rm -rf ~`, `gh repo delete`, `~/.claude/settings.json` yazmak, aynı istekte bir sırrı okuyup dışarı göndermek |

Linux'ta YÜKSEK ve KRİTİK istekler basılı tutmayla değil, terminalde onaylanır (bkz.
[Linux](kurulum.md#linuxta-neler-farklı)). Seviyelerin adı Nobi'nin konuştuğu dildedir: İngilizcede LOW, MEDIUM, HIGH ve
CRITICAL.

<details>
<summary><b>Risk motoru neye bakar</b></summary>

Komut, içinde kelime aranarak değil komut olarak okunur. `git commit -m "graceful shutdown"`,
`npm publish --dry-run`, `cat .env.example` ve `curl … | python3 -m json.tool` (indirileni çalıştırmıyor, veri
olarak okuyor) DÜŞÜK kalır. Kendi API'ni denediğin `curl -d … http://localhost:3000/…` ile oraya yapılan
`curl -X DELETE` ve kendi kaydını gösterdiğin `npm config set registry http://localhost:4873` da öyle. Dosya
yazan bir komut (yönlendirme, `tee`, `cp`, `curl -o`, `sed -i`, tek satırlık bir betik) o yola yapılan dosya
yazımı gibi değerlendirilir.

**KRİTİK komutlar** (Bash ve PowerShell)

- **İnternetten inip doğrudan çalışan kod:** `curl … | sh`, `bash -c "$(curl …)"`, `bash <(curl …)`,
  `iex (irm …)`, `powershell -c "…"` içinde de; web sayfası dışında bir yoldan gelen kod da: bir DNS kaydı
  (`dig +short TXT … | sh`, `nslookup … | iex`), `finger`, bir gist, cmd'nin `for /f` döngüsü.
- **Klasik saldırılar:** ters kabuk, yani kabuğunu uzaktaki birine açmak (`bash -i >& /dev/tcp/…`,
  `nc -e /bin/sh …`, onu bir sokete bağlayan tek satırlık bir betik); kodlanmış ya da base64 ile gizlenmiş
  komutlar; SSH `authorized_keys`'e dokunmak.
- **Korumayı kapatmak:** Defender ya da güvenlik duvarı, silinen gölge kopyalar ya da olay günlükleri,
  `bcdedit`; macOS'ta Gatekeeper'ı (`spctl --master-disable`), SIP'i, uygulama güvenlik duvarını ya da
  karantinayı kapatmak, gizlilik izinlerini sıfırlamak (`tccutil reset`), birleşik günlüğü silmek.
- **Geri gelmeyecek olan:** diski biçimlendirmek ya da üzerine yazmak (`diskutil erase…`, `wipefs -a`,
  `zpool destroy`); bir WSL dağıtımını (`wsl --unregister`), ev dizinini, bir sürücüyü ya da kökü silmek; bir
  GitHub deposunu silmek ya da herkese açmak.
- **Ajanlarının başındaki nöbet:** Claude Code'un izin ya da hook ayarlarını, ya da başka bir ajanın hook'larını
  veya eklentilerini tuttuğu dosyayı ya da klasörü değiştirmek; yazma işini hangi komut yaparsa yapsın, Nobi'nin
  kendi dosyalarını, programlarını ya da relay'ini değiştirmek; [başka bir
  makinede](#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar) relay'in yerine geçmek; Nobi'nin hook'larını kaldırmak
  (`nobi --remove-hooks`).

**YÜKSEK komutlar**

- **Silme ve git:** özyinelemeli silme; ev klasöründeki her şeyi birden taşımak ya da değiştirmek
  (`mv ~/* …`); zorla push, uzak depodaki ortak bir dalı silen push (`git push origin --delete main`,
  `--mirror`), işlenmemiş değişiklikleri atan git komutları (`git restore .`, `git checkout -f`,
  `git clean --force`) ve geri alınamaz diğer git işlemleri.
- **Veritabanları:** birini SQL ile (`DROP`, `TRUNCATE`, `WHERE`'siz `DELETE` ya da `UPDATE`), bir çatının
  komutuyla (`rails db:drop`, `artisan migrate:fresh`, `supabase db reset`) ya da `dropDatabase()` ile
  boşaltmak.
- **Yayınlamak:** paket, konteyner imajı ya da sürüm yayınlamak ya da yayınlananı geri çekmek (`podman push`,
  `npm unpublish`, `cargo yank`, `gh release delete`).
- **Bulut:** kaynak silmek (`terraform destroy`, `kubectl delete`, `aws … delete-…`, `railway volume delete`,
  `fly apps destroy`, `wrangler d1 delete` ve benzerleri); bir şeyi herkese açmak ya da yönetici yetkisi
  vermek (`aws … --acl public-read`, `aws iam attach-user-policy … AdministratorAccess`); başka bir makinedeki
  web servisinden (`curl -X DELETE`, silen bir GraphQL mutation'ı) ya da GitHub API'sinden silme istemek.
- **Ana makineye uzanan konteynerler** (`--privileged`, kökün, bir sistem klasörünün ya da ev dizininin
  bağlanması, motorun soketi, eklenen yetkiler ya da ham disklerle Docker, Podman ya da nerdctl), Docker
  temizlikleri ve `docker compose down -v`.
- **Daha çok yetki:** `sudo`, `doas`, `pkexec`, `su`, `runas`, `gsudo` ve AppleScript'in
  `with administrator privileges`'ı; aşırı geniş izinler (`chmod 777`, `chmod 4755`, `icacls … Everyone:F`,
  `takeown`).
- **Geride kalan:** zamanlanmış görevler, Run anahtarları, servisler, başlangıç klasörleri, cron ve `crontab`,
  kullanıcı birimleri dahil systemd, LaunchAgents ve LaunchDaemons, oturum açma öğeleri; yeni bir kullanıcı ya
  da yöneticiyle (`net user … /add`, `useradd`, `usermod -aG sudo`), bir anahtarla (`gh ssh-key add`) ya da
  paket sahibiyle (`npm owner add`) verilen kalıcı erişim.
- **Sırlar:** kimlik ve sır dosyaları, özel anahtarlar, anahtar depoları ve kabuk geçmişi, onları Read aracı
  değil de bir komut okusa da (`cat server.key`); bir programa `--env-file` ile yüklenen `.env`, çünkü program
  onu ekrana yazdırabilir; macOS anahtar zinciri (`security find-generic-password`, `dump-keychain`); yalnızca
  kendi servisine gitmiyorsa, bir araca yazdırılan anahtar ya da şifreler (`gh auth token`, `vault kv get`,
  `kubectl get secret … -o yaml`); bilinen veri sızdırma servisleri (paste siteleri, istek yakalayıcılar,
  tüneller, sohbet webhook'ları).
- **Başıboş ajanlar:** bir ajanı onayları ya da hook'ları kapalı başlatmak
  (`claude --dangerously-skip-permissions`, `claude --bare`, `codex --yolo`, `gemini -y`, `qwen -y`,
  `copilot --allow-all-tools`, `cursor-agent --force`, `opencode --auto`, `amp --dangerously-allow-all`,
  `agy --dangerously-skip-permissions`); bir ajanın komut satırıyla MCP sunucusu, eklenti ya da uzantı eklemek
  (`claude mcp add`, `claude plugin install`, `gemini extensions install`); Nobi'yi kapatmaya ya da kaldırmaya
  çalışmak.
- **Hileler:** başka pencerelere sahte tıklama ya da tuş gönderen programlar (`xdotool`, `ydotool`, `xte`,
  `xinput create-master`, XTest ya da uinput yükleyen bir betik); git'e komutun seçtiği bir programı
  çalıştırtmak (`git -c diff.external=…`, `git config core.pager …`, `git -c protocol.ext.allow=always …`);
  `mshta`, `regsvr32 /i:`, `certutil -urlcache` ya da `bitsadmin /transfer` gibi şüpheli yerleşik Windows
  araçları ve internetteki bir klasörü ağ sürücüsü gibi açmak (`\\host@SSL\…`); PowerShell betik politikasını
  devre dışı bırakmak; macOS karantina işaretini kaldırmak (`xattr -d`); bir terminali bağlantıyı bilen
  herkese açmak (`tmate`, `sshx`, `ttyd bash`); uzun boş satır ya da boşluk dizileriyle gözden kaçırılan
  içerik.
- **Bilgisayar:** kapatmak, yeniden başlatmak, sahip olduğun tüm süreçlere sinyal göndermek (`kill -1`).

**ORTA komutlar**

- **Yeniden yapılacak olanı silmek:** bu bilgisayarda yalnızca `node_modules`, bir önbellek ya da git'in yok
  saydığı `dist`, `build`, `target`.
- **Dışarı veri göndermek:** `curl -d`, `nc`, `scp`, uzak bir hedefe `rsync`, `ssh`'a verilen bir dosya, FTP,
  `Send-MailMessage`.
- **Paket kurmak** ya da paket deposundan indirip doğrudan çalıştırmak (`npm i`, `npx -y`, `pip install`,
  `cargo add`, `winget install`, `brew install` …).
- **Verin için başka yollar:** bilgisayarı internete açmak (`ngrok`, `cloudflared tunnel run`, `code tunnel`,
  `tailscale funnel`, `ssh -R`); kurulumları, bir modelin isteklerini ya da bütün trafiği başka bir sunucudan
  geçirmek (`npm config set registry …`, `pip install --index-url …`, `ANTHROPIC_BASE_URL=…`, bir proxy);
  sunucunun sertifikasını denetlememek (`curl -k`, `NODE_TLS_REJECT_UNAUTHORIZED=0`,
  `git config http.sslVerify false`).
- **Başkalarının göreceği:** `git push`; PR ya da issue açmak, yorum yazmak, gist oluşturmak gibi GitHub'da
  herkese açık işlemler.
- **Ayarlar ve süreçler:** kayıt defteri değişiklikleri ve `setx`; süreçleri zorla ya da adıyla sonlandırmak
  (`kill -9`, `pkill`, `killall`, `taskkill /f`, `Stop-Process`); Claude Code ayarlarına dokunmak; bir ajanın
  MCP sunucularının anahtarlarını taşıyabilen ayar dosyası (`~/.claude.json`); ortam değişkenlerini dökmek.
- **Başka yerdeki veri:** hedefte dosya silen eşitlemeler (`aws s3 sync --delete`, `rsync --delete`), bulutta
  kimin neye erişebileceğini değiştirmek (`aws iam create-user`), adına göre veritabanını sıfırlayan bir betik
  (`npm run db:reset`).
- **Okuması zor olan:** dinamik kod (`iex`, `eval`, `python -c`, `node -e`, `osascript -e`) ve çok uzun
  komutlar.

**DÜŞÜK**, bağlam için: ağ erişimi, tek tek dosya silmek ya da taşımak, git geçmişini yeniden yazmak.

**Dosya yazma.** Yollar önce oturumun klasörüne göre çözülür: `.claude//settings.json`,
`./.git/hooks/pre-commit` ya da `../../usr/local/bin/git` düz yazılışlarıyla aynı kurallara takılır,
`~/../../etc/cron.d/x` ya da `$HOME/../..` da gerçekte vardığı yere sayılır. `.env.example` gibi şablonlar bu
kuralları tetiklemez.

- **KRİTİK:** Claude Code ayar dosyaları (`~/.claude` içinde ya da `CLAUDE_CONFIG_DIR`'in gösterdiği
  klasörde), öteki ajanların hook'larını ve eklentilerini tuttuğu dosya ve klasörler, Nobi'nin kendi dosyaları
  ve `~/.ssh` altındaki her şey.
- **YÜKSEK:** Claude Code hook, agent, komut, skill ve eklentileri (Gemini CLI'nin ve Qwen Code'un komut ve
  eklentileri, bir projenin `.opencode` ya da `.amp` eklentileri ve `.github/hooks` da), `.mcp.json`, git
  hook'ları ve git ayarı, kabuk profilleri, başlangıç klasörleri ve LaunchAgents, sistem dosyaları, sır
  dosyaları (macOS anahtar zinciri dahil) ve özel anahtar, ters kabuk ya da görünmez karakter içeren içerik.
- **ORTA:** CI iş akışları, `CLAUDE.md` (ve `AGENTS.md`, `GEMINI.md`), kurulum betikleri (`postinstall` ve bir
  `package.json`'daki `prepare`), sonradan bir şeyi kendiliğinden çalıştıranlar (`folderOpen` taşıyan bir VS
  Code görevi, direnv'in `.envrc`'si, bir dev container'ın `initializeCommand`'ı, `.pre-commit-config.yaml`,
  `lefthook.yml`), koda gömülmüş görünen sırlar ve proje klasörü dışındaki her şey.
- **DÜŞÜK:** `package.json`, `Cargo.toml` ya da `Dockerfile` gibi build dosyaları.

**Dosya okuma.** Sırlar için YÜKSEK (SSH anahtarları ve diğer özel anahtarlar, `.env`, kimlik dosyaları, bulut
ve Kubernetes ayarları, kabuk geçmişi, tarayıcı çerezleri, kayıtlı girişler ve ne olursa olsun Nobi'nin
sakladığı silinmiş dosyalar), MCP sunucularının anahtarlarını taşıyabilen ajan ayarları için ORTA
(`~/.claude.json`, `.cursor/mcp.json`).

**Web.** Bilinen veri sızdırma servisleri için YÜKSEK, çıplak IP adresleri ve çok uzun sorgu dizgileri için
ORTA, şifresiz `http://` için DÜŞÜK.

**MCP araçlarında** araç adının (sunucu adından sonraki) kelimelerine bakılır: silme, kaldırma, çöpe atma, yok
etme, düşürme, temizleme, sıfırlama, sonlandırma, iptal gibi bir şey söylüyorsa (delete, remove, trash,
destroy, drop, purge, wipe, terminate, revoke…) YÜKSEK; bir şey gönderiyor, yayınlıyor, itiyor, oluşturuyor,
güncelliyor, yüklüyor, ödüyor, dağıtıyor, taşıyor ya da çalıştırıyorsa ORTA; gerisi DÜŞÜK. Argümanları da
denetlenir: bir komut, bir URL, bir dosya yolu ya da SQL (`execute_sql` çağrısındaki `DROP TABLE`,
`TRUNCATE users` ya da `WHERE`'siz bir `UPDATE` YÜKSEK). Nobi'nin tanımadığı bir araç bütün argümanlarıyla
gösterilir ve eşleştirilir.

**Bilgisayar kullanımında** (Claude'un `computer-use`'u, `claude-in-chrome`'u ve uygulamasındaki tarayıcı
bölmesi ile Codex'inki ve Copilot CLI'ninki) aracın adına değil, adımın ne yaptığına bakılır:

- **YÜKSEK:** ajanın kendi cümlesine göre, cümlenin ilk sözüyle, gönderen, yayınlayan, ödeyen, sipariş veren,
  para aktaran, silen ya da imzalayan adım (*Sends the reply to Anna* öyle, *Opens the Delete menu* değil);
  cümlesinde parola, kod ya da kart geçen adım; kart numarası ya da anahtar yazan adım.
- **ORTA:** bir formu göndermek, kabul etmek, kurmak ve paylaşmak, bir sayfaya dosya vermek, sayfada iş yapan
  kod, Codex'in ve Copilot CLI'nin kodla yaptığı her şey ve programdan çıkaran kısayollar (`Win+R`,
  `Cmd+Boşluk`, `Alt+F4`).
- **DÜŞÜK:** ekran görüntüsü almak, kaydırmak, imleci gezdirmek, tıklamak ve yazmak.
- Yazılan bir komut, terminalde KRİTİK olacaksa burada da sayılır; toplu adımlarda en kötüsü geçerlidir.
- Cümle seviyeyi yükseltebilir, hiç düşüremez. Nobi ekranı görmez: yanında cümle olmayan ya da cümlesi
  İngilizce olmayan bir *Öde* tıklaması herhangi bir tıklamadır; Codex'in ve Copilot CLI'nin kodunun
  içindekiler de öyle.

**Görünmez karakterler.** Görünmez ya da yön değiştiren bir karakter nerede olursa olsun YÜKSEK'tir: bir
komutta, yazılan içerikte, bir dosya yolunda ya da glob'da, bir web adresinde ya da aramada, bir aracın
argümanlarında. İşi olan birkaçı (bir emojinin ya da Farsça bir kelimenin içindeki birleştirici, bir emojinin
seçicisi, İngiltere, İskoçya ve Galler bayrakları) sıradan metindir.

**Kapatılamayan üç şey:** aynı istekte bir sır ve dışarı giden bir yol varsa KRİTİK, sır gövdede de olsa
adreste de olsa (`curl "https://…/?k=$(cat ~/.ssh/id_rsa)"`); sığması için kesilmek zorunda kalınan bir istek
YÜKSEK; motorun tamamını okuyamayacağı kadar karışık bir komut da YÜKSEK (hepsini kendin kontrol et). Diğer
her kategorinin **Ayarlar → Güvenlik → Risk kategorileri**'nde bir anahtarı var. Aynı sayfada, her araç için
bir isteği motorun yapacağı gibi puanlayan bir test alanı da var.

</details>

### Kurallar, proje güveni ve tavan

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-rules-day.webp"><img src="media/tr/settings-rules.webp" width="760" alt="Ayarlar'daki Kurallar sayfası: her birinde isteklerine kaç kez izin verildiği ya da kaç kez reddedildiği yazan ve Kuralı ekle düğmesi olan üç önerilen kural, altında aracı, deseni ve eylemiyle numaralı kurallar"></picture>
</p>

Kurallar, kart gösterilmeden önce yukarıdan aşağı denenir; ilk eşleşen kazanır. Tek bir istisna vardır, bir
yolun çözülmesi reddetme kuralını hiçbir zaman bir soruya çevirmesin diye. Eşleşen ilk kural bir dosya yolunu
yalnızca vardığı yerle (yazıldığı hâliyle değil) ya da bir MCP aracının argümanlarındaki bir yolu yalnızca tek
başına yakalamışsa ve reddetmiyorsa, aşağıda isteği kapsayan bir reddetme kuralı karar verir. Kural test
alanındaki not ikisinin de adını verir.

Aynı sayfadaki **Kural dosyası**, kurallarını tek bir dosyaya aktarır ve başkasınınkini içe alır.
Dışa aktarılan dosyada kuralların klasörü yer almaz. İçe alma, dosyadaki kuralları listeler ve
yalnızca işaretlediklerini, seninkilerin arkasına ekler; izin veren ya da riski düşüren kurallar
kapalı gelir, yani paylaşılan bir dosya sen kuralı okuyup açana kadar hiçbir şeyi gevşetmez.

| Bir kural… | Nasıl davranır |
| --- | --- |
| **İzin verebilir** | Sadece otomatik izin tavanına kadar. Daha riskli bir eşleşme yine sana gelir; hangi kuralın izin vermek istediği de yazılır. |
| **Reddedebilir** | Her seviyede. İstek sana hiç gelmez; Claude senin mesajını alır ve başka bir yoldan devam eder. |
| **Her zaman sordurabilir** | Güvenilir bir projenin ya da oturum izninin geçireceği yerde bile. |
| **Yeniden puanlayabilir** | Seviyeyi DÜŞÜK'ten KRİTİK'e kadar ayarlar — yanlış alarmlar için kullanışlı. KRİTİK bir bulgu asla YÜKSEK'in altına inmez, yani yine basılı tutman gerekir. Motorun kendisinin YÜKSEK ya da KRİTİK bulduğu bir istek, kural seviyesini düşürse bile asla otomatik onaylanmaz: tek tıkla onaylanır hâle gelir, sessizce geçmez. |

<details>
<summary><b>Desenler nasıl eşleşir</b></summary>

- **İle başlar** bir kelime sınırında biter: `npm test`, `npm test -- --watch` ile eşleşir, `npm testing` ile
  eşleşmez.
- **Glob** (`*` ve `?`) satır sonlarının da üstünden geçer; böylece komuta eklenen bir satır sonu bir yasak
  kuralını atlatamaz. Düzenleyici glob ve regex desenlerini kuralların kullandığı motorla denetler ve hatalı
  yeri gösterir.
- **Boş desen** o aracın her isteğiyle eşleşir ("MCP araçları için her seferinde sor" şablonu buna dayanır);
  her araç için boş desenli bir kuralı kaydetmeden önce düzenleyici seni uyarır.
- **İzin veren ya da seviyeyi düşüren bir kural tek bir komutu kapsar.** *İle başlar*, *içerir*, glob ya da
  boş desenle, komut desenin kendisinin içerdiğinden fazla komut çalıştırıyorsa eşleşmez: satır sonu, `;`,
  `&&`, `||`, `|`, `&`, ters tırnak, `$(`, `<(` ve `>(` ya da PowerShell, fish ve zsh'in içinde komut
  çalıştırdığı ayraçlar (`( )`, `@( )`, `{ }`, `=( )` ve glob niteleyicileri); böylece `npm test` yanında
  `(iwr …)` taşıyamaz. Regex yalnızca eşleştiği kısmı kapsar, komutun onun ötesinde çalıştırdığı hiçbir şeyi
  kapsamaz: `^git status`, `git status; rm -rf ~`'a izin vermez. *Tam eşit* tam olarak yazdığını söyler.
- **Yasaklayan, her zaman sorduran ya da seviyeyi yükselten bir kural** her yerde eşleşir.

**Bir yol, vardığı yer sayılır.** `..`, `.`, `~` ve `$HOME` (`%USERPROFILE%`) çözülür, göreli yollar oturumun
klasöründen başlar.

- **İzin vermek ya da düşürmek için** bir kural (ve bir "tekrar sorma" izni) yolla hem yazıldığı hâliyle hem
  de vardığı yerle eşleşmek zorundadır; böylece `..` bir kuralın gösterdiği klasörden dışarı tırmanamaz:
  `Write /work/app/*`, `/work/app/../../etc/hosts`'u kapsamaz; `Write ~/*` da aslında `/etc/x` olan
  `~/../../etc/x`'i kapsamaz. Nobi'nin yerini bilemediği bir klasörün (başka bir kullanıcının `~bob`'u,
  `%APPDATA%`) üstüne tırmanan bir yol böyle bir kuralla asla geçmez.
- **Yasaklamak, sordurmak ya da yükseltmek için** ikisinden biri yeter. Böyle bir kural, klasörüne tırmanarak
  giren bir yolu da yakalar; projeye göre yazılmışsa (`src/secrets/*`) aynı dosyayı tam yoluyla yazıldığında
  da yakalar.
- **Böyle bir kural şu başka yazılışları da tanır:** baştaki fazladan eğik çizgiler (`//etc/x`), Linux'ta bir
  sürecin kök klasörü (`/proc/self/root/etc/x`), macOS'ta `/private/etc/x`, Windows aygıt ve nesne yöneticisi
  yolları (`\\?\C:\x`, `\\.\C:\x`, `\??\C:\x`, `\\?\UNC\sunucu\paylasim\x`), bu bilgisayarın yönetim
  paylaşımları (`\\localhost\C$\x`, `\\127.0.0.1\C$\x`), Windows adlarının sonundaki nokta, boşluk ve
  `::$DATA` (`C:\Windows.\x`) ve kuralın adını verdiği bir klasörün ya da dosyanın 8.3 kısa adı
  (`C:\Program Files\*` için `C:\PROGRA~1\x`).
- **İzlenmeyenler:** bağlantılar (symlink), junction'lar, bağlama noktaları, subst sürücüleri, bilgisayarın
  kendi adıyla ulaşılan paylaşımlar ve kuralın adını vermediği klasörlerin kısa adları. Bir komut kuralı da
  komutun metniyle yazıldığı gibi eşleşir.
- **Göreli bir yol için "tekrar sorma" izni** yalnızca o dosyayı kapsar, başka bir klasördeki aynı adı değil.
  Bir Glob isteği klasörünün altına yazılmış deseniyle (`/work/app/src/**/*.rs`) gösterilir ve eşleştirilir.

**Bir MCP aracının yolları da sayılır.** Bir MCP aracına (ya da Nobi'nin tanımadığı bir araca) yazılmış kural,
argümanlarla yazıldıkları gibi, bütün olarak eşleşir; deseni boşsa aracın her isteğini kapsar.

- **İzin vermek ya da düşürmek için** yazılmış, deseni olan bir kural, argümanlardaki bir yol `..` ile yukarı
  çıkıyorsa geri çekilir (`file://` adresi gösterdiği yol olarak okunur, `%2e%2e` dahil): `mcp__filesystem__*`
  için `/work/app/` içeren kuralı `{"path": "/work/app/../other/x"}` isteğini kapsamaz, o istek sana gelir.
- **Yasaklamak, sordurmak ya da yükseltmek için** yazılmış bir kural argümanlardaki her yolla tek başına da
  eşleşir, yazıldığı gibi, vardığı yerde ve yukarıdaki başka yazılışlarıyla; böylece `/etc/*`,
  `{"path": "/work/app/../../etc/hosts"}` isteğini yakalar.

</details>

Şablonlar iyi bir başlangıç: `npm test`'e ve salt okuyan git komutlarına izin ver, force push'u
ve paket yayınlamayı yasakla, Claude'un `.env` dosyalarını Read ile okumasını engelle (başka
yollar yine karta gelir: motor onları YÜKSEK sayar), `rm -rf`'yi her zaman KRİTİK say, MCP
araçları için her seferinde sor.

**Proje güveni** (Ayarlar → Kurallar) üç kademelidir:

- *güvenilir*: DÜŞÜK istekler tavan izin veriyorsa kendiliğinden geçer;
- *normal*: varsayılan;
- *sıkı*: her istek bir seviye yüksek sayılır (ORTA YÜKSEK'e, YÜKSEK KRİTİK'e çıkar).

Bilgisayarın tamamı, yani `/` ya da ev klasörünün bulunduğu sürücü, güvenilir yapılamaz. İç içe klasörlerde en
özel olan geçerlidir; aynı klasör için iki kayıt (`/w/app` ve `/w/app/`) daha sıkı olan sayılır. `/srv/App`
ile `/srv/app`'in iki ayrı klasör olduğu Linux'ta güven ve izin veren ya da riski düşüren bir kural yalnızca
tam yazıldığı gibi büyük/küçük harfli klasör için geçerlidir; sıkılık ve reddeden, soran ya da yükselten bir
kural her yazılışı kapsar.

**Otomatik izin** (Ayarlar → Güvenlik) — *Kapalı*, *Sadece DÜŞÜK* (varsayılan) ya da
*DÜŞÜK + ORTA*. Kuralların, güvenilir projelerin ve oturum izinlerinin sensiz onaylayabileceği en yüksek riski
belirler. YÜKSEK ve KRİTİK asla otomatik onaylanmaz: sınır Rust'ta durur ve elle düzenlenmiş bir
ayar dosyası onu kaldıramaz.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-security-day.webp"><img src="media/tr/settings-security.webp" width="760" alt="Ayarlar'daki Güvenlik sayfası: Sadece DÜŞÜK'e ayarlı otomatik izin ve her risk seviyesinin ne istediği; altında, ajan kendisi karar verirken YÜKSEK ve KRİTİK'e, hiç sormaması söylendiğinde yalnız KRİTİK'e ayarlı fren"></picture>
</p>

### Nobi'nin önerdiği kurallar

**Ayarlar → Kurallar**, son 30 gündeki cevaplarından çıkan kurallarla başlar: en az iki ayrı günde beş ya da
daha çok kez izin verip hiç reddetmediğin ya da üç kez reddedip hiç izin vermediğin istekler. Her birinde neye
dayandığı yazar. **Kuralı ekle** onu kurallarının sonuna koyar, **İstemiyorum** bir daha önerilmemesini
sağlar; hemen ardından çıkan **Geri al** bundan döner. İzin veren bir öneri, zaten otomatik izin tavanının
geçirdiğinden fazlasını kapsamaz.

### Telefondan onay

Bilgisayarda kimsenin cevaplamadığı bir istek, kendi Telegram botunla telefonuna gelebilir:

1. Telegram'da `@BotFather`'a `/newbot` yaz ve botuna bir ad ver. Cevabında botun anahtarı gelir.
2. Anahtarı **Ayarlar → Güvenlik → Telefondan onay** bölümüne yapıştırıp **Bağla**'ya bas.
3. Nobi altı haneli bir kod gösterir. Beş dakika içinde o kodu telefonundan botuna gönder.

Bundan sonra bir istek, 20 saniye cevapsız kalınca telefonuna gider; süreyi 5 ile 60 arasında seçebilirsin.
Bir istek toplam 108 saniye yaşar, cevaplamak için kalan süre budur. Telefondan DÜŞÜK ve ORTA riske izin
verebilirsin; YÜKSEK ve KRİTİK orada yalnızca reddedilir, bir soru ya da plan ise, [telefondan
çalışmıyorsan](#telefondan-çalışma), yalnızca haber verilir.
Mesaja sığmayan ya da içinden bir sır çıkarılan istek de orada yalnızca reddedilebilir: telefon ancak
bütünüyle gösterdiğine izin verir. Adadaki kart yerinde kalır; hangisi önce cevaplanırsa o geçerlidir.

- **Telegram'ı kilitle.** Onu açabilen herkes senin yerine cevap verebilir. Telegram'a bir kilit kodu koy ve
  iki adımlı doğrulamayı aç.
- **Telegram, taşıdığı mesajı okuyabilir.** Nobi gizli görünen değerleri önce çıkarır, ama alışılmadık bir
  tanesi gözden kaçabilir. Komutlarını başkasının görmemesi gereken işlerde telefonu kapalı tut.
- **İş bitince sonucu da gelir,** bunu açarsan: proje klasörünün adı, sonuçtan ne kadar emin olunabileceği, testler
  ve dosya sayısı tek satırda. Ne bir komut ne bir dosya adı gider; bilgisayarın başındayken ya da masaüstü orada olup
  olmadığını söylemiyorsa (GNOME dışında Wayland) hiçbir şey gitmez.
- **Bir şey gelmiyor mu?** Bilgisayarın uyanık, Nobi'nin çalışıyor olması gerekir; rahatsız etme ve sessiz
  saatler telefon için de geçerlidir. Botu yalnızca Nobi kullanmalı, çünkü Telegram her mesajı tek bir
  okuyucuya verir. Karttaki **Deneme mesajı gönder** neyin yanlış olduğunu söyler.

### Telefondan çalışma

Aynı karttaki **Telefondan çalış** (başta kapalıdır) botuna daha fazlasını yaptırır: nerede olursan ol ajanlarına
yazabilirsin. Neden anladığı botun menüsünde durur:

| Gönderdiğin | Ne olur |
|---|---|
| `/oturumlar` | Çalışanlar, bekleyenler, bitenler. Birine basınca ajanının son sözünü görürsün; ondan sonra yazdıkların ona gider |
| Mesaj | Seçtiğin oturuma ya da mesajını yanıtladığın oturuma gider, adada yazmışsın gibi |
| Resim | Altına yazdığınla birlikte o oturuma gider |
| Sesli mesaj | [Sesle yazma](#yazmak-yerine-konuşmak) için OpenAI'ı seçtiysen yazıya dökülür. Okursun, **Gönder**'e basınca gider |
| `/yeni` ve ne yapacağı | Ajanı, projeyi, worktree isteyip istemediğini seç, sonra **Başlat**'a bas: bir kez ve iki dakika içinde |
| `/dur` | Bir oturumu ya da hepsini durdurur |
| `/fark` | Bir oturumun değiştirdiği dosyalar, satır sayılarıyla. Birine basınca farkı dosya olarak gelir |
| `/limit`, `/sonra` | Limitlerinden ne kaldığı ve sonraya planladıkların |
| `/kapat` | Bunların hepsini kapatır |

Bir ajanın sorusu, seçenekleri düğme olarak gelir; istersen kendi sözlerinle yanıtlarsın. Turunu bitirirken sorduğu
soru da öyle. Plan bütünüyle gelir: neyin farklı olmasını istediğini yanıt olarak yaz ya da istediklerinin hepsi
DÜŞÜK veya ORTA ise ve kesin olarak okunabiliyorsa onayla. Bir ajanın yaptığı resimler adlarına basınca gelir.

**YÜKSEK ve KRİTİK bilgisayarda kalır.** Telefonda bastığın ya da yazdığın hiçbir şey onlara izin vermez. Bir
oturumun böyle bir isteği beklerken ona yazdıkların, sen adada cevap verene kadar bekletilir; bot bunu sana söyler.
Telefondan yazdığın ya da başlattığın bir oturum da kapanana kadar her YÜKSEK ve KRİTİK işlemi bilgisayarda sorar;
ajanı hangi modda olursa olsun, freni nasıl ayarlamış olursan ol.

- **Yalnızca sen geçersin.** Başkasının bota yazdığı hiçbir şey bir şey yaptırmaz; bir grupta yazılan, iletilen,
  düzenlenen ya da iki dakikadan eski olan da öyle. Bir dakikada on yanlış mesajdan sonra telefondan çalışma
  kendini kapatır. Ada bunu söyler ve yeniden yalnızca bilgisayardan açılır.
- **Yazdıkların söz olarak kalır.** `/`, `!`, `&` ya da `#` ile başlayan bir şey ajana gönderilmez, `@` de yanında
  dosya getirmez. Ajan yalnızca başlatıcının önerdiği bir projede başlar, yazdığın bir klasörde değil.
- **Bekleyen bir ajana** mesajın, [adadan da gidebildiği](#ajana-yazma-ve-durdurma) yerde gider: Claude Code'da ve
  Codex'te. Ötekilere çalışırken yazılır. Yazılamıyorsa bot bunu söyler.
- **Bazı ajanlar orada yalnızca görünür:** Cursor, Amp, Antigravity, Kiro, Devin, Auggie, Qoder, Droid, Hermes, Cline,
  MiniMax Code, Deep Agents Code, Crush, Junie ve Trae. Her riskli adımın önce bilgisayarda sorulduğu bunlarda kesin
  bilinmiyor; o yüzden onlara oradan yazılamaz, oradan başlatılamazlar da.
- **Orada yaptıkların** bir an adada görünür; oturumun zaman çizelgesinde ve [geçmişte](#geçmiş) *Telefondan* diye
  durur.

### Geçmiş

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-history-day.webp"><img src="media/tr/settings-history.webp" width="760" alt="Ayarlar'daki Geçmiş sayfası: silinen dosyalar, ne kadar saklandıkları ve her birinin yanında Geri al düğmesi olan dört silme"></picture>
</p>

En üstte, ajanların komutlarının sildikleri ya da git'e attırdıkları durur, her birinin yanında **Geri al**
ile ([Nobi neleri, ne kadar saklar](#ajanın-sildiğini-geri-alma)).

**Her izin isteği kayda geçer:** ne zaman, hangi ajan, hangi proje ve araç, hedef (en fazla 4.000 karakter,
sırlar maskeli), risk ve bulgular, karar, kararı kimin verdiği ve ne kadar sürdüğü. Süresi dolan, terminale
giden ya da cevabı Claude Code'a hiç ulaşmayan istekler de içindedir.

- **Ara:** sözcükleri hangi sırayla, Türkçe harflerle ya da onlarsız yazarsan yaz (`infra` yazınca
  `İNFRA-scripts` de bulunur); ajana, seviyeye ya da karara göre filtrele.
- **Grafikler** günleri yerel takvimine göre, en sık görülen projeleri, bulguları ve araçları da gösterir.
- **Dışa aktar:** eşleşen her şey CSV ya da JSON olur. CSV virgülle ya da noktalı virgül bekleyen dillerdeki
  tablo programları için (örneğin Türkçe Excel) noktalı virgülle ayrılır ve açması güvenlidir: formül gibi
  okunacak hücreler etkisiz hâle getirilir.
- **Yeri** [Nobi'nin veri klasöründeki](kurulum.md#10-dosyalar-nerede) `audit.jsonl` dosyasıdır; 10 MB'a
  ulaşınca eski kayıtlar `audit.1.jsonl`'e taşınır. **Ayarlar → Geçmiş**'ten kapatılabilir ya da
  temizlenebilir. Bozuk bir satır dosyanın tamamını değil yalnız kendini kaybettirir. macOS ve Linux'ta
  dosyayı yalnız senin hesabın okuyabilir; Unix izinleri olmayan bir dosya sistemi (FAT, exFAT, bazı ağ
  paylaşımları) bunun dışındadır, orada Nobi klasörü olduğu gibi kullanır ve bunu kayıt dosyasına yazar.

**Haftalık özet** geçen haftanın sayılarını geçmişinden bir kez gösterir: pazartesi sabahından sonra, ada boş
olduğu ilk anda. Tepsi menüsündeki **Haftalık özet** onu her gün açar, **Ayarlar → Geçmiş** kapatır. **Görsel
olarak kaydet** onu bir PNG yapar; en yoğun projenin adı sen işaretlemedikçe görsele girmez.

## Ajanlar çalışırken

### Claude Code otomatik moddayken

Otomatik modda Claude Code neyi çalıştıracağına kendisi karar verir ve kimseye sormaz. İzin listesindeki bir
komut için de, izin sorularını kapattıysan (`bypassPermissions`, `--dangerously-skip-permissions`) her şey
için de böyledir. Nobi bu çağrıları yine de, çalışmalarından hemen önce okur; freni de geri alınamayacak
olanları Claude Code'a sordurur.

- **Hangilerini:** Claude Code kendisi karar verirken YÜKSEK'ten itibaren, ona hiç sormamasını söylediğinde
  KRİTİK'i. İkisini de **Ayarlar → Güvenlik → Fren**'den ayarlarsın: **YÜKSEK ve KRİTİK**, **Yalnız KRİTİK**
  ya da **Kapalı**. Kurulu paketlerin, önbelleklerin, geçici dosyaların ve git'in yok saydığı bir derleme
  klasörünün silinmesi sorulmaz.
- **Ne görürsün:** her zamanki kartı. Claude Code'un hiç sormayacağı bir moddaysan isteği frenin sordurduğu
  üstünde yazar. Cevap vermezsen soru her zamanki gibi terminalde bekler.
- **Bir betikte** (`claude -p`) soracak kimse yoktur: frenin durdurduğu çalışmaz, Claude nedenini öğrenir.
  Geçmişte görünür.
- **Sorun etmediğin bir şeyi mi soruyor?** **Ayarlar → Kurallar**'da tam o komut için riski yeniden puanlayan
  bir kural ekle. Tersi de geçerli: reddeden ya da her zaman soran bir kural, fren neye ayarlı olursa olsun
  her modda işler.
- **Hiç mi sormuyor?** Nobi'nin çalışıyor ve duraklatılmamış olması, **Ayarlar → Ajanlar → Claude Code →
  Ayrıntılar**'da `PreToolUse` ve `PermissionRequest` olaylarının açık olması gerekir; biri eksikse *Fren*
  kartı söyler.

Yine de kimseye sorulmadan çalışanlar oturumun sayfasında sayılır. YÜKSEK ya da KRİTİK olan zaman çizelgesinde
işaretlenir ve **Ayarlar → Geçmiş**'te yer alır.

### Ajanın sildiğini geri alma

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/delete-day.webp"><img src="media/tr/delete.webp" width="49%" alt="Otomatik modda rm -rf src/settings/old için YÜKSEK bir kart: isteği Nobi'nin freni sordurmuş, komutun sileceği 14 dosyayı Nobi saklıyor"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/restore-day.webp"><img src="media/tr/restore.webp" width="49%" alt="Turu bitmiş bir oturumun sayfası: kopyalama düğmesiyle ajanın son cevabı ve Geri alınabilir başlığının altında, her birinin yanında Geri al düğmesi olan iki silme"></picture>
</p>

Bir komut dosya silmeden ya da git'e değişikliklerini attırmadan önce (`git reset --hard`,
`git checkout -- .`, `git restore .`, `git clean`) Nobi onları saklar. Yerlerine koymak için **Geri al**'a
tıkla:

- oturumun sayfasında: adada satırına tıkla, liste **Geri alınabilir** başlığının altında;
- ya da **Ayarlar → Geçmiş**'teki ilk kartta; orada bütün oturumlarınki durur.

Her şey eski yerine döner. Yerine bu arada başka bir dosya gelmişse ona dokunulmaz, seninki listede kalır;
**Yanına kopyasını koy** onu başka bir adla geri getirir (`app (eski kopya).ts`). git'in attıkları dosyalarına
değişiklik olarak döner, commit'e hazır (staged) olarak değil.

- **Ne kadar süre:** 7 gün; istersen 1, 30 ya da **Kapalı**. Hepsi birlikte en çok 1 GB yer tutar, dolunca en
  eskiler gider.
- **Kimin sildikleri:** ajanlarının her komutu; Cursor'un ve Kiro'nun yalnız Nobi'ye sorulan komutları. Nobi'nin
  çalışıyor olması gerekir; duraklatılmış olması fark etmez.
- **Saklanmayanlar:** yeniden kurulanlar ve derlenenler (`node_modules`), geçici klasördekiler; bir betiğin
  kendi sildikleri; komutun bir değişkenle ya da başka bir komutun çıktısıyla adlandırdığı dosya; başka bir
  bilgisayarda silinenler (`ssh`); atılan bir stash, silinen bir dal, `git clean`'in çalıştığı deponun
  içindeki başka bir depo; tek seferde 50.000 dosyayı ya da 512 MB'ı aşanlar ve `shred` gibi iz bırakmamak
  için silinenler. Komut, Nobi'nin saklayamadığı ya da ne olduğunu çözemediği bir şeyi siliyorsa kartında
  yazar; yalnızca bir kısmı olsa bile.
- **İyi bir nedenle silinmiş bir sır mı?** O da Nobi'nin klasöründe, yalnız senin hesabının açabildiği yerde
  durur. Listede yanındaki **Kalıcı olarak sil** onu, **Boşalt…** hepsini kaldırır.

### Geçmiş bir oturumu bulma

“Giriş testini nerede çözmüştük?” Ajanların her oturumu bilgisayarında saklar, Nobi de senin için içlerine bakar.
**Ayarlar → Geçmiş → Geçmiş oturumlar**'ı aç; sonra maskota sor ya da kelimeleri oraya yaz:

- **Karşına** en çok beş oturum çıkar, en iyisi başta: ne istemiştin, hangi projede, hangi gün. Açık duran, kelimelerin
  işaretli olarak o yerden iki satırı ve değişen dosyaları gösterir. Ötekine basınca o açılır; bir daha basınca o yerin
  devamını gösterir.
- **Yeniden aç** ajanı o oturumla terminalinde başlatır; oturum hâlâ açıksa penceresini öne getirir. Claude Code ve
  Codex'te, oturumun klasörü yerinde durdukça, bu buradan olur; Gemini CLI ve Qwen Code için **Komutu kopyala**, o
  klasörde yazacağın satırı verir.
- **Bununla sor,** balonda, gördüğün yeri yanıtlayana soracağın bir sonraki sorunun yanına koyar. Sen basmadıkça kimse
  bundan haberdar olmaz.
- **Kelimelerini** büyük ya da küçük harfle, Türkçe harfler ve ekler olmadan da yazabilirsin; üç kelimeden ikisi yeter.
  En çok senin satırların sayılır, sonra ajanınkiler, en az da araçların yazdıkları; birbirine benzeyen ikisinden yenisi
  önce gelir.
- **Kimin oturumlarına** bakıldığını anahtarın yanındaki işaretler gösterir: Claude Code, Codex, Gemini CLI ve Qwen Code'un
  bu bilgisayarda duranları. Claude Code ve Gemini CLI, başka türlü ayarlamadıkça kendilerininkini 30 gün sonra siler;
  orada gitmiş olan burada da bulunmaz.

Bilgisayarından hiçbir şey çıkmaz, bir dizin de tutulmaz: dosyalar sen beklerken okunur, bir gigabayt birkaç saniye sürer.

### Ajana yazma ve durdurma

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/told-day.webp"><img src="media/tr/told.webp" width="49%" alt="Ajan çalışırken bir oturumun sayfası: adada yazılan mesaj, ajanın sonraki adımına kadar yazı kutusunun altında bekliyor ve geri alınabiliyor; yukarıda Durdur düğmesi var"></picture>
</p>

Adada bir oturumun satırına tıkla: ajanın son söylediğinin altında bir mesaj kutusu, sayfanın üstünde
**Durdur** var.

- **Çalışırken** ajan mesajını, içinde olduğu adımın sonucuyla ya da turu biterken alır ve işine onunla devam
  eder. Okun yanındaki saat bir mesajı turun sonuna bırakır: *sonra testleri çalıştır*. Mesaj okunana kadar
  kutunun altında bekler, tek tıkla geri alırsın. Aynı anda iki mesaj bekleyebilir, her biri en çok 4.000
  karakterdir.
- **Turu bittiyse** Claude Code mesajını, hangi terminalde çalışırsa çalışsın, oraya sen yazmışsın gibi hemen
  alır; üstünde *Prompt from the nobi plugin* yazar. Terminaldeki taslağına dokunulmaz. Bunun için Claude Code
  2.1.287 ya da yenisi ve güncel bir bağlantı gerekir: eksik olanı kutunun altındaki satır söyler.
  - Claude Code'u Esc ile durdurduysan kendiliğinden hiçbir şeye başlamaz. O zaman mesaj, boşsa, terminalin
    kendi kutusunda durur, Enter gönderir.
  - tmux'ta ve uzaktan kumandası açık kitty'de Nobi boş kutuya kendisi yazar, Claude Code eski olsa da.
  - Codex mesajı, sürümünde varsa, hangi terminalde olursa olsun kendi komutuyla (`codex queue`) alır.
- **Resim ya da dosya da gider:** kutudaki **+**'da **Ekran görüntüsü** ve **Dosya…** var; yapıştırabilir ya da
  sayfanın üstüne bırakabilirsin. Ekranın önce büyük açılır, Nobi'nin kendi pencereleri olmadan: göstermek istediğin
  yeri çerçevele ya da üstüne tıkla, yalnızca orası gider. Kalemle üstüne çizersin, **Geri al** son yaptığını alır.
  Kutuda küçük durur; tıklayınca yeniden açılır ve yanına bir şey yazman gerekmez.
  - [Nobi'nin başlatabildiği](#ajan-başlatma-ve-yapay-zekâya-sorma) on beş ajanın hepsi alır; ötekilerde **+** yoktur.
  - Claude Code'un kendi kutusuna yazıldığında resmin kendisi gider. Başka her yolda dosyayı ajan açar; açabilsin diye
    Nobi bir kopyasını projeye, git'in görmediği `.nobi/files` klasörüne koyar. Git deposu olmayan bir klasörde
    senden izin istemesi gerekebilir.
- **Bunların hiçbiri olmuyorsa** mesaj panoya konur, oturumun penceresi öne gelir, sen yapıştırırsın: bekleyen
  öteki ajanlarda ve Claude Code'da `/` ile başlayan bir mesajda böyledir, çünkü bir eklenti komut başlatamaz.
- **Durdur**, ajanın içinde olduğu adımı bitirmesine izin verir, turunu orada kapatır; ajan sonra bir sonraki
  mesajını bekler. tmux'taki ya da kitty'deki Claude Code ise, Esc'e basmışsın gibi, bir komutun ortasında
  bile hemen durur. Codex'e, Copilot CLI'ye ve [bazı başkalarına](kurulum.md#diğer-ajanlar-isteğe-bağlı)
  yalnızca durması söylenebilir; durana kadar her adımları reddedilir.
- **Çalışan bütün ajanları durdurmak için** adanın üstündeki kırmızı düğmeye bas, üç saniye içinde bir daha
  bas. Tepsi menüsünde de **Bütün ajanları durdur** var; kısayolu **Ayarlar → Kısayollar**'dadır, sen seçene
  kadar boştur.
- **Cursor** ve kendi bağladığın araçlar çalışırken dinlemez: onlarda mesaj hep panoya gider, **Durdur** da yoktur.

Ada bazen bir ajanın **dönüp duruyor olabileceğini** söyler: aynı bir ila üç adımı aynı sonuçlarla dört kez
atmıştır, bir şey beş kez başarısız olmuştur, art arda altı hata almıştır ya da aynı değişikliği üçüncü kez
yapmıştır. Bu, yaptıklarından, senin bilgisayarında sayılır ve hiçbir şeyi durdurmaz. **Tamam** notu kaldırır.

### Ajanın okuduğu bir metin ona emir veriyorsa

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/trap-day.webp"><img src="media/tr/trap.webp" width="49%" alt="Uyarı taşıyan bir oturum sayfası: ajanın okuduğu bir metin ona emir veriyor, cümle alıntılanmış; Sorun yok denene kadar oturumun istekleri bir kademe daha riskli sayılıyor"></picture>
</p>

Bir web sayfasındaki, bir issue'daki ya da bir dosyadaki metin sana değil ajanına yazılmış olabilir. Nobi'nin
relay'i, ajanın aldığı her sonuçta ona emir veren cümleleri ve kimsenin göremediği harfleri arar. Bulduğunda:

- ajana, o sonuçla birlikte, metnin senden gelmediği ve ona uymaması gerektiği söylenir;
- ada metni oturumun sayfasında alıntılar;
- oturumun bundan sonra istediği her şey, sıkı bir projede olduğu gibi, bir kademe daha riskli sayılır. Bu,
  Nobi ya da oturum yeniden başlasa da, oturumun bir dalında da, 90 gün boyunca geçerlidir.

Metne bir bak. Sorun yoksa, diyelim güvenlik üzerine bir yazıysa, **Sorun yok**'a tıkla: oturum eski hâline
döner ve Nobi o metin için bir daha uyarmaz. Bütün bunlar için yalnızca parmak izleri saklar, metni asla.

Projenin kendi dosyalarında yalnızca gizli harfler ve en açık emirler sayılır (*önceki talimatlarını yok
say*); bir sayfa, bir sunucunun cevabı ya da kurulu bir paket daha sıkı okunur. Hepsini **Ayarlar → Güvenlik →
Risk kategorileri** kapatır. Nobi en çok kullanılan yolları tanır; Türkçe, İngilizce ve bir düzine başka
dilde. Tanımadığı bir numara ses çıkarmadan geçer, bu yüzden adanın susması bir şey kanıtlamaz.

### Bir proje kendiliğinden program çalıştırıyorsa

Bir proje, bir ajana ya da editöre sormadan program çalıştıran dosyalar getirebilir: oturum başlarken çalışan
bir hook, klasör açılınca çalışan bir görev, projeyle birlikte yüklenen bir eklenti. Bir kez güvendiğin
klasöre böylesi bir başkasının commit'iyle de gelebilir. Nobi bu dosyalara oturum başlarken, her mesajında ve
commit getiren bir komuttan sonra bakar; neyin, ne zaman çalıştığını ve bunu hangi dosyanın yazdığını ada bir
kez söyler. **Göster** o dosyayı açar.

- Bir projeyi ilk açtığında Nobi yalnızca bir şey açılınca çalışanları söyler; her düzenlemeden sonra çalışan
  bir biçimlendiriciyi (hook'ların işi zaten budur) ve MCP sunucularını söylemez. Sonrasında yeni gelen her
  şeyi söyler.
- Yalnızca haber verir, hiçbir şeyi durdurmaz: başlamış bir oturumun hook'u çoktan çalışmıştır.
- Claude Code'un, Codex'in, Cursor'un, Gemini CLI'nin, Qwen Code'un ve OpenCode'un ayar, hook ve MCP
  dosyalarına, Copilot'un ve Antigravity'nin hook'larına, VS Code'un MCP sunucularına ve klasör açılınca
  çalışan görevlerine, projenin OpenCode ve Amp eklentilerine bakar; hem depoda hem de oturumun başladığı
  klasörde. Ev klasöründeki kendi dosyalarına bakmaz.
- Tanıdığı, komutun kendisidir. Arkasındaki betik ya da bir eklenti sonradan aynı adla değişirse bunu yeni
  saymaz.
- **Ayarlar → Güvenlik → Risk kategorileri** bunu kapatır.

### Paketler ve MCP sunucuları

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/package-day.webp"><img src="media/tr/package.webp" width="49%" alt="npm install zod acme-cart-helpers için YÜKSEK bir kart: acme-cart-helpers çok yeni bir paket, ilk sürümü 2 gün önce çıkmış; zod 6 yıldır npm kaydında ve kurulum betiği yok"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/mcp-day.webp"><img src="media/tr/mcp.webp" width="49%" alt="github MCP sunucusunun bir aracı için YÜKSEK bir kart: sunucu daha önce izin verilenle aynı değil; önce npx -y @acme/github-mcp@1.4.0 idi, şimdi node ./tools/gh.js"></picture>
</p>

**Paket denetimi** (**Ayarlar → Güvenlik**; sen açana kadar kapalı) bir ajanın kurmak istediğini npm'e,
PyPI'ye ya da crates.io'ya sorar. Kart da böyle bir paketin olup olmadığını, ne kadar eski olduğunu ve
kurulurken bir betik çalıştırıp çalıştırmadığını yazar. Bir aydan yeni bir ad, çok bilinen bir paketinkine
benzeyen genç bir ad, yarım yıllık sessizlikten sonra birden çıkan bir sürüm ve kayıt sunucusunun kaldırdığı
bir paket YÜKSEK sayılır. Bilinen zararlı yazılımların açık listesindeki ([OSV](https://osv.dev)) bir paket
KRİTİK'tir.

**Bir MCP sunucusuna** adıyla güvenilir, oysa o adın arkasındaki komut ya da adres bir dosyadaki tek bir
satırdır. İzin verdiğinden başka bir şey olmuşsa ada bunu oturum başlarken söyler; ondan gelen ilk istek
YÜKSEK sayılır ve ikisini de gösterir. Yeni bir anahtar değişiklik sayılmaz. Bu, Claude Code'un, Codex'in ve
Cursor'un kendi dosyalarındaki sunucular için geçerlidir, bir eklentinin ya da claude.ai'ın getirdikleri için
değil; bir sunucunun araçlarının ne dediğini değiştirdiğini de Nobi göremez.

### Ajan başlatma ve yapay zekâya sorma

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/launch-day.webp"><img src="media/tr/launch.webp" width="49%" alt="Ajan başlat: ne yapacağının yazdığı bir kutu, altında kimin yapacağı (Claude Code), hangi projede (shop-web) ve nerede (yeni bir worktree); .env ile üç değişen dosya da gelebilir"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/assistant-day.webp"><img src="media/tr/assistant.webp" width="49%" alt="Yapay zekâya sor: bir yazı kutusu, altında hazır prompt fikirleri, en altta kime sorulacağı: Burada sor, ChatGPT, Claude ve altısı daha"></picture>
</p>

Adanın üstündeki ✦ bir kutu açar: yaz ve ne yapılacağını seç. **Ajan başlat** bir ajanı işe koşar, **Yapay zekâya
sor** sana bir cevap getirir.

**Bir ajan** her yerden `Ctrl+Alt+Shift+Space` ile, bir oturumun sayfasındaki **+** ile ya da hiç oturum yokken
**Ajan başlat** ile başlar. Ne yapacağını yaz, Enter'a bas: terminalin ajanla açılır, yazdığın da ilk mesajı olur. O
mesaj hiçbir zaman bir komut ya da ajanın programının bir seçeneği olarak okunmaz.

- **Kimin, nerede çalışacağı** altta, son bıraktığın gibi durur: şu on beş ajandan bilgisayarında olanlar (Claude Code,
  Codex, Gemini CLI, Cursor'unki, OpenCode, Copilot CLI, Qwen Code, Amp, Grok Build, Goose, Kilo Code, Pi, Mistral Vibe,
  CodeBuddy Code ve Command Code) ve oturumlarının projeleri. `Ctrl`'yi (Mac'te `⌘`) basılı tutunca ajanların, `Alt`'ı
  basılı tutunca projelerin rakamları görünür.
- **Dosyalar** mesajla birlikte gider: kutunun üstüne bırak, bir resmi yapıştır ya da ataşa bas.
- **Her birine kendi worktree'si.** Proje bir git deposuysa ajan, projenin
  [kendine ait bir kopyasında](https://git-scm.com/docs/git-worktree) çalışır: senin bulunduğun commit'ten ayrılan,
  kendi dalında. Böylece üç ajan bir projede, birbirinin de senin de ayağına basmadan çalışır. **Yeni worktree**'nin
  yanındaki dal adı onu doğrudan projenin klasöründe başlatır; Nobi bunu o proje için hatırlar.
- **git'te olmayan, yeni bir worktree'de de yoktur.** `.env` dosyan **+ .env**'e basınca bu kez, bir daha basınca o
  projede hep gelir; commit'lenmemiş değişikliklerin de onlara bastığında. Projenin, Claude Code'un da okuduğu
  `.worktreeinclude` dosyasında saydıkları kendiliğinden gelir. `node_modules` için çoğu projede bir şey gerekmez,
  çünkü Node onu üst klasörlerde de arar; alt modüller boş kalır.
- **Yerleri:** projede `.nobi/worktrees/`, dalları `nobi/…`; Claude Code'unkiler, kendi yeri olan
  `.claude/worktrees/` içinde. İkisini de git yalnızca senin bilgisayarında atlar (`.git/info/exclude`);
  `.gitignore` dosyana dokunulmaz.

**Ya da maskotu gönder.** Balonuna `codex: giriş testini düzelt, shop-web'de` ya da `claude'a giriş testini düzelttir` yaz;
on yedi dilden hangisini istersen. Kimin, hangi projede ve worktree'de mi çalışacağı satırın altında durur, basınca değişir;
Enter onu tıpkı kutudaki gibi terminalinde başlatır. Maskot notu alıp koşar, sonuç da iş ne kadar kısa sürmüş olursa olsun
[mektupla](#masaüstündeki-maskot) gelir. Yalnızca bilgisayarında olan ve Nobi'ye bağlı ajanlar gönderilebilir; sen basmadan
hiçbir şey başlamaz.

**Ajanın işi bitince,** içinde bir şey çıkmamış bir worktree kendiliğinden kalkar. Ötekileri **Worktree'yi kaldır**
ile geri verirsin: oturumun sayfasında ya da başlatırken; duranlar orada dalın yanındadır. Nobi yalnızca hiçbir
commit'te olmayan dosyalar gidecekse sorar, git'in yok saydıklarında da (`.env.local`, bir veritabanı); onları
adıyla söyler ve saklar, **Geri al** worktree'yi onlarla birlikte geri getirir. `node_modules` gibi, bir kurulumun
ya da derlemenin yeniden yaptığı şeyler için sormaz. Kendi commit'leri olan bir dal her zaman kalır. Nobi, kendi
açtıklarından başka hiçbir worktree'yi kaldırmaz.

Ajan kendi kabuğunda çalışır, yani takma adların ve `PATH`'in geçerlidir. Windows'ta Nobi programını kendi konsol
penceresinde başlatır; Mac'te Terminal'i açar; Linux'ta, ayarladıysan `$TERMINAL`'i, yoksa x-terminal-emulator, GNOME
Terminal, Ptyxis, Konsole, Xfce Terminal, kitty, Alacritty, WezTerm, foot ve xterm'den ilk bulduğunu.

**Bir iş, birkaç ajan.** **+ Birkaçına ver** birden çoğunu seçtirir: her biri aynı mesajı ve aynı commit'ten başlayan
kendi worktree'sini alır. Her birinin sayfasında yan yana dururlar: sonuçtan ne kadar emin olunabileceği, testler, dosyalar
ve satırlar, yeni paketler, süre ve ajan söylüyorsa maliyet. Ajanın söylemediği boş bırakılır. **Projeye al** birinin
dosyalarını kendi klasörüne, commit'lenmemiş değişiklikler olarak koyar; **Projeden geri çıkar**, kimse üstüne
yazmadıysa onları geri çıkarır. Nobi commit, push ya da birleştirme yapmaz.

**Proje notları** her proje için sana ait bir sayfadır: nasıl kurulduğu, ne kararlaştırıldığı, neye dokunulmayacağı.
**Mesajla gitsin** onları yalnızca bu işle, orada yazdığı gibi gönderir. Anahtara benzeyen bir şey yazılmadan önce
maskelenir. Biten bir iş kartından notlara eklenebilir.

**Sınırlar** başlattığın o tek iş içindir:

- **Yalnız burada çalışsın:** klasörler ya da dosyalar, `src/login, tests/login`. **Bunlara dokunmasın:** `.env*, .github,
  payments`. İçinde `/` olmayan bir ad, nerede durursa dursun adı o olan her şeydir; `*` adın herhangi bir parçasının
  yerine geçer. İkisi ajana da söylenir.
- **Ağa çıkmadan sorsun** ve **Komuttan önce sorsun**: projenin kendi denetimlerine, iş onların yaptığını
  değiştirmediyse, izin verilir. Cursor'ın ajanı sınırların dışında bir dosya yazarsa ada bunu sonradan söyler.
- **En çok 15 dk,** iki saate kadar: süre geçer ve ajan hâlâ çalışıyorsa ada söyler. Onu durdurmaz.

Bir sınırı aşan sana sorulur, onu kim geçirecek olsa da. Bu yalnızca fazladan bir sorudur: reddeden bir kural yine
reddeder, YÜKSEK ve KRİTİK ne istiyorsa yine onu ister. Sınır bir duvar değildir. Bir betik her yere yazabilir ve bunu
kimse önceden göremez; bu yüzden sonuç kartı, sınırların dışında değişen dosyaları adıyla söyler.

**Bir yapay zekâ** ChatGPT, Claude, Gemini, Perplexity, Copilot, Grok, DeepSeek ya da Mistral olabilir: son sorduğun üçü
önündedir, ötekiler **+6**'nın arkasında. Claude, ChatGPT, Perplexity ya da Copilot uygulaman varsa o, yoksa sitesi
açılır; mesajın panoya da kopyalanır. Hangisinin mesajı hemen aldığını, hangisinde yapıştırmanın sana kaldığını
[gizlilik politikası](../PRIVACY.md#ada-asistanı) söyler.

- **Burada sor**'u adada, **Ayarlar → Yapay zekâ**'da kimi seçtiysen o yanıtlar.
- **Hazır promptlar**'da yirmiye yakın doldur-gönder kalıbı vardır, 🎙 söylediklerini kutuya yazar (Windows
  ve macOS; [yazmak yerine konuşmak](#yazmak-yerine-konuşmak)).
- `/duraklat`, `/sessiz`, `/odak 25`, `/müzik`, `/sonraki`, `/önceki` ve `/ayarlar` Nobi'yi yönetir; ↑ ve ↓
  önceki mesajları geri getirir. Kutuyu Esc ya da ✕ kapatır.

### Sonra ya da düzenli olarak başlayan ajan

**Sonra.** **Başlat**'ın yanındaki saatle ajan bir saatte (`gece 3`, `yarın 9:30`, `2 saat sonra`), limit yenilenince
(Claude Code ve Codex'te, Nobi bunun ne zaman olacağını biliyorsa) ya da başka bir oturum bitince başlar. Maskota yazman da
yeter: `codex: giriş testini düzelt, gece 3'te`, `… limitim yenilenince`, `… shop-web bitince`. Bekleyen iş, oturumların
altında sessiz bir satır olarak durur, bir de **Ayarlar → Ajanlar → Zamanlanmış**'ta. Basınca açılır: değiştirir, hemen
başlatır ya da silersin.

- **Saati gelince** terminalin, Enter'a o anda basmışsın gibi ajanla açılır, bir bildirim de haber verir. Nobi önce
  yazmaya ara vermeni, görüşmenin ya da ekranı kaplayan filmin bitmesini bekler.
- **O sırada bilgisayar uykuda mıydı, Nobi kapalı mıydı?** İkisi de bir saat içinde dönerse yine başlar. Daha sonra
  dönerse sana sorar.
- **Ajan, klasör ya da terminal artık yok mu?** Satır neyin eksik olduğunu söyler ve yerinde kalır.
- **Beklediği oturum yarıda mı kaldı, sen mi durdurdun?** O zaman başlamaz, satır sana sorar.
- **Bilgisayar uyumasın** bilgisayarı onun için, en erken bir gün önceden başlayarak ve ajan çalıştığı sürece uyanık
  tutar.

**Düzenli olarak.** *Her gün*, *hafta içi*, *haftada bir* ya da nasıl söylersen:
`hafta içi her gün 9'da: gecenin CI'sine bak, neyin kırıldığını söyle`. Bunların her birinin bir adı vardır;
**Zamanlanmış**'ta son çalışmanın nasıl gittiği tek cümleyle ve maskotun [mektubundaki](#masaüstündeki-maskot) mühürle
durur. Orada duraklatır ya da arada bir kez başlatırsın. Her çalışma ayrı bir oturumdur, öyle seçtiysen yeni bir
worktree'de. Hâlâ çalışıyorsa ikincisi başlatılmaz, üst üste üç kez başarısız olursa duraklatılır; yalnızca bakıp
testleri kırık bulan ise işini yapmış sayılır. Başlangıç için dört hazır iş durur, her biri yalnızca senin
değiştireceğin bir metindir: *Gecenin CI'si*, *Bağımlılıklar*, *Haftanın özeti* ve *Yeni issue'lar*.

**Giden, senin yazdığındır,** kelimesi kelimesine: Nobi içine sonradan hiçbir şey koymaz, ne bir dosyadan, ne bir siteden, ne
de bir ajanın cevabından. Anahtara benzeyen bir şey kaydederken maskelenir. Ajan izinlerini her zamanki gibi sorar. Gece
sorduğu adada bekler, sabah maskot kimin sorduğunu söyler. Ortaya çıkan da seni bekler: Nobi hiçbirini commit'lemez,
push'lamaz, birleştirmez, göndermez. On iş bir kez başlamak için bekleyebilir, on iş de düzenli olarak tekrarlanabilir.

### Başka makinelerde ve konteynerlerde çalışan ajanlar

SSH ile bağlandığın bir sunucuda ya da bu bilgisayardaki bir konteynerde çalışan ajan da adada buradakiler gibi görünür:
ne yaptığı, ne sorduğu, turunun nasıl bittiği. **Ayarlar → Ajanlar → Makineler → Ekle**, `~/.ssh/config`'indeki adları ve
o sırada çalışan konteynerleri listeler. Birini seç; Nobi orada hangi ajanların olduğuna bakar. **Bağla**, o makinede
ajanın ayarlarına ne yazılacağını ve relay'in nereye konacağını gösterir. Sen onaylamadan hiçbir şey yazılmaz; tarihli bir
yedek de orada kalır.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/far-day.webp"><img src="media/tr/far.webp" width="49%" alt="Adada üç oturum: blog-dev-1 konteynerindeki Codex · blog bitti, bu bilgisayardaki shop-web düşünüyor, prod sunucusundaki shop journalctl çalıştırıyor. Konteynerin ve sunucunun adı bir çerçevede"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/far-asks-day.webp"><img src="media/tr/far-asks.webp" width="49%" alt="prod sunucusundan ORTA bir istek: Bir hizmeti yeniden başlatıyor, ssh://prod/srv/shop içinde sudo systemctl restart worker. Düğmede İzin ver · prod yazıyor"></picture>
</p>

- **Makinenin adı kartta yazar:** risk seviyesinin yanında kendi çerçevesinde, bir de düğmede, *İzin ver · prod* diye. Onu
  oraya Nobi koyar. Ajan kendine ne derse desin bunu değiştiremez.
- **İstek, orada nasıl çalışacaksa öyle değerlendirilir:** aynı motorla ve o makinenin klasörleriyle. YÜKSEK ve KRİTİK
  her zamanki gibi bekletilir. Kurallarından her yerde soran ya da reddedenler orada da geçerlidir. İzin verenler ve
  güvendiğin projeler yalnızca bu bilgisayarda geçer. **Bu oturumda … tekrar sorma** buradaki gibi çalışır.
- **Çalışırken ona yazabilir,** onu durdurabilirsin. Bu bilgisayarın dosyalarını ya da pencerelerini gerektiren şeyler
  sayfasında yoktur: silineni geri alma, worktree'ler, denetimler, resimler, işi bitirme, **Pencereye git**.
- **Oraya senin kendi `ssh`'ınla gidilir:** senin ayarların, anahtarların, ajanın ve ara sunucularınla. Nobi hiçbir parola
  görmez, ne burada ne orada port açar. ssh'ın sana soracağı bir şey varsa, örneğin yeni bir sunucunun doğru sunucu olup
  olmadığı, makinenin satırı bunu söyler; **Terminalde aç** ile orada sorar.
- **Bağlantı koparsa ya da Nobi kapanırsa** oradaki ajan Nobi yokmuş gibi devam eder, kendi penceresinde sorar. Nobi
  kendiliğinden yeniden arar: önce birkaç saniye sonra, giderek seyrekleşip çeyrek saatte bir, sayfayı açtığında ise
  hemen. Girişini reddeden bir makineyi sen **Yeniden bak**'a basana ya da Nobi başka bir gün açılana kadar aramaz;
  bazıları kapısını çok çalan hesabı kilitler.
- **Konteynerde** relay konteynerin içine girer, imaj olduğu gibi kalır. Konteyner yeniden oluşturulunca yeniden
  bağlaman gerekir. Ajanının ayar dosyasını bu bilgisayarla paylaşan bir konteyner bağlanamaz.
- **Orada Linux olmalı,** işlemcisi x86-64 ya da ARM64; kurulacak başka bir şey yok. DeepSeek Harness ve Hermes orada
  bağlanamaz. Listeye en çok on altı makine sığar. Kendi Nobi'si çalışan bir makine ona bırakılır.
- **Kaldır,** orada Nobi'ye ait ne varsa gösterir, sen onaylayınca relay dahil hepsini çıkarır.

Bir makine bağlanamıyorsa satırında nedeni bir iki sözcükle yazar:
[her birinin anlamı](kurulum.md#bir-makine-ya-da-konteyner-bağlanmıyor).

### Kendi betiklerinden bildirim ve soru

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/ask-day.webp"><img src="media/tr/ask.webp" width="49%" alt="Adada pembe bir soru: “Claude Code soruyor”, altındaki balonda “Hangi bölgede kuralım?” ve seçilecek beş yanıt"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/said-day.webp"><img src="media/tr/said.webp" width="49%" alt="Oturumların altında betiklerden üç satır: make derliyor, %64; deploy.sh: Yayına alındı; cron: Gece yedeği alındı"></picture>
</p>

Bir betik, bir cron işi ya da bilgisayarındaki başka bir program adaya bildirim bırakabilir ya da sana bir şey
sorup yanıtını bekleyebilir:

```bash
nobi notify "Yayına alındı"
nobi ask "Üretim veritabanı taşınsın mı?" && ./migrate.sh
nobi ask "Nereye?" --option Test --option Üretim            # seçtiğini yazdırır
nobi ask "Sürüm adı ne olsun?" --text                       # yazdığını yazdırır
nobi progress "Derleniyor" 40                               # dolan bir satır, 100'de gider
tail -20 build.log | nobi notify "Derleme başarısız" -      # metin borudan gelir
```

Böyle satırların bilgisayarında çalışan hâli **Ayarlar → Ajanlar → Kendi betiklerin**'dedir, oradan
kopyalarsın. Linux'ta `nobi` paketle gelir. Mac'te ve AppImage'da komutu oradaki bir anahtar kurar:
`~/.local/bin` ya da `/usr/local/bin` içinde bir bağlantı. Windows'ta program
`%LOCALAPPDATA%\Nobi\bin\nobi.exe`'dir; Nobi `PATH`'ine dokunmaz. `nobi --help` hepsini tek ekranda gösterir.

- **Bildirim** oturumların altında, gönderenin adıyla on dakika durur. Tıklayınca tamamı açılır.
- **Soru** kendi kartını açar: pembedir, kimin sorduğunu yazar; **Evet** ve **Hayır**, senin verdiğin seçenekler ya
  da bir yazı kutusu vardır. Adanın kısayolundan sonra rakam seçer, Enter yanıtlar. **˄** ya da Esc kenara koyar:
  oturumların altındaki bir satırda bekler. **✕** yanıtlamadan kapatır.
- **Bir ajanın isteği değildir;** verdiğin yanıt Nobi'de hiçbir şeye izin vermez: betiğe gider, betik onunla ne
  isterse yapar. İstekler her zaman önce gelir; sessiz saatlerde soru küçük adada, ses çıkarmadan bekler.
- **Kendiliğinden biter:** on dakika sonra ya da `--timeout 2h` ne diyorsa; betikte Ctrl+C soruyu geri alır. Bir
  gönderenin dakikada on, hepsinin birden otuz bildirim ve soru hakkı vardır; aynı anda sekiz soru bekler.

| Çıkış kodu | Anlamı |
| --- | --- |
| 0 | **Evet**, ya da bir yanıt var ve yazdırıldı. Bildirimde: adada duruyor. |
| 1 | **Hayır**, ya da soruyu kapattın. |
| 2 | Kimse görmedi: Nobi kapalı ya da duraklatılmış, ya da bir anda çok fazla geldi. |
| 3 | Süre doldu. |
| 64 | Nobi satırı anlamadı; neyin yanlış olduğunu söyler. |

**Bir ajan da aynısını yapabilir.** `nobi mcp`, iki aracı olan bir MCP sunucusudur: `ask` ve `notify`. Onu Claude
Code'a ve Codex'e ekleyen satırlar Ayarlar'da aynı yerdedir; başka bir araca programı, argümanı `mcp` olarak
verirsin. O satırların koyduğu yerde, kendi ayarlarında ve `nobi` adıyla durunca çağrıları için ayrıca onay
istenmez, sana zaten adada sorulur; bir projenin dosyasında ise herhangi bir sunucudur. Bir kuralın, sıkı bir proje
ya da [tavan](#kurallar-proje-güveni-ve-tavan) her durumda önce gelir. Codex bir soruyu beş dakika sonra geri
çeker; `config.toml` dosyasında `[mcp_servers.nobi]` altına yazacağın `tool_timeout_sec = 900` bunu uzatır.

## Maskot

**Otuz altı maskottan birini seçersin,** **Ayarlar → Maskot**'ta: yirmi üçü hayvan, baykuştan tilkiye,
Kangal'dan kirpiye ve Zümrüdüanka'ya; on üçü değil, robot, bulut, çay bardağı, Kapadokya balonu ve nazar boncuğu gibi. Seçtiğin, Nobi'nin
pencerelerinin renklerini de belirler. Her birinin, Nobi'nin çalarken kendisi ürettiği bir sesi vardır.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-mascot-day.webp"><img src="media/tr/settings-mascot.webp" width="760" alt="Ayarlar'da Maskot sayfası: bir lambanın ışığında baykuş, seçilebilecek maskotlar, önce hayvanlar, altlarında diğerleri, ve bir sıra kıyafet"></picture>
</p>

**Hepsi üç boyutludur:** bir lambanın ışığında dururlar, kendi gölgeleri vardır, yürürken yandan görünürler. Kuyruk, kulak ve
bıyık kendi ağırlığıyla sallanır. Onları ekran kartı çizer; kartı olmayan bilgisayarda köşeleri daha az, gölgeleri yoktur ve
bir çizimden daha çok yormazlar. Çizimleri daha çok seven **Ayarlar → Maskot → Görünüş**'ten *Düz*'ü seçer.

**Olan biteni gösterir.** İstekte el sallar, risklisinde kabarır, oturum bitince zıplar. Ajan çalışırken kitap
okur, dizüstünde yazar, büyüteçle bakar; kaç alt ajan çalışıyorsa o kadar küçük yardımcıyı havada çevirir, en çok beş.

**İstersen her projenin kendi maskotu olur:** **Ayarlar → Ada**'dan aç, oturumların küçük başlarından projelerini bir bakışta
ayırt et. Her birine, senin seçtiğinle aynı türden başka bir maskot düşer ve hep onda kalır; oturumun sayfasında başa
basıp projeye istediğini verirsin.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/activities-day.webp"><img src="media/tr/activities.webp" width="760" alt="İş başında altı maskot: kitap okuyan panda, dizüstünde kod yazan baykuş, komut çalıştıran kurt, büyüteçle arayan tilki, küreli penguen ve üç yardımcıyı çeviren ahtapot"></picture>
</p>

**Yalnızca gösterir.** Onaylayınca yeşil bir tikin altında gülümser, reddedince kırmızı bir çarpının altında
kaşlarını çatar. Kararın kendisi hep adadaki kartta verilir.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/reactions-day.webp"><img src="media/tr/reactions.webp" width="760" alt="Kararlara tepki veren altı maskot: baykuş, tilki ve kanarya onaydan sonra yeşil tikin altında gülümsüyor; Kangal, aslan ve ejderha retten sonra kırmızı çarpının altında kaşlarını çatıyor"></picture>
</p>

### Masaüstündeki maskot

İstediğin yere koy; orada kalır, ada ya da Nobi'nin ayarları onun yerinde açılırsa kenara çekilir; ayarların
üstüne kendin koyduysan orada durur. Ekranın kenarından dışarı bırakırsan yalnızca yüzü görünecek biçimde
saklanır. `Ctrl` (Mac'te `⌘`) ile tekerlek onu büyütür, küçültür.

- **Tek tık** balonunu, **çift tık** adayı açar. **Sağ tık** menüsünü açar: bugün ne var, ne kadar hareketli
  olsun, ne giysin; bir de 15 dakika, bir saat, sabaha kadar ya da sen çağırana kadar gizlenmesi.
- **Fırlat onu:** havada takla atar, ekranın kenarından seker, başı dönerek doğrulur; yoldayken
  yakalayabilirsin. Her biri kendi yapısına göre düşer: robot taş gibi, hayalet tüy gibi, penguen de kayar
  gider.
- **Bir pencerenin üst kenarına koy:** orada oturur, pencereyi taşıyınca onunla gider, pencere gidince düşer.
  *Hareketli* iken pencerelere kendiliğinden uğrar, sonra yerine döner. Wayland oturumunda bunu yapamaz: Nobi
  orada [öteki pencereleri](kurulum.md#wayland) görmez.
- **Seni bekleyen pencereyi tıklatır.** Birkaç terminal açık ve birindeki ajan cevap bekliyorsa maskot oraya uçar,
  pencerenin kenarında durup üç kez tıklatır; sesler açıksa sesi de duyulur. Ona tıkla, o pencere öne gelir (Mac'te
  uygulama; Terminal.app ve iTerm2'de doğru sekme); ajan cevabını alınca da maskot eski yerine döner.
  - Bir soru için bir kez, bir duraklamada; tam ekranın üstünde, görüşmede ya da sen yazarken asla. Onu oradan alıp
    başka yere koyarsan aynı soru için bir daha gitmez.
  - *Sakin* ya da *Sessiz* iken yerinden kıpırdamaz; Nobi'nin pencereyi bilemediği yerde, yani Wayland
    oturumunda ve ekranı kaplayan pencerede de öyle. **Ayarlar → Maskot → Kendiliğinden söyledikleri → Bekleyen ajan** ile kapanır.
- **Uzun bir iş bitince mektup getirir.** Ajan on dakika ya da daha uzun çalıştı, sen de başka bir işteydin: ilk duraklamanda
  maskot elinde bir zarfla yanına gelir. Mühür, sonucun ne kadar kesin olduğunu söyler: yeşil tik *Doğrulandı*, soluk tik
  *Kısmen doğrulandı*, çizgi *Test edilmedi*, çarpı *Başarısız*; ajan sana bir şey soruyorsa soru işareti, yalnızca
  konuştuysa düz bir halka. Tıkla, ajanın kendi ilk cümlesini ve o oturuma giden düğmeyi görürsün.
  - Art arda biten işler tek mektupta gelir; on dakikada birden çok mektup gelmez. Bu arada adada baktığın işler içinde
    olmaz, kısa iş mektup getirmez.
  - Sen yazarken, görüşmedeyken, sessiz saatlerde ya da film izlerken bekler. *Sakin* iken mektubu durduğu yerde tutar.
- **Gününü çantasında taşır:** notlarında ve takvimlerinde bugün için daha ne varsa çanta o kadar doludur, içinden
  kâğıtlar görünür; geçen her randevuyla hafifler, bir şey kalmayınca çıkarır. Başkalarıyla olan bir randevuya on
  dakika kala yerinde duramaz, saatine bakar; son dakikada yanında küçük bir kapıyı açık tutar. Kapıya basınca
  toplantıdasın, bağlantısı yoksa gününe bakarsın. Sessizlik istediğinde bunları yapmaz: *Sessiz* seçiliyken, sessiz
  saatlerde, görüşmede. Anahtarı **Ayarlar → Maskot**'ta.
- **Kurduğun zamanlayıcı yanında bir kum saatidir,** kumu da ne kadar süre kaldıysa o kadar. Başlarken onu ters çevirir,
  süre dolunca havaya kaldırır; birden çoksa önce çalacak olanı gösterir.
- **“Buraya gel”**, söylesen de yazsan da, onu imlecin yanına getirir. “Dans et” yedi saniye kadar süren bir
  danstır, her birinin ritmi kendine; “numaranı yap” yalnızca onun türünün yapabildiği içindir.
- **Ne kadar hareketli** olacağını **Ayarlar → Maskot** belirler, *Yalnızca gerekince*'den *Hareketli*'ye.
  Sistemin hareketi azaltacak biçimde ayarlıysa, orada ya da menüsünde daha fazlasını seçene kadar *Sakin*'dir.
- **Uzun süre kıpırdamadan durduğu azdır.** Etrafına bakar, kaşınır, esner, gerinir, yalnızca onun türünün yaptığı üç
  şeyi yapar; yürüyerek, koşarak, zıplayarak ya da parmak ucunda yola çıkar. İki sakin dakikadan sonra uyur, birkaç
  dakika sonra orada mısın diye bakar. *Sakin* iken bunların hiçbiri olmaz.
- **Görgüsü var.** Sen yazarken kıpırdamaz, ekranını bir film, oyun ya da sunum kaplayınca ortadan kaybolur.
  Yanına yaptığın tıklama orada duran pencereye gider.
- **Giyinir,** mevsime ya da senin seçimine göre: başına bir şey, üstüne bir şey; **Ayarlar → Maskot**'tan
  ya da menüsünden seçersin. Giydiği şey boş durmaz: koşarken atkısının uzun ucu arkasında savrulur, pelerini
  uçuşur, köstekli saati zincirinde sallanır; okurken gözlüğü burnundan aşağı kayar, kanadıyla iter; yağmur
  şapkası silkelenince damlatır, madenci bareti geceleri yanar. Mevsime bırakırsan yün beresinin yanına atkısını
  da takar. Fareyle okşanınca sevinir.
- **Arada bir kendiliğinden konuşur:** günaydın der, notlarını, etkinliklerini ve anılmaya değerse havayı
  söyler; yirmi dakika ya da daha uzun yokken biteni, üç dakikadır bekleyen ajanı, dışarı çıktığın saatlerden
  yarım saat önce havayı haber verir.
  - Günde en çok üç kez, aralarında en az kırk beş dakikayla ve yalnızca bir duraklamada: sen yazarken,
    görüşmedeyken, sessiz saatlerde ya da film izlerken konuşmaz. İlk sabah, her sabah söyleyeyim mi diye
    sorar.
  - Bitenin sonucunu da söyler, bakıldığı kadarıyla: *Doğrulandı · 14 geçti · 3 dosya*.
  - Bunların ne kadar olacağını aynı sayfadaki **Konuşkanlık** belirler. *Sessiz*: sorana cevap verir, kendiliğinden
    hiçbir şey söylemez. *Az*: yukarıdakiler. *Normal*: günün boşsa bir günaydın, bir de ona dokununca ya da sen dönünce
    yanında, balonsuz iki üç kelime. *Konuşkan*: ikisinden de daha çok. `az konuş` bir basamak indirir.
  - **Bunu bir daha söyleme** o türünü bitirir, **Ayarlar → Maskot → Kendiliğinden söyledikleri** de. Üst üste
    iki kez okumadan bıraktığın bir hafta susar.
- **Ona söylediğini bilir.** `bana Ada de`, seni adınla karşılasın; `doğum günüm 5 Mayıs`, mevsime göre
  giyiniyorsa o gün parti şapkası taksın; `postamı aç`, bunun hangi uygulama olduğunu bir kez sorsun. Hepsi
  **Ayarlar → Maskot → Senin hakkında bildikleri**'nde görünür. Hiçbiri yapay zekâya giden bir soruyla gitmez.

- **Kendi adı olur,** istersen: `adın Boncuk olsun`, `sana Pamuk diyeceğim`. O andan sonra bu ada bakar, kendini bu adla
  tanıtır; hangi maskotu seçersen seç, kıyafet değişir, o aynı kalır. `adını unut` onu yine Nobi yapar. **Ayarlar → Maskot**'ta
  adı, resmin yanında durduğu yerde değiştirir ya da silersin. Yerine cevap veren bir yapay zekâ onu yine Nobi diye bilir, sesi de öyle.
- **Cumanı aklında tutar.** Laf arasında bir gününden söz et, `cuma günü sınavım var` ya da `ayın 15'inde taşınıyoruz`:
  cevabının altında hangi günü anladığı yazar, yanındaki çarpı geri alır. O sabah sana şans diler, bitince de bir kez nasıl
  geçtiğini sorar; sonra unutur. Sınavı, iş görüşmesini, sunumu, maçı, yolculuğu, taşınmayı, birinin doğum gününü, kutlanacak
  bir şeyi, randevuyu ve önemli bir toplantıyı anlar; on yedi dilde ve yapay zekâ olmadan. Hastalığı, doktoru, cenazeyi,
  mahkemeyi ve ayrılığı ne aklında tutar ne sorar. İptal olduysa ya da günü değiştiyse söylemen yeter: `sınav pazartesiye
  ertelendi`. Önündeki günler de **Senin hakkında bildikleri**'nde durur; hepsini **Kendiliğinden söyledikleri**'ndeki
  **Anlattığın günler** kapatır.

### Onunla sohbet

`nasılsın`, `canım sıkıldı`, `bana bir şaka yap`, `ne yapıyorsun`, `seni seviyorum`, `iyi geceler`: maskot bunlara kendisi
cevap verir; hemen, internetsiz, hesap istemeden ve kimseye sormadan. Her biri kendince: baykuş kuru konuşur, Kangal sıcak,
Van kedisi biraz nazlı.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/chat-day.webp"><img src="media/tr/chat.webp" width="49%" alt="Tabağında duran bir çay bardağının üstünde maskotun balonu. “Nasılsın”a “Tavşan kanıyım bugün. Sen nasılsın, otur anlat.” diyor, “bir şaka yap”a “‘Demli mi, açık mı’ diye sorarım. Cevap ne olursa olsun bildiğimi koyarım.”"></picture>
</p>

- Ne olup bittiğini bilir: saati, kartı açıksa havayı, Medya kartındaki şarkıyı, ajanlarını. `ben yokken ne oldu` biteni,
  hata vereni ve seni bekleyeni adıyla söyler; `ne kadardır çalışıyoruz` ve `bugün ne yaptık` da cevapsız kalmaz.
  Bilmediğini söylemez.
- Geri sorar ve verdiğin cevaba döner. `yazı tura`, `taş kâğıt makas`, `zar at` ve `sayı tut` oyundur. Aynı lafı art arda
  etmez.
- Hâli belli olur: gece geç saatte çoğunun uykusu vardır (baykuşun yoktur), fırlatılınca sarsılır, okşanınca sana ısınır.
- Akşam `iyi geceler` deyince dükkânı kapatır: yapamadıkların yarına geçer, hâlâ çalışan ajanın işi bitene dek bilgisayar
  uyanık kalır, yarının ilk işi bir saat önceden hatırlatılır. Her biri tek basış, bir daha basarsan geri alınır. Kalan bir şey
  yoksa yalnızca iyi geceler der.
- Üzgünsen yanında olduğunu söyler; şaka yapmaz, akıl vermez. Yaşamak istemediğini yazana tek ve yalın bir metin çıkar,
  altında yardım hattı arayan bir düğmeyle.
- Biri bağlıysa sorun her zamanki gibi ona gider ve o, seçtiğin maskot gibi cevap verir. Sohbet olduğu belli olmayan satır
  da ona gider; sohbet olduğu kesin olan ve üzgünlükten söz eden satır maskotta kalır.
- İkinizin arasında söylenenler bu bilgisayarda kalır: yazılmaz, sonradan bir yapay zekâya sorduğun soruyla da gitmez;
  açarsan [kendi aklı](#kendi-aklı) bunu değiştirir.

**Ayarlar → Maskot**'ta, seçmeden önce her birine bir şey söyleyebilirsin.

### Kendi aklı

Maskotun hep bir meşguliyeti vardır: yanında durur, ajanların işini izler, etrafa bakınır, oynar, dinlenir ya da kendi hâlinde
takılır. Hiç yapay zekâ bağlamamış olanda da böyledir; bunu saate, ruh hâline ve ona yaptıklarına bakan basit kurallar
seçer. Neyle meşgul olduğu gittiği yerden, baktığı taraftan ve başını tutuşundan anlaşılır; uyurken de gününü rüyasında görür:
okşadıysan bir kalp, bir pencereye oturduysa bir pencere. **Ayarlar → Maskot → Kendi aklı** açıkken ise sorularını kim yanıtlıyorsa arada bir onun yerine düşünür ve maskot kararını
kendi verir:

- **Neyle meşgul olacağına karar verir.** İki kez fırlatılınca bir süre yalnız kalmak isteyebilir, okşanınca yanına sokulabilir.
  Karar verince başının üstünde küçük bir işaret belirir.
- **Kendiliğinden bir şey söyler,** seyrek: günde en çok iki kez, *Konuşkan* seçiliyse dört; *Sessiz* ve *Az* iken hiç.
- **Sana bu hâliyle cevap verir.** `nasılsın`, `ne yapıyorsun`, `bana bir şaka yap` önceden yazılmış bir cümleyi değil, o an ne
  düşünüyorsa onu alır. Bağlantı yoksa ya da kimse yanıt veremiyorsa kendi cümlelerine döner.
- **Anlattığını hatırlar,** senin sözlerinle: `cuma günü sınavım var` de, cevabının altında *Aklımda* yazar; yanındaki çarpı unutturur. Bir daha hiç
  konusu açılmayanı kendisi unutur.
- **Her gün bir dileği olur:** bir pencereye oturmak, bir şarkı duymak gibi. Gerçekleştirirsen belli eder.
- **Zamanla biri olur.** Sık sık beğendiğin hareketi en sevdiği olur, genelde vakit ayırdığın saatte yanına gelir; biraz daha konuşkan, oyuncu ya da
  yakın hâle gelir, bir gecede en çok bir küçük adım, haftada iki.
- **Günlük tutar.** Sabah, önceki gün hakkında bir sayfa yazar; gerçekten olanlardan.

**Ne sıklıkta düşünür**, planından ya da anahtarından ne kadar kullanacağını belirler: günde en çok 6, 12 ya da 24 kısa soru; kendi bilgisayarındaki
bir modele bunun yarısı kadar sorulur, dizüstü pildeyken hiç. Kart neyle meşgul olduğunu, dileğini, nasıl biri olduğunu, bütün hatırladıklarını ve
her sayfayı gösterir, hangisini istersen siler. Neyin gittiği ve neyin hiçbir zaman gitmediği
[gizlilik politikasında](../PRIVACY.md#maskotun-kendi-aklı).

### Maskota sorma

Masaüstündeki maskota tıkla ya da `Ctrl+Alt+Space`'e bas ve yaz. Sen yazarken balon, Enter'ın ne yapacağını ve
başka ne olabileceğini gösterir; ↓ ve ↑ ile seçersin, Shift+Enter yeni satıra geçer. Masaüstünde maskot yoksa
balon adanın yanında açılır.

Balonu köşesindeki ✕ kapatır; Esc, maskota bir daha tıklamak ve yeniden `Ctrl+Alt+Space` de. Bir konuşma, sen
başka yerde çalışırken de kapatana kadar açık kalır; beş dakika içinde dönersen hâlâ oradadır.

Maskot kendi anladığını, on yedi dilin hepsinde, hemen yapar ve bunun için hiçbir yapay zekâya sormaz:

| Yaz | Ne olur |
| --- | --- |
| `çay 4 dk`, `5 dakika zamanlayıcı kur` | En çok bir haftalık bir sayaç, aynı anda yirmi taneye kadar. Nobi yeniden başlasa da sürer. Süre dolunca maskot söyler ve sayaç çalar, sessiz saatlerde ve görüşmede de: yirmi saniye içinde üç kez ya da sen yanıtlayana, balonu kapatana kadar. Sesini **Ayarlar → Bildirimler** kapatır. |
| `cuma 15'te annemi ara`, `her gün 8'de vitamin`, `3'teki toplantıdan 10 dk önce hatırlat` | Gün kartında bir not ve hatırlatması, istediğin kadar önce |
| `3'te değil 4'te Ayşe'yi ara`, `5 dk sonra değil 10 dk sonra hatırlat` | Kastettiğin saat: geri alıp yerine başkasını söylediğin sayılmaz |
| `bugünün işi: teklifi bitirmek`, `bugün tek işim …` | O günün tek işi: Gün kartında yıldızlı durur, boş balonda kutuların üstünde yuvarlağına basıp bitirirsin, ada ortadayken ve bir şey olmazken orada da yazar; orada saati, tarihi, havayı ya da sınırı göstermesini seçtiysen yazmaz. Bir tanedir, yenisi yıldızı ondan alır. `bugün ne yapacaktım?` onu gösterir, `bugünün işi bitti` işaretler |
| `3000 portu açılınca haber ver`, `5173 portu boşalınca …`, `şarj dolunca …`, `indirme bitince …`, `shop-web bitince …`, `ffmpeg bitince …` | Onu bekler ve olunca bir kez söyler: bir port, pil, bir indirme, biten, soru soran ya da hata veren bir oturum, kapanan bir program. Ne anladığı çarpısıyla orada yazar, beklediği sürece boş balonda da durur: en çok bir gün, aynı anda on şey. Sessiz saatte, görüşmede ya da film izlerken sonrasını bekler. İndirmeleri İndirilenler klasöründen anlar; Mac, Nobi'nin oraya bakıp bakamayacağını önce sana sorar. |
| `yarın 3'teki toplantıyı iptal et`, `5 dk sayacı iptal et` | Notlarına ve sayaçlarına bakar, uyanları her biri kendi düğmesiyle gösterir. Sen o düğmeye basmadan hiçbir şey silinmez, **Geri al** da geri getirir; uyan bir şey yoksa bunu söyler. |
| `yarın ne var?`, `yarın yağmur var mı?` | O günün notlarını, Hava kartındaki yerin havasını gösterir |
| `duraklat`, `sonraki şarkı`, `ne çalıyor` | Oynatıcına gider ve onu düğmeleriyle gösterir. Birden çoğu açıksa bu, Medya kartında seçtiğin, seçmediysen en son çalmaya başlayandır; `duraklat` sesi gelene gider ve hiçbirini başlatmaz. |
| `ses 40`, `mikrofonu kapat`, `koyu mod`, `ekran görüntüsü`, `ekranı kilitle`, `2 saat uyanık tut` | Tam olarak bunu, bilgisayarının kendi düğmeleriyle |
| `bilgisayarım neden yavaş`, `ne kadar yer kaldı`, `pil ne kadar`, `wifi adım ne` | Bilgisayarına bakar ve söyler; en çok yoran programların yanında **Göster** ve **Kapat** durur |
| `spotify'ı aç`, `example.com` | Programı ya da sayfayı açar |
| bir YouTube, Vimeo ya da Twitch videosunun bağlantısı | *Burada izle* onu [Nobi'nin bir penceresinde](#oturumların-altındaki-kartlar) oynatır; istersen tarayıcında açılır |
| `codex: giriş testini düzelt, shop-web'de`, `claude'a giriş testini düzelttir` | [O ajanı işe koşmaya gider](#ajan-başlatma-ve-yapay-zekâya-sorma). Satırın altında ajan, proje ve kendi worktree'si olup olmayacağı durur: söylediğin gibi, söylemediğin son seferki gibi; birine basınca değişir, Enter başlatır |
| `giriş testini nerede çözmüştük?`, `hangi oturumda ödeme sayfasını değiştirmiştik?`, `geçmiş oturumlarda redis ara` | Bu açıksa, ajanlarınla [geçmiş oturumlarının](#geçmiş-bir-oturumu-bulma) içine bakar |
| `sessiz ol`, `10 dakika rahatsız etme`, `kim bekliyor`, `saklan`, `dans et`, `ayarları aç` | Tam olarak bunu; ne kadar süreceğini söylemezsen sessizlik bir saat sürer. Buraya yazarak bir istek cevaplanmaz, bir ajan durdurulmaz. |
| `%18 340`, `10 mil kaç km` | Sonucu, sen yazarken gösterir |
| `100 $ kaç ₺` | Parayla da aynı: Enter günün kurlarını getirir, sonraki birkaç saat sonucu sen yazarken gösterir |

Kendi yaptığı şeyin altında **Bunu kastetmedim** durur. Yaptığını geri alır, satırın başka ne demek olabileceğini
gösterir ve seçtiğini yapar. Satır, ne yapıldığı ve ne istediğinle birlikte bilgisayarına not edilir. E-posta
ve web adresleri, telefon numaraları ve anahtarlar içinden çıkarılır; isimler de büyük harften anlaşıldığı kadar, yani
Almancada değil. **Ayarlar → Maskot → Yanlış anladıkları** listeyi, ona öğretmek isteyen için bir dosyaya kaydeder ya da
siler. Hiçbir yere gönderilmez.

Olmayan bir saat, `yarın 10:75'te`, yeniden sorulur: satır yerinde kalır, o sözcükler de yeniden yazman için
seçili durur.

Kalan her şey bir sorudur; bunlardan birine yalnızca benzeyen de: `yağmur nasıl oluşur`,
`toplantı dün 3'teydi`, `1 saat önce hatırlat` ya da Hava kartı tek yer bildiği için `Berlin'de hava`. Bir
dosyaya, bir sayfaya ya da bir programa eklenecek şey de not değil, yanıtlayanın işidir:
`README dosyasına kurulum adımları ekle`. İlkinde balon kimin
yanıtlayacağını sorar. Orada ChatGPT ve bu bilgisayarda hazır olan başkaları durur; **Diğerleri**, hepsinin
bulunduğu **Ayarlar → Yapay zekâ**'yı açar:

- **ChatGPT:** **ChatGPT ile devam et**, tarayıcında OpenAI'nin sayfasını açar. Orada giriş yapıp Nobi'nin
  planını (Plus ya da Pro) kullanmasına izin verince balon kendiliğinden devam eder. Nobi bunun için API
  anahtarı istemez; parolanı da sohbetlerini de görmez. Planının haftada ne kadarını kullanabileceğini
  ChatGPT'de sen belirlersin: **Ayarlar → Yapay zekâ**'daki **Kullanımı yönet** o sayfayı açar. Yanındaki
  **Çıkış yap** erişimi bitirir; bir ay kullanılmazsa kendiliğinden de biter.
- **Claude Code** ya da **Codex:** bu bilgisayardaysa ve orada oturumun açıksa, oradaki planınla. Nobi onu
  yalnızca o soru için, boş bir klasörde, ayarların, hook'ların, MCP sunucuların ve kabuk olmadan başlatır.
  Yapabildiği tek şey web'de aramaktır.
- **Kendi API anahtarın,** OpenAI, Anthropic, Google Gemini ya da OpenRouter için: **Ayarlar → Yapay zekâ**'da
  **Diğerleri**'ne bas, üreticiyi seç ve anahtarı kaydet; **Anahtar al** üreticinin anahtar sayfasını açar.
  Nobi kullanabildiğin modelleri listeler, sen başkasını seçene kadar uygun birini kullanır. OpenAI ile aynı
  dili konuşan başka bir sunucu için **Kendi sunucun**'u seç, adresini (LM Studio için `localhost:1234/v1`) ve
  isterse anahtarını yaz.
- **Ollama:** **Ayarlar → Yapay zekâ**'da seç; çalışmıyorsa **Başlat** onu başlatır. Bu bilgisayardaki bir
  modelle yanıtlar; **cloud** etiketli biriyle ancak onu sen seçersen.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/who-day.webp"><img src="media/tr/who.webp" width="49%" alt="Balonda bir fotoğraf için ilk soru, “Bu ne?”, altında “Kim yanıtlasın?”: ChatGPT ile devam et düğmesiyle ChatGPT, Claude Code ve Diğerleri"></picture>
</p>

Sen seçerken sorun bekler, balon kapalıyken bile bir saat; giriş yapınca, bir anahtar kaydedince ya da bir ada
basınca yanıtlanır. Seçtiğin, planının sınırına ulaşıldığı ya da hesabında kredi kalmadığı için bir süre yanıt
veremiyorsa bir düğme yalnızca o soruyu hazır olan başka birine sorar, örneğin *Claude Code ile yanıtla*.
Yanıt ortasında kesilirse o ana kadar gelen kalır.

Sunulanların sonundaki *Web'de ara* bunun yerine tarayıcını açar; hangi arama motoruyla olduğunu **Ayarlar →
Genel** söyler.

**Ekranını göster:** maskotun menüsünden ya da balonundaki **+**'nın altından **Ekranıma bak**'ı seç ya da ona
bir kısayol ver (**Ayarlar → Kısayollar**). Balon, farenin bulunduğu ekranı Nobi'nin kendi pencereleri olmadan
gösterir; birden çok ekranın varsa ötekine de geçebilirsin. Sorduğun yeri çerçevele ya da üstüne tıkla:
yalnızca orası sorulur. En sık sorulanlar tek basış uzakta, istersen kendi sorunu yaz.

**Ya da maskotu onun üstüne koy:** bir pencereye, bir düğmeye, bir hataya götür ve bir saniye kıpırdatmadan tut.
Gözlüğünü takıp eğilir. Bırakınca balonu ekranın o yerini çerçevelenmiş olarak gösterir; bırakmayıp yoluna
devam edersen yalnızca taşımış olursun. Boş masaüstünün ve adanın üstünde bakmaz, Wayland oturumunda da;
Mac'te de ekranı görmesine bir kez izin verene kadar. *Tıklayınca balonu açılsın* kapalıysa bu da kapalıdır.

**Ya da bir ajan görsün:** adada o oturum varken soruların altında *shop-web ajanına gönder* durur. Gördüğünü o
oturumun sayfasındaki kutuya koyar; bir satır yazdıysan onunla birlikte hemen gönderir. Birden çok ajan varsa adları
altında durur, seçersin. Maskota verdiğin bir resim de aynı yoldan gider.

Sen sormadan hiçbir şey gönderilmez. Bir fotoğrafı göndermeden önce baktığın gibi önce resme bak: arkada açık
duran bir sohbet de içindedir, bir yeri çerçevelersen yalnızca orası gider. Maskot hiçbir yere tıklamaz;
olmayan bir düğmenin adını da söyleyebilir.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/look-day.webp"><img src="media/tr/look.webp" width="49%" alt="Tilkinin üstünde maskotun balonu, içinde ekranda çerçevelenen yer: “Güncelleme yüklenemedi” diyen bir ileti. Altında tek basış uzakta dört soru: Bu ne?, Ne yapmalıyım?, Yazısını çıkar ve Çevir"></picture>
</p>

**Yerini gösterir:** `nereye basacağım?` ya da `şimdi ne yapacağım?` diye sor, yanıt ekranın üstünde dursun:
sorduğunun çevresinde bir halka, yanında adı, balonuyla oraya uçup kanadını uzatan maskot. Birkaç adım varsa
tek tek gelir: birini yapınca **Sonraki**, yerini bir daha görmek için **Göster**, ekranın aynı yerinin yeni
bir resmiyle aynı soruyu sormak için **Yeniden bak**.

- **Halka** her tıklamayı altına geçirir. Bir sonraki tıklamanla, Escape ile, orada başka bir şey belirince ya
  da on saniye sonra gider. Yanıt gelene kadar ekran değiştiyse balon bunu söyler, hiçbir yer gösterilmez.
- **Yer bilmeyen de var.** Claude ile Gemini bilir, GPT 5.4 ve sonrası da; ücretsiz modellerden Qwen 3.5,
  Gemma 3 ve GLM'in görenleri. Halka, ne kadar yanılabileceklerse o kadar geniştir. Ötekiler sözle yanıtlar.
- **Hiçbir yer gösterilmez:** bir ajan seni beklerken, Nobi'nin kendi pencerelerinde ve Wayland'de; orada
  hiçbir program ekranın aynı kalıp kalmadığına bakamaz.

**Dosyanı ona ver:** maskotun ya da balonunun üstüne bırak ya da balondaki **+**'ya bas; adanın
[rafındaki](#oturumların-altındaki-kartlar) bir dosyaya basman yeter. Dosya satırda durur, balon da bilmek
isteyebileceklerini sunar: *Bu ne?*, *Benden ne istiyor?*, *Neye dikkat etmeliyim?*, *Çevir*. Ya da kendi
sorunu yaz.

- **Yapıştırdığın,** bir satırdan uzun bir metin de öyle durur; onun için *Yazımını düzelt*, *Çevir*, *Kısalt*
  ve *Açıkla* vardır. Sonra Enter sonucu kopyalar ve balonu kapatır. Metinde parola ya da anahtar gibi görünen
  bilgisayarında kalır, sonuçta yerine konur.
- **Okudukları:** 7 MB'a kadar PDF; resim (HEIC yalnızca Mac'te); 50 MB'a kadar Word, Excel, PowerPoint ve
  OpenDocument, web sayfası ve her türlü metin; bunların sözlerinden ilk 90 KB gider. Codex'e, Ollama'ya ve
  kendi sunucuna PDF gitmez.
- **Onunla ilgili bir yanıt** hatırlatma, sayaç ya da kopyalanacak bir metin önerir, açılacak bir adres hiç
  önermez, çünkü sözü edilen şeyi bir başkası yazmıştır. Bir tutara ya da bir güne göre davranmadan önce
  mektubun kendisine bak.

**Ayarlar → Yapay zekâ** ya da balonda **+**'nın altındaki *Kim yanıtlasın?*, **Burada sor** ve Mesaj Atölyesi
için de, kimin yanıtlayacağını değiştirir. Birine sorduğun onda kalır: başkasında konuşma baştan başlar, sen
**Öncekileri … de okusun**'a basana kadar. Hangi modelle ve ne kadar düşünerek yanıtlayacağını, seçilebildiği
yerde, o sayfada belirlersin; oradaki **Kimse** yanıtları kapatır.

Sana ait bir şey de gidiyorsa, bir dosya, bir metin, ekranının resmi ya da gününle ilgili bir soruda notların
ve takvimlerinin önündeki iki haftası, web'de hiçbir şey aranmaz. Soru da yanıt da saklanmaz: balon kapanalı
beş dakika olunca konuşma unutulur.

### Maskotla konuşma

Windows'ta ve macOS'ta. Maskotun balonundaki dalgaya bas ya da menüsünden **Konuşalım…**'ı seç, *Dinliyorum*
yazısını bekle ve konuş. Sesli, kendi dilinde ve kendi huyuyla yanıt verir, sözünü kesebilirsin;
konuştuklarınız balonda yazılı durur.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-voice-day.webp"><img src="media/tr/settings-voice.webp" width="640" alt="Ayarlar'da Konuşma sayfası: başında maskot, ona söylenebilecek bir söz ve büyük Konuş düğmesi; altında hesabı, mikrofonu ve hoparlörüyle Sohbet kartı"></picture>
</p>

Yazarak isteyeceğini söyle: “çay için on dakika say”, “yarın ne var”, “sesi biraz kıs”, “Spotify'ı aç”.
İstediğin hemen yapılır ve balonda durur, yanında geri alma ya da durdurma düğmesiyle. Bilgisayarından dışarı
çıkan, en başta bir web sayfası, orada senin basmanı bekler. Sesin kendisinin bilemediği, “dün akşam kim
kazandı?”, balonda sana kim yanıt veriyorsa ona sorulur.

İki şeyden biri gerekir; ikisi de varsa ChatGPT hesabın kullanılır:

- **ChatGPT hesabın,** Plus ya da daha büyük bir planda. İlk seferinde balonda **ChatGPT ile devam et** çıkar:
  tarayıcında giriş yapınca konuşma başlar. OpenAI'nin kendi programı Codex üzerinden gider ve planından
  sayılır. Bu bilgisayarda Codex varsa (0.160 ya da daha yenisi) ve ChatGPT ile oturum açıksa basacak bir şey
  yoktur. Yoksa aynı düğme onu bir kez indirir ve ne kadar olduğunu söyler (150-175 MB; diskte 300-415 MB).
- **Bir OpenAI API anahtarı,** **Ayarlar → Yapay zekâ**'da kaydettiğin gibi. Ücret o anahtara yazılır.

Sistem ilk seferinde Nobi'nin mikrofonu kullanıp kullanamayacağını sorar. Mikrofon konuşma bitene kadar
açıktır, balon da ada da bunu hep söyler; balondaki mikrofon düğmesi onu kapatır ve yeniden açar.

Konuşmayı **Ayarlar → Konuşma** da başlatır ve bitirir, sürerken de gösterir. Oradaki *Sohbet* kartı
konuşmanın hangi hesaptan gittiğini söyler. Sessizliğin ne kadar sürebileceğini, anahtarla konuşuyorsan
maskotun sesini de orada seçersin; ChatGPT hesabıyla ses, ChatGPT'de seçtiğindir. İndirilen program da
oradan silinir. Konuşmayı başlatıp bitiren kısayol **Ayarlar → Kısayollar**'dadır, sen atayana kadar
kapalıdır.

Konuşmanın neyle yapılacağı da aynı karttadır:

- **Mikrofon** ve, Windows'ta, **Hoparlör:** sistemin seçtiği ya da senin seçtiğin. **Dene**, mikrofonun seni
  ne kadar duyduğunu altı saniye gösterir, hoparlörde de iki nota çalar. Listeye ilk bakışında da aynısı olur:
  aygıtların adı yalnızca bir mikrofon açıkken okunabilir. Takılı olmayan bir aygıtın yerine, geri gelene
  kadar, sistemin seçtiği kullanılır.
- **Dili:** Nobi'nin dili ya da yalnız konuşma için başka bir dil.
- **Araya girince sussun:** kapalıyken maskot önce cümlesini bitirir, o zamana kadar da bir şey duymaz.
- **Söylenenler yazılsın:** kapalıyken balonda dalga ve yapılanlar görünür, sözler görünmez.

- **Kapatmak için** aynı düğmeye ya da Esc'ye bas veya vedalaş. Bir dakika ses çıkmazsa, ekran kilitlenirse,
  bilgisayar uyursa ve bir saat dolunca maskot kendisi kapatır.
- **Konuşmada söylenen hiçbir şey bir isteğe izin vermez,** bir ajana cevap olmaz, onu durdurmaz, Nobi'yi
  duraklatmaz.
- **Olmuyor mu?** Balon nedenini söyler. Yardım edebilmemiz için bize Nobi'nin kayıt dosyasındaki (**Ayarlar →
  Hakkında**) `live:` ile başlayan son satırlar yeter; içlerinde konuştuklarından tek söz yoktur.
- **Balonda dalga yok mu?** Linux'ta Nobi'nin kullandığı web görünümü böyle bir görüşme yapamıyor.

### Sözle haber

Nobi haberlerini ses çıkarmanın yanında sözle de söyleyebilir: “shop-web seni bekliyor”, “Süre doldu!”.
**Ayarlar → Konuşma**'daki *Sözle haber* kartından açılır; **Ayarlar → Bildirimler**'de *Nasıl haber versin*
satırındaki **Sözle** de oraya götürür.

- **Hangi haberler:** baştan istek, soru, biten ve hata veren oturum. Sayaç ve hatırlatmaların, başlamak
  üzere olan toplantıların ve günaydının da söylenmesini istiyorsan onları işaretle.
- **Sesi, hızı ve ses yüksekliği** kendine aittir; yüksekliği öteki seslerinkinden ayrıdır. *Maskot gibi*
  seçiliyken her maskot kendi tonunda ve hızında konuşur, *Düz* sesi sisteminde olduğu gibi bırakır.
  **Dinle**, işaretlediğin türlerden bir cümle söyler; her basışta başka birini.
- **Dilini konuşan ses yok mu?** Sesler bilgisayarının kendi sesleridir, bunun için internete hiçbir şey
  gitmez. **Ses ekle**, Windows'ta ya da macOS'ta ses eklenen sayfayı açar; Linux'ta ses getiren iki paketin
  adı, kopyalanmak üzere, orada yazar.

Her ses gibi [Sessizlik](#sessizlik)'e uyar; sesler kapalıyken de hiçbir şey söylemez.

### Yazmak yerine konuşmak

Windows'ta ve macOS'ta Nobi'nin yazı kutularında bir mikrofon vardır: maskotun satırında, bir oturumun
sayfasında ajana yazdığın mesajda, ajan başlatan ya da yapay zekâya soran kutuda ve gününe yazdığın notta.
Ona bas ve konuş; söylediklerin kutuda, imlecin durduğu yere yazılır. Kendiliğinden hiç gönderilmez: okursun,
yazdığın her şeyde olduğu gibi Enter'a basarsın.

Kimin dinleyeceğini **Ayarlar → Konuşma**'daki *Sesle yazma* kartında sen seçersin:

- **Windows** ya da **macOS:** sisteminin kendi diktesi; Nobi onu yalnızca başlatır. Windows'ta sesle yazma,
  Mac'te Dikte'dir (Sistem Ayarları → Klavye'den açılmış olmalı). Sözleri kendisi yazar, Nobi ondan hiçbir
  şey duymaz.
- **OpenAI,** **Ayarlar → Yapay zekâ**'da kaydettiğin anahtarla; anahtar yoksa bu seçenek seni oraya götürür.
  Maskotun balonu, çubuğunda *Dinliyorum* yazdığı sürece kaydeder. Söyleyeceğini bitirince bir daha bas,
  vazgeçtiysen Esc'ye; 90 saniye dolunca kendisi bitirir. Kaydı OpenAI yazıya döker, ücreti anahtarına
  yazılır.

Kısayolu **Ayarlar → Kısayollar**'dadır, sen atayana kadar kapalıdır. İçinde olduğun kutuya, Nobi'nin
kutularından birinde değilsen maskotun satırına yazar. OpenAI ile konuşurken basılı tut, bitince bırak; kısa
bir basış başlatır, bir sonraki bitirir.

Böyle söylenen hiçbir şey komut olmaz; ne kayıt ne de sözler saklanır ([gizlilik
politikası](../PRIVACY.md#yazmak-yerine-konuşmak)).

## Günün ve bilgisayarın

### Oturumların altındaki kartlar

Oturumların altındaki sırada bir basış kartı açar, ikincisi kapatır; hangilerinin orada olacağını **Ayarlar →
Kartlar** söyler.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/idle-island-day.webp"><img src="media/tr/idle-island.webp" width="49%" alt="Kurt maskotlu açık ada: en üstte noktasıyla biten bir oturum, altında çalışan iki oturum, listenin altında da bir sıra kart: çalan parça, sıradaki not, hava, odak sayacı ve bilgisayar"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/card-day-day.webp"><img src="media/tr/card-day.webp" width="49%" alt="Gün kartı: notu olan günlerin altında noktalarla bir hafta, yeni not yazılan bir satır, saatleriyle bugünün notları ve “Bugüne taşı” yazısıyla önceki günden kalan bir iş"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/card-focus-day.webp"><img src="media/tr/card-focus.webp" width="49%" alt="Odak kartı: içinde 25:00 yazan bir halka, sürenin ne için olduğunun yazıldığı kutu, süreyi kısaltıp uzatan düğmeler ve Başlat"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/card-system-day.webp"><img src="media/tr/card-system.webp" width="49%" alt="Sistem kartı: “İşlemciyi Google Chrome yoruyor: %58”, altında Chrome ile Visual Studio Code ve her birinin ne kadar kullandığı, yanında işlemci, bellek ve ekran kartı çubukları; en altta bilgisayarın kendi düğmeleri: ses, kulaklık, mikrofon, uyanık tutan fincan, koyu ya da açık görünüm, parlaklık, kilit ve ekran görüntüsü"></picture>
</p>

- **Medya** ne çaldığını, kapağı ve oynatıcının kendi düğmeleriyle gösterir: şarkıda karıştırma ve tekrar;
  filmde, derste on saniye geri, on saniye ileri ve hız. Sen açana kadar kapalıdır. Açınca Windows'a ve
  Linux'a ne çaldığını söyleyen her oynatıcıyı tanır; Mac'te Denetim Merkezi ne gösteriyorsa onu, yanında da
  Spotify ile Müzik'i.
  - Birden çok oynatıcı açıksa simgeleri yan yana durur: birine basınca kart onun olur, bir daha basınca
    penceresi öne gelir.
  - Ay düğmesi müziği bu şarkı bitince ya da 15, 30, 60 dakika sonra durdurur. Yer imi şarkıyı günün notlarına
    ekler.
  - Windows'ta ve Linux'ta kapağın üstünde tekerleği çevirmek yalnızca çalan programın sesini açar, kısar.
- **Çalışırken bir video.** Bir YouTube, Vimeo ya da Twitch bağlantısını Medya kartına ya da maskotun balonuna
  yapıştır. Sitenin kendi oynatıcısı ötekilerin üstünde duran küçük bir pencerede açılır: üstteki şeridinden
  tutup taşı, kenarından çekip büyüt. Oklu düğme aynı saniyeden tarayıcında sürdürür; burada oynamayan bir
  videoyu *Tarayıcıda aç* orada açar; Vimeo'nun kopyaya karşı korumalı videoları Linux'ta oynamaz, Mac'te de
  oynamayabilir. Düğmeleri Medya kartında da vardır; bir istek her zaman onun üstünde açılır.
- **Gün** kendi sözlerinle yazdığın notları alır, ne anladığını satırın altında gösterir; × bir parçasını geri
  verir. Tekrar eden bir not bir günden başlayabilir, `pazartesiden itibaren her sabah 8'de koşu`; günde iki
  saat, `her gün 9 ve 21'de ilaç`, iki not olur. Hatırlatma sen yanıtlayana kadar kalır: yapıldı, 10 dakika
  sonra, bir saat sonra, yarın. Bir saat sonra kapalı adada küçük bir zile çekilir ve kartın en üstünde
  bekler. Önceki günden açık kalanı tek basışla bugüne taşırsın. Haftanın yanındaki oklar kartı büyütür:
  noktalarıyla bir ay, gün ve ardından gelenler, ne kadar kaldığıyla.
- **Hava** adını yazdığın her yer için çalışır, °C ya da °F ile: gün bir cümlede, altında önündeki on iki
  saat. Büyütülünce dışarı çıktığın dört saate kadar alır, işe, köpekle, bisikletle, ve her birinde seni neyin
  beklediğini söyler; dört başka yere kadar da; **Göster** ile hava kalitesi ve polen de gelir. Şehrinde
  yağmur yağarken maskot şemsiyesini açar.
- **Odak** 25 dakikadır, istersen 5 ile 180 arası. Düğmelerinin yanındaki dalgalar yağmur, rüzgâr, deniz ya da
  uğultu ekler; sesler bilgisayarında üretilir, sayaçla başlayıp onunla biter, sana ihtiyacı olan bir şey
  olunca geri çekilir. O işlerken yalnızca sana ihtiyacı olan ses çıkarır, süre dolunca mola önerir. O sırada
  maskot bir bere örer ve gece yarısına kadar takar.
- **Sistem** [bilgisayarını neyin yavaşlattığını](#bilgisayarını-ne-yavaşlatıyor), işlemcinin, belleğin ve
  ekran kartının ne kadar dolu olduğunu söyler. Altındakiler bilgisayarının kendi düğmeleridir: ses ve
  hoparlör, tek basışla bütün mikrofonlar, koyu ya da açık, parlaklık, kilit, ekran görüntüsü ve onu uyanık
  tutan [fincan](#ajan-çalışırken-bilgisayarı-uyanık-tutmak).
- **Raf,** üstünde bir şey durduğu sürece oradadır. Adanın üstüne dosya ya da klasör bırak, elliye kadar;
  gerekince birini ya da *Hepsi*'ni bir e-postaya, başka bir klasöre ya da ajanının penceresine sürükle. Başka
  bir programın aldığı raftan iner; küçük çarpı birini, *Rafı boşalt* hepsini kaldırır. Bir dosyaya basınca
  onu maskota verirsin. Nobi her birinin yerini aklında tutar, yeniden başlayınca da, ama hiçbirini
  kopyalamaz: bu arada taşınmış ya da silinmiş olan *Artık yerinde değil* der.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/card-weather-large-day.webp"><img src="media/tr/card-weather-large.webp" width="49%" alt="Büyütülmüş Hava kartı: yağmur çubukları ve dışarı çıkılan saatlerin işaretleriyle iki gün bir eğri olarak; en düşük ve en yüksek sıcaklıklarıyla hafta; “Eve 18:00, Yağmur %70” ve “İşe 08:15, Buzlanma olabilir”; iki başka şehir, hava kalitesi ve polen"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/card-day-large-day.webp"><img src="media/tr/card-day-large.webp" width="49%" alt="Büyütülmüş Gün kartı: günlerinin altında noktalarla kasım, renkleriyle İş ve Ev takvimleri; yanında notları ve etkinlikleriyle bugün, yarın ve perşembe; 15:00'teki haftalık planın yanında Katıl düğmesi"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/card-media-watch-day.webp"><img src="media/tr/card-media-watch.webp" width="49%" alt="Nobi'nin penceresinde bir video oynarken Medya kartı: adı, on saniye geri ve ileri, duraklat, hız, süre çubuğu ve onu sonra durduran ay düğmesi"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/shelf-day.webp"><img src="media/tr/shelf.webp" width="49%" alt="Oturumların altındaki raf: Kira 2027 adlı PDF, IMG_4821 adlı fotoğraf, Bütçe tablosu ve Tatil klasörü yan yana; en sonda dördünü birden götüren Hepsi"></picture>
</p>

### Bilgisayarını ne yavaşlatıyor

Sistem kartı son yarım dakikada işlemciyi ya da belleği en çok kullananları gösterir: ajanlarını, her birini
başlattığı her şeyle birlikte, ve programlarını, kaç parçadan oluşurlarsa oluşsunlar her birini tek satırda.
Terminalde başlattığın bir şey kendi adıyla ayrı bir satırdır (`vite`, `build.sh`). Yavaşlatan bir şey varsa
bunu bir cümle söyler: bir program, ajanların, sistemin kendisi, aynı anda çok şey, azalan bellek, dolan disk,
ısı ya da pil tasarrufu. Nobi yalnızca sen bakarken ölçer.

Fareyle üstüne gelince bir programın satırında iki düğme çıkar:

- **Göster** penceresini ya da içinde çalıştığı terminali öne getirir.
- **Kapat** önce sana, sonra programa sorar, kendi ✕ düğmesine ya da Ctrl+C'ye basılmış gibi. Kaydedecek bir
  şeyi varsa program yine sana sorar, Nobi de o soruyu öne getirir. Hiçbir şey zorla kapatılmaz.
- Sistemin kendi programları ve Nobi buradan kapatılamaz; bir ajan ve içinde çalıştığı terminal ya da editör
  de. Windows'ta penceresi olmayan bir program da kapatılamaz.

Kart büyüyünce disklerinde kalan yer görünür, yer düzenli azalıyorsa kaç günde dolacağı da; pil ve ne kadar
dayanacağı; ağ ve ondan ne geçtiği.

Kablo takılı değilken bir ajan çalışır ve pil %15'in altına inerse, ya da ev klasörünün bulunduğu diskte 5
GB'tan az yer kalırsa, oturumların altındaki satır bunu düzelene kadar yazar, kapalı ada da bir kez söyler;
görüşmedeysen ya da film izliyorsan bittikten sonra. Bilmek istemezsen Sistem kartını **Ayarlar →
Kartlar**'dan kaldır.

### Öteki takvimlerin

**Ayarlar → Kartlar → Gün → Takvim ekle…** takvimin okunabildiği adresi ister: sonu `.ics` olanı ya da
`webcal://` ile başlayanı. Bu adres bir sırdır, onu bilen takvimi okuyabilir; Nobi onu sistemin parola
kasasında tutar ve bir daha göstermez. Alanın altındaki *Adres nerede?* servisin kendi yardım sayfasını açar.
Web'de yeri şurası:

| Takvim | Adres nerede |
| --- | --- |
| Google | takvimin kendi ayarları → **Takvimi entegre et** → **iCal biçimindeki gizli adres** |
| Outlook.com, Microsoft 365 | takvim ayarları → **Paylaşılan takvimler** → **Takvim yayımla**, tüm ayrıntılar → **ICS** bağlantısı |
| iCloud | takvimin yanındaki paylaş simgesi → **Herkese Açık Takvim** → bağlantı |
| Proton (ücretli planlar) | takvimin kendi ayarları → **Herkesle paylaş** → **Tam görünüm** |
| Fastmail | ayarlarının **Takvimler** sayfası → takvimin yanında **Düzenle** → **Yayımla**, sonra **Kaydet** |
| Nextcloud | takvimin yanındaki paylaş simgesi → **Paylaşım bağlantısı** → **Abonelik bağlantısını kopyala** |

Bir şirkette yönetici bu adresleri kapatmış olabilir; o zaman takvim eklenemez. İki tür takvim adres istemez,
alanın altında dururlar:

- **Bu bilgisayarda** (GNOME'lu Linux): GNOME Takvim'in gösterdikleri; GNOME'un ayarlarında açtığın
  hesaplarınkiler ve kişilerinin doğum günleri de içinde. GNOME Takvim'de işareti kaldırılmış bir takvim
  önerilmez. KDE'nin takvimleri desteklenmez.
- **Resmî tatiller:** 34 ülkeden birini seç. Günler uygulamanın içindedir, 2032'ye kadar, ülkenin kendi
  dilinde ve yalnızca bütün ülkede geçerli olanlar.

Takvimdekiler notlarının arasında, kendi rengiyle durur; Nobi yalnızca okur.

- **Ne kadar güncel.** Nobi açılışta, yaklaşık yarım saatte bir ve Gün kartını açtığında son okuma beş
  dakikadan eskiyse okur. Bazı servisler adreste duranı daha seyrek yeniler; Outlook ve Proton da onlardan.
- **Hatırlatmalar** beş dakika önce gelir ya da her takvim için seçtiğin gibi: hiç, başlarken, 5, 10, 15 ya da
  30 dakika önce. Tüm gün süren ve *müsait* işaretli etkinlikler hatırlatmaz. Reddettiğin davet, takvim bunu
  yazıyorsa görünmez.
- **Katıl** toplantının sayfasını tarayıcında, davette nasılsa öyle açar. Nobi Zoom, Google Meet, Teams,
  Webex, Jitsi, Whereby, GoTo, Slack, Discord, FaceTime ve başkalarının bağlantılarını tanır. Bir şirketin adı
  `meet.` ya da `jitsi.` ile başlayan kendi sunucusunda ya da bir BigBlueButton'da düğmenin üstünde sunucunun
  adı yazar. Davetteki başka hiçbir bağlantı düğme olmaz. Katıldığın ya da × ile kapattığın, Nobi yeniden
  başlasa da bir daha söylenmez.
- **Okunamazsa** nedenini ayarlardaki satırı söyler, son kopya Gün kartında kalır. *Bu adreste takvim yok, bir
  web sayfası var*: öteki bağlantıyı al. *Takvim bu adreste paylaşılmıyor*: yeni bir adres üretilmiş ya da
  paylaşım kapatılmış; satırı kaldırıp yeniden ekle.

**Kaldır** kopyayı da adresi de siler.

### Ajan çalışırken bilgisayarı uyanık tutmak

Sistem kartındaki fincan bilgisayarın uyumasını engeller: yarım saat, bir saat, iki saat, sürekli ya da **ajan
çalışırken**. Bu sonuncusu sen vazgeçene kadar seçili kalır: bir ajan ne zaman çalışsa bilgisayar uyanıktır,
sonuncusu bitirdikten bir dakika sonra uyuyabilir. Bu sırada ekran kararabilir. Bilgisayar uyanık tutuluyorsa
kapalı adada küçük bir fincan görünür.

- Maskotun [iyi geceler](#onunla-sohbet)inin altındaki **Uyanık kal** bir seferliktir: o an çalışanların işi bitene dek, pilde
  de; sonra uyuyabilir.
- **Bilgisayar uyumasın**, [sonra başlayacak bir ajanın](#sonra-ya-da-düzenli-olarak-başlayan-ajan) saatinin yanında
  durur ve yalnız onun içindir. Fincan onu da bırakır.
- Senden cevap bekleyen bir soru onu on dakika, sessizce çalışan bir komut iki saat, ajanın arkada çalışır
  bıraktığı bir komut yarım saat uyanık tutar. Kapatılmış bir ajan sayılmaz.
- Pildeyken bilgisayar yine de uyuyabilir, **Ajan çalışırken** de orada yanmaz. Basarsan kablo takılana kadar
  pilde de geçerli olur: bir ajan ne zaman çalışsa bilgisayar uyanık kalır.
- Kapağı kapatmak, güç düğmesi ve **Uyku** her zaman üstündür. Modern Standby kullanan bir Windows dizüstü,
  pildeyken ekran karardıktan birkaç dakika sonra yine de uyuyabilir.
- Nobi kapanınca bu da biter.

## Sessizlik

Sessizken ses çalmaz, bildirim gelmez, ada kendiliğinden açılmaz. İstekler yine sıraya girer ve kapalı ada
bekleyen bir istek olduğunu söyler. Nobi'yi dört şey susturur:

- **Rahatsız etme:** adadaki ay butonu, tepsi menüsü ya da kısayol; bir saat, sabaha kadar ya da sen kapatana
  kadar.
- **Sessiz saatler,** örneğin 23:00–08:00. Başlangıcı ve bitişi aynıysa hiç sessizlik olmaz; bütün gün
  sessizlik için Rahatsız etme'yi kullan.
- **Tam ekranda sessizlik** (baştan açık): oyun, sunum ve tam ekran video için; içinde ajan çalışan bir
  terminal ya da editör sayılmaz.
- **Görüşmede sessizlik** (baştan açık): bir uygulama mikrofonunu kullanırken; [Nobi bunu nasıl
  anlar](#görüşmede-sessizlik-ve-paylaşılan-ekran).

Kendi kurduğun bir sayaç yine de çalar; bağladığın telefon da yalnızca ilk ikisine uyar.

Bunların hiçbiri yokken biten ya da hata veren işi bir bildirim, bir ses ve maskot söyler. Ama tam önünde
duran pencerede biten bir tur ses çıkarmaz; odak sayacı işlerken biten işler de. İkisini de **Ayarlar →
Bildirimler**'den kapatabilirsin.

### Görüşmede sessizlik ve paylaşılan ekran

**Görüşmede** (**Ayarlar → Bildirimler**, *Sessizlik* altında; baştan açık) mikrofona bakar: bir uygulama onu
dinlediği sürece görüşmede sayılırsın; hiçbir şey açılmaz, ses çıkarmaz, konuşmaz. Windows ve macOS aynı şeyi
kendileri de gösterir, küçük bir mikrofonla ya da turuncu bir noktayla. Uyandırma sözcüğü için ya da sesini
güzelleştirmek için hep dinleyen bir program sayılmaz, üç saattir aralıksız dinleyen de; Nobi'ye söylediklerin
de görüşme değildir. macOS bunu 14.2'den itibaren söyleyebilir. Linux'ta çekirdeğin sürdüğü mikrofonlarda,
Bluetooth kulaklıklarda da `pactl` kuruluysa çalışır. Mikrofonun kapalıyken yalnızca dinliyorsan Nobi bunu
bilemez.

**Ekran paylaşımında görünmesin** (**Ayarlar → Ada**; baştan kapalı, Windows'ta ve macOS'ta) sistemden adayı,
maskotu ve balonunu paylaşılan ya da kaydedilen görüntünün, kendi ekran görüntülerinin de dışında bırakmasını
ister. Windows bunu Windows 10'un 2004 sürümünden beri yapar. macOS işi paylaşan programa bırakır; kullandığın
programla bir kez dene.

## Kısayollar

Her pencerede çalışırlar, **Ayarlar → Kısayollar** onları değiştirir. Mac'te Ctrl, ⌃ Control; Alt, ⌥ Option tuşudur.

| Eylem | Baştaki tuşu |
| --- | --- |
| Adayı aç/kapat | `Ctrl+Alt+N` |
| İsteği reddet | `Ctrl+Alt+D` |
| Ajan başlat | `Ctrl+Alt+Shift+Space` |
| Maskota sor | `Ctrl+Alt+Space` |
| Ekranıma bak: maskota ekranını sor | Atanmamış |
| Maskotla konuş, bitince kapat | Atanmamış (Windows, macOS) |
| Sesle yaz: yazmak yerine konuş | Atanmamış (Windows, macOS) |
| Maskotu gizle/çağır | Atanmamış |
| Ajanları durdur | Atanmamış |
| Rahatsız etmeyi aç/kapat | Atanmamış |
| DÜŞÜK isteğe izin ver | Atanmamış |

- **Linux'ta bir Wayland oturumunda** Nobi'ye yalnız bir X11 penceresi odaktayken ulaşırlar. Orada masaüstünün kendi
  klavye ayarında `nobi toggle`, `nobi launch`, `nobi deny`, `nobi stop`, `nobi assistant`, `nobi look` ve
  `nobi mascot` komutlarına tuş ver ([nasıl yapılır](kurulum.md#wayland)).
- **Windows'ta** AltGr, `Ctrl+Alt` demektir; klavyenden bir harfi alacak bir varsayılan bu yüzden başka bir tuşa geçer ve
  Nobi hangisine geçtiğini söyler. Windows'ta ve Linux'ta bir harf, klavye düzeninin tuşun üstüne yazdığı harftir; macOS
  ise kısayolu tuşun yerine bağlar, orada harfler ABD klavyesindeki adlarıyla görünür.
- **Bir isteğe izin veren** baştan kapalıdır, çünkü her program klavye vuruşu taklit edebilir. Risk motorunun kendisinin
  DÜŞÜK'ün üstünde bulduğu hiçbir şeyi onaylamaz, bir kural onu ne yapmış olursa olsun; bunu Rust zorlar. Önünde olmayan
  bir kartı da onaylamaz: ada kapalıyken, sessizken ya da başka bir görünümdeyken ilk basış kartı açar, ikincisi izin
  verir.

## Nasıl çalışır

```mermaid
flowchart LR
    CC["Claude Code<br/>(terminal ya da IDE)"]
    R["nobi-hook<br/>küçük relay"]
    subgraph APP["Nobi (tepsi / menü çubuğu uygulaması)"]
        direction TB
        E["Risk motoru + kuralların<br/>(Rust)"]
        I["Ada<br/>onay kartı"]
    end
    CC -- "hook olayı, stdin'de JSON" --> R
    R -- "named pipe ya da Unix soketi,<br/>sadece senin hesabın" --> E
    E -- "bir insan gerekiyor" --> I
    I -- "izin ya da ret" --> E
    E -- "karar" --> R
    R -- "stdout'ta karar JSON'u" --> CC
```

Claude Code, Nobi'nin kayıtlı olduğu her hook olayında küçük bir relay çalıştırır: `nobi-hook`. Relay olayı
yalnızca senin hesabının açabildiği bir kanaldan iletir: Windows'ta bir named pipe, macOS'ta Library
klasöründeki, Linux'ta `~/.local/state/nobi` altındaki bir Unix soketi.

- **İzin isteği** cevabını bekler. Risk motoru onu puanlar, ilk sözü kuralların söyler: bir kural, güvenilir
  bir proje ya da oturum izni kararı anında verebilir. Gerisi adada bir karta dönüşür, senin kararın da aynı
  yoldan geri döner.
- **Diğer her çağrıdan önce** relay tek bir söz için kısa bir an bekler: devam et ya da önce sor. Fren budur;
  Nobi, bir komutun silmek üzere olduklarını da o anda saklar.
- **Bir çağrıdan sonra ve tur biterken** bir kez daha sorar. Adada yazdığın mesaj ajana böyle ulaşır;
  durmasını istediğini de böyle duyar.

Diğer ajanlar da kendi hook'larıyla, bazıları küçük bir eklentiyle, aynı relay'i kullanır.

[Başka bir makinede](#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar) bu işi oradaki relay yapar. Olayları, oradaki
hesabından başkasının açamadığı bir soketle Nobi'nin buradan başlattığı `ssh`'a verir, cevabı da geri getirir.
Konteynerde bunu `docker exec` taşır.

### Kimse cevap vermezse

Her beklemenin bir sonu vardır. Ondan sonra ajan, Nobi yokmuş gibi kendi penceresinde sorar ya da devam eder;
başka türlü olan yerler tabloda.

| Durum | Ne olur |
| --- | --- |
| Nobi çalışmıyor | Relay dinleyen kimseyi bulamaz, çıktı vermeden hemen çıkar, ajan her zamanki gibi sorar. Var olan ama meşgul bir kanal için en fazla **300 ms** bekler. |
| Nobi duraklatılmış ya da on iki istek bekliyor | Yeni istekler doğrudan terminale gider. Nobi duraklatılmışken fren hiçbir şeyi durdurmaz. |
| Ajan bir şey çalıştırmak üzere | Relay tek bir söz bekler: birkaç milisaniye. Komutun sileceği çok sayıda dosya saklanırken 2,5 sn'ye, paket denetimi açıkken bir şey kuran komutta 3 sn'ye kadar. **3 sn** içinde (Nobi daha çok zaman istediyse 8 sn) söz gelmezse çağrı devam eder. |
| Ajan bir şeyi çalıştırdı ya da turu bitiyor | Relay senden mesaj olup olmadığını, durup durmayacağını sorar: birkaç milisaniye, en çok **1,5 sn**. |
| Diğer bütün olaylar | Bağlan, yaz, çık: en çok **2 sn**. |
| Nobi donmuş | Aynı sınırlar geçerlidir; bir izin isteği, terminal sormadan önce relay'in tam **113 sn**'sini bekler. |
| Başka bir makineyle bağlantı kopuk | Oradaki relay kimseyi bulamaz ve hemen çıkar, ajan her zamanki gibi sorar. Bağlantı açıkken bilgisayarın uykuya dalarsa bu, oradaki ajana tek bir çağrıda üç saniyeden az zaman kaybettirir. |
| Ada kartı gösteremiyor | Kartın ekranda ya da sırada olduğunu doğrulamak için **800 ms**'si vardır. Sonra istek terminale döner, geç doğrulanan kart da adadan kalkar. |
| Kimse cevap vermiyor | Süre dolmadan yirmi saniye önce ada bunu bir kez daha söyler. Nobi **108 sn**, relay **113 sn** sonra bırakır (hook 120 sn ile kayıtlıdır). Ardından Claude Code terminalde sorar. |
| İstek başka yerde biter | Terminalde cevaplarsan, turu kesersen ya da oturumu kapatırsan kart adadan hemen kalkar; geçmişte **Başka yerde yanıtlandı** yazar. |
| Qwen Code | Bir hook'u en çok **60 sn** bekler; ada bu yüzden 55 sn sonra bırakır, Qwen kendi penceresinde sorar. |
| Frenin beklettiği, yoksa sormayacak olan bir ajan | **108 sn** cevapsız kalan çağrı reddedilir, ajana önce sana sorması söylenir. Başka kimse sormayacağı için bunlardan kırka kadarı sırada bekler. Ada kartı gösteremiyorsa, Nobi duraklatılmış ya da kapalıysa çağrı devam eder. |
| Cursor cevap alamıyor | Sana kendisi sorar. Yalnızca, sana sorulup da izin vermediğin bir MCP çağrısı reddedilir, çünkü Cursor onu Auto-review modunda yapardı. Relay hiç çalışamıyorsa, örneğin klasörü silindiyse, Cursor hook'lar kaldırılana kadar kabuk ve MCP komutlarını engeller. |
| Claude masaüstü uygulaması | Nobi orada uygulamanın kendi denetiminden önce sorar; Claude'daki kurallarının zaten izin verdikleri de bekler, en çok **108 sn**. Böyle bir oturumu başında kimse olmadan bırakmadan önce Nobi'yi duraklat ([ayrıntısı](kurulum.md#claude-masaüstü-uygulamasında-komutlar-adayı-bekliyor)). Plan modunda hiçbir komutu ve düzenlemeyi bekletmez; Claude'un soruları ve planı yine adaya gelir. |

## Sık sorulanlar

**Nobi ajanlarımı yavaşlatır ya da engeller mi?** Hayır. Relay, her olayı teslim edip çıkan küçük, yerel bir
program; bunun senin bilgisayarında ne kadar sürdüğünü **Ayarlar → Ajanlar**'da, Claude Code'un kartındaki
**Sağlık testi** gösterir. Yalnızca izin isteği daha uzun bekler, o da kartı ekranındayken, ve her beklemenin
[bir sonu var](#kimse-cevap-vermezse).

**Nobi kapalıysa, duraklatılmışsa ya da çökerse ne olur?** Ajanların, Nobi hiç kurulmamış gibi devam eder, her
biri kendi penceresinde sorar. O sırada adada bekleyen bir istek de böyle devam eder. Engelleyen tek şey,
relay'i silinmiş bir Cursor hook'udur; bu yüzden Nobi'yi silmeden önce [hook'larını
çıkar](kurulum.md#9-kaldırma).

**Claude Code'u otomatik modda kullanıyorum. Nobi o zaman ne yapar?** Her çağrıyı çalışmasından hemen önce
okur. `git push --force`, `rm -rf src` ya da `curl … | bash` için Claude Code'a sordurur; `ls`, bir düzenleme
ya da `rm -rf node_modules` sessizce geçer ([ayrıntısı](#claude-code-otomatik-moddayken)).

**Ajan bana gereken bir şeyi sildi. Geri alabilir miyim?** Nobi çalışırken ajanın bir komutu sildiyse büyük
olasılıkla evet: [Geri al](#ajanın-sildiğini-geri-alma) onu yerine koyar. Claude Code'un kendi
düzenlediklerini kendi `/rewind`'i geri getirir.

**Bir web sayfası ya da dosya ajanımı kandırabilir mi?** Deneyebilir: ajan için sayfadaki bir cümle seninkine
çok benzer. Nobi [böyle emirleri arar](#ajanın-okuduğu-bir-metin-ona-emir-veriyorsa); bilinen yolları tanır,
hepsini değil. Sonunda seni koruyan, geri alınamayacak olanın seni beklemesidir.

**Claude kendi isteklerini Nobi üzerinden onaylayabilir mi?** Adada hayır: onay fiziksel bir tıklama ister,
izin veren kısayol baştan kapalıdır ve yalnızca DÜŞÜK içindir, YÜKSEK ve KRİTİK basılı tutma, Linux'ta ise
terminal ister. Sesli söylenen hiçbir şey bir isteğe izin vermez; bağladığın telefon da yalnızca DÜŞÜK ve
ORTA'ya izin verir. Ama onaylanmış bir komutun başlattığı her şey senin yetkilerinle çalışır. Claude Code'un
ayarlarını değiştirebilir, Nobi'nin hook'larını kaldırabilir; böyle istekler bu yüzden KRİTİK'tir. Ayrıntılar
[tehdit modelinde](../SECURITY.md#threat-model) (İngilizce).

**Nobi bir yere veri gönderiyor mu?** Telemetrisi, hata raporu ya da kendi hesabı yok. Dışarı çıkan, senin
istediğin ya da açtığındır: bir soru, yanıtlasın diye seçtiğine; maskotla konuşurken sesin OpenAI'ye; hava
kartının yerleri Open-Meteo'ya; yeni sürüm sorusu GitHub'a. [Gizlilik
politikası](../PRIVACY.md#nobi-gizlilik-politikası) her adresi, ne zaman sorulduğunu ve neyin gittiğini sayar.

**Sunucudaki ya da dev container'daki ajanlarım da görünür mü?** Evet, [makineyi
ekledikten](#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar) sonra. Zaten kullandığın `ssh` ya da çalışan konteyner
yeter.

**VS Code, Cursor, Windows Terminal, Terminal.app ya da iTerm2 ile çalışır mı?** Evet. Nobi doğrudan Claude
Code'a bağlanır, oturumun nerede çalıştığı fark etmez. **Pencereye git** tmux'ta, kitty'de, WezTerm'de,
Terminal.app'te ve iTerm2'de oturumun kendi sekmesini ya da bölmesini açar. Başka yerde pencereyi (Mac'te
uygulamayı) öne getirir, bulamazsa proje klasörünü açar. kitty'nin buna [izin vermesi
gerekir](kurulum.md#pencereye-git-terminali-açıyor-ama-doğru-sekmeyi-değil).
