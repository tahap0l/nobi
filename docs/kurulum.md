# Nobi kurulum kılavuzu

[English](install.md) · **Türkçe** · [README'ye dön](../README.tr.md) · [Nobi'yi kullanmak](kullanim.md)

Bu kılavuz Nobi'yi indirmekten Claude Code'a bağlamaya, güncellemekten kaldırmaya kadar her
adımı anlatır. Sonda bir sorun giderme bölümü var.

> [!NOTE]
> **Mac ya da Linux mu kullanıyorsun?** 1–3. ve 8–10. bölümler Windows'u anlatır. Bu adımlar için
> [macOS](#macos) ya da [Linux](#linux) bölümünü oku — geri kalanı her sistemde aynı.

## İçindekiler

1. [Gereksinimler](#1-gereksinimler)
2. [Dosyayı indirme ve doğrulama](#2-dosyayı-indirme-ve-doğrulama)
3. [Kurulum](#3-kurulum)
4. [Kurulum sihirbazı (ilk açılış)](#4-kurulum-sihirbazı-ilk-açılış)
5. [Claude Code'a bağlama](#5-claude-codea-bağlama) ve [diğer ajanlar](#diğer-ajanlar-isteğe-bağlı)
6. [Çalıştığını deneme](#6-çalıştığını-deneme)
7. [Önerilen ilk ayarlar](#7-önerilen-ilk-ayarlar), ardından [otomatik mod](#claude-code-otomatik-moddayken),
   [ajanın sildikleri](#ajanın-sildiğini-geri-alma), [telefonun](#telefondan-onay), [maskota
   sormak](#maskota-sorma), [onunla konuşmak](#maskotla-konuşma), [sesli komut](#sesli-komut),
   [kartlar](#oturumların-altındaki-kartlar) ve [takvimlerin](#öteki-takvimlerin)
8. [Güncelleme](#8-güncelleme)
9. [Kaldırma](#9-kaldırma)
10. [Dosyalar nerede?](#10-dosyalar-nerede)
11. [Sorun giderme](#11-sorun-giderme)
12. [Kaynaktan derleme](#12-kaynaktan-derleme)
13. [macOS](#macos)
14. [Linux](#linux)

## 1. Gereksinimler

| | |
| --- | --- |
| İşletim sistemi | Windows 10 ya da 11, 64 bit — ya da macOS 11 ve üstü, bkz. [macOS](#macos) — ya da Linux, bkz. [Linux](#linux) |
| Claude Code | Windows üzerinde çalışan Claude Code (terminal, VS Code, Cursor, Claude masaüstü uygulaması…). WSL içindeki Claude Code ayarlarını başka yerde tuttuğu için kapsam dışıdır. [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) isteğe bağlıdır. |
| WebView2 | Windows 11'de ve güncel Windows 10'da hazır gelir; yoksa kurulum programı indirir. |
| Yetki | Yönetici yetkisi **gerekmez**; Nobi sadece senin kullanıcı hesabına kurulur. |

## 2. Dosyayı indirme ve doğrulama

1. [Son sürüm sayfasından](https://github.com/tahap0l/nobi/releases/latest) şunları indir:
   - `Nobi-x.y.z-setup.exe` — kurulum programı (`x.y.z` sürüm numarasıdır; aynı dosya sürümde
     `Nobi-setup.exe` adıyla da durur)
   - `SHA256SUMS.txt` — sürümdeki her dosyanın parmak izi
2. İndirdiğin dosyanın yayınlananla aynı olduğunu kontrol et. İndirme klasöründe PowerShell aç ve
   şunu çalıştır:

   ```powershell
   Get-FileHash .\Nobi*setup.exe -Algorithm SHA256
   Get-Content .\SHA256SUMS.txt
   ```

   Uzun değer, o dosya için listelenenle **birebir aynı** olmalı (büyük/küçük harf fark etmez).
   Farklıysa dosyayı çalıştırma, tekrar indir.
3. Dosyanın nerede derlendiğini de bilmek istersen GitHub'ın kendi komut satırı aracı `gh`'ye sor:

   ```powershell
   gh attestation verify .\Nobi-x.y.z-setup.exe --repo tahap0l/nobi
   ```

   4.6'dan itibaren her kurulum dosyasının herkese açık bir kayıtta, hangi iş akışından ve hangi commit'ten
   derlendiğini söyleyen imzalı bir kaydı var. Parmak izleri dosyalarla aynı sayfada durur, bu yüzden
   yalnızca indirdiğinin eksiksiz olduğunu gösterir; bu kayıt nereden geldiğini söyler. `.dmg`, `.deb` ve
   AppImage için de aynı komut çalışır.

Sürümler henüz kod imzalı olmadığı için (bkz. [kod imzalama politikası](../CODE_SIGNING_POLICY.md))
dosyanın yayımlanan dosya olduğunu sana bu kontroller söyler.

## 3. Kurulum

1. `Nobi-x.y.z-setup.exe` dosyasına çift tıkla.
2. **"Windows bilgisayarınızı korudu"** uyarısı çıkarsa: sürümler henüz kod imzalı olmadığı için
   SmartScreen yeni dosyayı tanımıyor. Parmak izini doğruladıysan **Ek bilgi → Yine de çalıştır**'a
   tıkla.
3. Kurulum birkaç saniye sürer ve `%LOCALAPPDATA%\Nobi` klasörüne yapılır. Başlat menüsünde
   **Nobi** olarak görünür. Kurulum programı, Nobi'nin bildiği dillerde Windows'unun dilini,
   diğerlerinde İngilizce konuşur.

> [!TIP]
> Sessiz kurulum için: `.\Nobi-x.y.z-setup.exe /S` (`x.y.z` yerine kendi sürümünle).

## 4. Kurulum sihirbazı (ilk açılış)

Nobi'yi Başlat menüsünden aç. Ekranın üst ortasında bir baykuş belirip seni selamlar, ardından ada
küçülür ve Nobi saatin yanındaki bildirim alanından (tepsi) nöbet tutar.

İlk açılışta dört adımlık bir **kurulum sihirbazı** açılır:

| Adım | Ne yaparsın |
| --- | --- |
| 1. Hoş geldin | Maskotunu ve dili seç: Otomatik (Windows diline göre) ya da on yedi dilden biri. |
| 2. Bağlantı | Claude Code'u (ayrıntısı aşağıda) ve Nobi'nin bu bilgisayarda bulduğu diğer ajanları bağla. |
| 3. Sağlık testi | Bağlantının uçtan uca çalıştığını gör. Sonra Nobi'den, denemen için, zararsız ya da tehlikeli bir istek göndermesini iste: adaya bir ajanınki gibi gelir, ne cevap verirsen ver hiçbir şey çalışmaz. |
| 4. Hazır | Kısa ipuçları ve iki anahtar: maskot masaüstünde de dursun mu (bitirince ekranın köşesine gelir), Nobi yeni sürüm çıkınca haber versin mi. |

Her adımı **Şimdilik atla** ile geçebilirsin; burada seçtiklerin **Ayarlar**'da da var. Sihirbazı
yeniden açmak için: **Ayarlar → Hakkında → Kurulum sihirbazı**.

## 5. Claude Code'a bağlama

Nobi, Claude Code'u **hook**'lar üzerinden görür. Hook'lar `~/.claude/settings.json`
(`C:\Users\<sen>\.claude\settings.json`) dosyasına — Claude Code'un ayarlarını `CLAUDE_CONFIG_DIR` ile başka
bir klasörde tutuyorsan oradaki `settings.json`'a — eklenir. Nobi bu değişkeni yalnızca mutlak bir yol
taşıyorsa ve Nobi'nin kendisi de onu görüyorsa izler: Başlat menüsünden açılan bir uygulama, yalnızca bir
terminalin profilinde tanımlanmış bir değişkeni görmez. Bu yüzden onu Windows hesabın için tanımla (Başlat
menüsünde "ortam değişkenleri" diye arat). Nobi'nin kullandığı dosyayı **Ayarlar → Ajanlar**'da, Claude Code
kartının **Ayrıntılar**'ında görürsün.

1. Sihirbazın **Bağlantı** adımında ya da **Ayarlar → Ajanlar → Claude Code → Bağla…** ile başlat.
2. Nobi dosyada yapılacak değişikliği **fark (diff)** olarak gösterir: eklenen satırlar yeşil. Diğer
   ayarların, yorumların ve başka araçların hook'ları olduğu gibi kalır. (Yalnız, Nobi'nin değiştireceği
   bir girdinin içinde yorum varsa Nobi bunu söyler ve bir şey yazmaz.) Fark dosyanın kendi metni
   üzerinden çıkarılır; yazma işlemi başka bir şeyin biçimini değiştirecekse onu da görürsün. Önizleme
   açıkken sayfadaki başka hiçbir şey yazılacak olanı değiştiremez. Programı Nobi'nin relay'i olan hook
   Nobi'nin sayılır: kendi komutunu relay'inkinin arkasına eklemek yerine ayrı bir hook girdisine yaz,
   güncelleme ve kaldırma ona dokunmaz. Nobi'nin durum satırı, ona eklediğin `padding` ve diğer ayarları
   korur ve Nobi'nin dilinde yazar (Türkçede "bağlam %23", İngilizcede "ctx 23%").
3. Değişikliğe göz at ve **Onayla ve bağla**'ya tıkla. Yazmadan önce aynı klasöre tarihli bir yedek
   alınır (`settings.json.bak-YYYYMMDD-HHMMSS`; henüz dosya yoksa yedek de olmaz). Yalnızca
   önizlemede gördüğün değişiklik yazılır; dosya önizlemeden sonra değiştiyse Nobi yazmayı
   reddeder ve yeni bir önizleme sunar.
4. **Ayarlar → Ajanlar → Claude Code → Sağlık testi**'ne bas. Tüm satırlar ✓ olmalı:
   - hook'lar `settings.json`'da, `PermissionRequest` ve `PreToolUse` da aralarında,
   - relay (`nobi-hook.exe`) yerinde,
   - pipe üzerinden ping ulaşıyor (birkaç milisaniye),
   - fiziksel tıklama koruması hazır.
5. **Açık olan Claude Code oturumlarını yeniden başlat.** Claude Code hook'ları oturum başlarken
   okur.

`PreToolUse` göründüğünden önemlidir: adanın cevapladığı soruları ve planları, `PermissionRequest`'i
hiç çalıştırmayan Claude masaüstü uygulamasında da bütün onayları o taşır. Geri alınamayacak olanı
[fren](#claude-code-otomatik-moddayken) de orada durdurur, Nobi bir komutun silmek üzere olduğu dosyaları
da o anda saklar. Açık bırak.

**Bağlam kullanımı, maliyet ve plan limitlerin** bir girdi daha ister: Claude Code'un durum satırı. Claude
Code kartındaki **Planının limitleri ve bağlam adada görünsün**'ü sen açana kadar kapalıdır. Kendi durum
satırın varsa terminalinde yine o görünür; Nobi önünde durur ve yalnızca birlikte okur, Nobi'yi çıkarınca
satırın olduğu gibi kalır. Windows'ta bu yapılamıyor: orada Nobi satırına dokunmaz, limitleri de gösteremez.

### Diğer ajanlar (isteğe bağlı)

Her biri oturumlarını, mesajlarını ve araç çağrılarını adada gösterir. Nobi'nin bunun ötesinde ne
yapabileceği, ajanın bir hook'a neye izin verdiğine bağlıdır:

| Ajan | İzin istekleri | [Fren](#claude-code-otomatik-moddayken) ne yapabilir | [Mesaj ve Durdur](#ajana-yazma-ve-durdurma) | Denenen sürüm |
| --- | --- | --- | --- | --- |
| Claude Code | Adada | Claude Code sorar | Var | 2.1.357 |
| Codex | Adada | Codex'e hiç sorma dendiyse ada sorar | Var; turunu kendisi bitirir | 0.180.0 |
| Cursor / Grok Build | Kabuk ve MCP istekleri adada | — | Panoya; Durdur yok | Henüz yok |
| Qwen Code | 55 saniye boyunca adada | Ada sorar | Var | 0.31.0 |
| Copilot CLI | Oturumun ilk sorusundan sonra adada | Ada sorar | Var; turunu kendisi bitirir | 1.0.129 |
| OpenCode | Adada ve kendi penceresinde | Ada sorar | Var | 1.0.224, 1.2.27, 1.19.6 ve 2'nin bir ön sürümü |
| Gemini CLI | Kendi penceresinde | Gemini kendi penceresinde sorar | Var | 0.74.1 |
| Antigravity, Amp | Kendi penceresinde | — | Panoya; Durdur yok | Henüz yok |

Denemeler Linux'ta yapıldı. Orada ada YÜKSEK ve KRİTİK'i onaylayamaz; bu yüzden bunları Qwen Code ve
OpenCode 2 kendi penceresinde sorar, Codex, Copilot CLI ve OpenCode 1 ise kendisi karar verir. Reddeden bir
kural her yerde geçerlidir.

- **Codex ve ChatGPT Work:** **Ayarlar → Ajanlar → Codex → Bağla…** aynı türden incelenmiş bir farktan sonra
  Nobi'nin hook'larını Codex'in `hooks.json` dosyasına (`$CODEX_HOME` içinde ya da `~/.codex`
  altında) yazar. Ardından hook'ları ChatGPT masaüstü uygulamasında **Ayarlar → Hooks**
  bölümünde inceleyip güvenilir olarak işaretle (liste boşsa Codex görünümünde yerel bir proje ekleyip
  listeyi yenile) ya da Codex CLI'da `/hooks` komutunu kullan. Yeni bir yerel sohbette mesaj gönder
  ve geldiğini görmek için **Sağlık testi**'ni çalıştır. Kart sonradan girdilerin güncel olmadığını
  söylerse (4.6'dan eski bir sürümden geliyorsan söyler) **Bağlantıyı güncelle…**'yi seç ve değişen hook'ları
  yeniden güvenilir olarak işaretle: Codex değişen bir hook'u o zamana kadar çalıştırmaz. Work Cloud yerel
  hook'ları çalıştırmaz. Codex planından ne kaldığı adada kendiliğinden görünür.
- **Cursor / Grok Build:** Cursor'un ajanının adı artık Grok Build. **Ayarlar → Ajanlar → Cursor / Grok Build
  → Bağla…** `~/.cursor/hooks.json` dosyasını Cursor'un belgelerine göre yazar; uygulamanın kendisiyle henüz
  denenmedi. Nobi bir kabuk isteğine cevap vermezse — kapalı ya da duraklatılmışsa, isteği geri verdiysen ya
  da süre dolduysa — Cursor sana kendisi sorar. Sana sorulup da izin vermediğin bir MCP sunucusu çağrısı ise
  reddedilir ve ajana önce sana sorması söylenir: Auto-review modunda Cursor onu başka soru sormadan yapardı.
  Nobi Cursor izin hook'larını *güvenli tarafta kapanacak* (fail-closed) biçimde kurar: relay'in kendisi
  çalışamazsa Cursor komutu engeller. Nobi'yi kaldırmadan önce bağlantıyı kaldır (bkz.
  [Kaldırma](#9-kaldırma)).
- **Gemini CLI:** **Ayarlar → Ajanlar → Gemini CLI → Bağla…** aynı türden incelenmiş bir farktan sonra
  Gemini CLI'nin kendi `settings.json` dosyasına (`~/.gemini` içinde ya da `$GEMINI_CLI_HOME`
  içindeki `.gemini` klasöründe) `nobi` adlı bir hook ekler, diğer ayarları ve yorumlarını olduğu gibi
  bırakır. Gemini CLI hook'ları açılışta okur; `/hooks` komutu onları listeler. Hook'ları bir isteğe cevap
  kabul etmez, bu yüzden cevabı Gemini'nin kendi penceresinde verirsin; orada bir soru beklediğinde ada
  söyler, istek geçmişe Gemini'ye bırakılmış olarak yazılır. Frenin durdurduğunu da Gemini sorar, hiç
  sormadığı bir modda (`--yolo`) bile.
- **Qwen Code:** aynı yoldan, kendi `settings.json` dosyası üzerinden bağlanır (`~/.qwen` içinde ya da
  mutlak bir yola ayarlıysa `QWEN_HOME`'un gösterdiği klasörde). İstekleri karta gelir. Qwen bir hook'u en
  çok bir dakika bekler; bu yüzden 55 saniye sonra kart gider ve Qwen kendi penceresinde sorar. Qwen
  Code'da hook'lar kapalıysa (`disableAllHooks` ayarı) adaya hiçbir şey ulaşmaz.
- **Copilot CLI:** aynı sayfadan; Nobi kendi dosyasını yazar: `~/.copilot/hooks/nobi.json`. Copilot hangi
  çağrıyı soracağını önceden söylemez; bu yüzden bir oturumun ilk sorusunu onun kendi penceresinde
  cevaplarsın. Nobi bundan sonra sorduğunu bilir: dosya değişiklikleri ve ORTA'dan itibaren her şey önce
  karta gelir, orada cevap vermezsen Copilot kendi penceresinde sorar. DÜŞÜK komutları hep orada sorar.
- **OpenCode:** Nobi küçük bir eklenti yazar: `$XDG_CONFIG_HOME` ya da `~/.config` altında
  `opencode/plugins/nobi.js`; OpenCode 1 için de 2 için de aynısı. Bağladıktan ya da bağlantıyı
  güncelledikten sonra OpenCode'u yeniden başlat. Sorduğu şey iki yerde de görünür, ilk cevap geçerli
  olur. OpenCode kurulduğu hâliyle neredeyse hiçbir şey sormaz; YÜKSEK ve KRİTİK çağrılarını sana getiren
  frendir.
- **Antigravity ve Amp:** yalnızca gösterilir. Nobi, Antigravity'nin `~/.gemini/config/hooks.json`
  dosyasına `nobi` adlı bir girdi, Amp için de `$XDG_CONFIG_HOME` ya da `~/.config` altına bir eklenti
  (`amp/plugins/nobi.ts`) yazar. Bu ikisi araçların belgelerine göre yazıldı; henüz çalışan bir kurulumla
  denenmedi, bu yüzden bir olay eksik ya da farklı adla gelebilir. Oturumun bittiğini bildirmezler; sessiz
  kalan her oturum gibi onların satırları da **Ayarlar → Ada → Duran oturumu listeden kaldır**'daki süre
  dolunca (değiştirmediysen 45 dakika) adadan çıkar.

Frenin beklettiği bir çağrıya 108 saniye içinde cevap vermezsen Codex, Copilot CLI ve OpenCode için çağrı
reddedilir ve önce sana sorması söylenir; yoksa çağrıyı tek söz etmeden yapacaklardı. Nobi kapalıyken ya da
duraklatılmışken hiçbir şey bekletilmez.

### Başka bir araç

Olaylarında bir komut çalıştırabilen bir araç da oturumlarını gösterebilir: olay adının önüne
`--agent <ad>` yaz, olayın JSON'unu stdin'den ver ya da hiçbir şey verme. Ad küçük harf, rakam ya da
tireden oluşur, en fazla 24 karakterdir; `claude`, `codex`, `cursor`, `chatgpt` ve Nobi'nin kendi
adları alınamaz. Olay adları Claude Code'unkilerdir (`SessionStart`, `UserPromptSubmit`, `PreToolUse`,
`PostToolUse`, `PermissionRequest`, `Notification`, `Stop`, `SessionEnd`); `session_id` taşımayan
olaylar klasör başına tek oturum sayılır. Böyle bir araç yalnızca gösterilir: relay onu hiç
bekletmez, izin isteklerine kart açılmaz ve cevap verilmez (ada, aracın kendi penceresinde sorduğunu
söyler); her istek geçmişe "ajana bırakıldı" olarak yazılır. Terminalden denemek için:

```bash
echo '{"cwd":"/tmp/demo","prompt":"merhaba"}' | nobi-hook --agent arac-adi UserPromptSubmit
```

Komutun tamamını, relay'in bilgisayarındaki yoluyla birlikte, **Ayarlar → Ajanlar → Başka bir araç**'ta
bulursun.

## 6. Çalıştığını deneme

1. Yeni bir Claude Code oturumu başlat. Ada kısa süreliğine "oturum başladı" der; fareyi ekranın üst
   ortasına götürüp adaya tıklayınca oturumunu bir satır olarak görürsün.
2. Claude'dan izin gerektiren bir şey iste, örneğin önceden izin vermediğin bir komutu çalıştırmasını.
3. Ada bir **onay kartıyla** açılır: tek satırda ne olacağı ve ne için olduğu, komutun tamamı, risk seviyesi
   ve gerekçeler.
4. **İzin ver**'e normal şekilde tıkla. YÜKSEK ve KRİTİK isteklerde butonu çubuk dolana kadar basılı
   tut (Linux'ta bunlar terminalde onaylanır: bkz. [Linux](#linux)). Yeni açılmış bir kart bir an
   tıklama kabul etmez; böylece kazara yapılan bir çift tıklama onu onaylayamaz.

İstersen **Ayarlar → Güvenlik → Risk motorunu dene** bölümüne bir komut yazıp nasıl
puanlandığını hiçbir şey çalıştırmadan görebilirsin.

Herhangi bir yapay zekâ ajanına göndereceğin mesaj için **Ayarlar → Mesaj Atölyesi**'ni açıp hedefi seç ve
taslağını incele. Onu [seçtiğin yapay zekâ](#maskota-sorma) düzeltir. Düzenlenmiş mesajı gözden geçirip
kopyalayabilirsin; hedef uygulamaya kendin yapıştırıp gönderirsin. Nobi diğer uygulamaların mesajlarını
otomatik okumaz ya da göndermez.

## 7. Önerilen ilk ayarlar

| Ayar | Nerede | Öneri |
| --- | --- | --- |
| Windows açılınca başlat | Ayarlar → Genel | Açık — Nobi kapalıyken sorular terminale düşer. |
| Fren | Ayarlar → Güvenlik | Claude Code kendisi karar verirken **YÜKSEK ve KRİTİK**, ona hiç sormamasını söylediğinde **Yalnız KRİTİK** (ikisi de varsayılan). Bkz. [Claude Code otomatik moddayken](#claude-code-otomatik-moddayken). |
| Otomatik izin | Ayarlar → Güvenlik | **Sadece DÜŞÜK** (varsayılan). YÜKSEK ve KRİTİK zaten asla otomatik onaylanmaz. |
| Yalnızca gerçek bir tıklama geçsin | Ayarlar → Güvenlik, *“İzin ver” düğmesi* | Açık (varsayılan). Dokunmatik ekran, dizüstü dokunmatik yüzeyi ya da erişilebilirlik aracı kullanıyorsan bkz. [sorun giderme](#onay-reddedildi-fiziksel-tıklama-değil). |
| Kurallar | Ayarlar → Kurallar | Şablonlardan başla: `npm test`'e izin ver, force push yasak, `.env` dosyalarını okumasın. |
| Paket denetimi | Ayarlar → Güvenlik | Sen açana kadar kapalı, çünkü bir paketi adıyla npm'e, PyPI'ye, crates.io'ya ve OSV'ye sorar. Ajanların bir şeyler kuruyorsa açmaya değer: kart o zaman paketin ne kadar yeni olduğunu, betik çalıştırıp çalıştırmadığını ve bilinen bir zararlı olup olmadığını söyler. |
| Telefondan onay | Ayarlar → Güvenlik | Sen bir telefon bağlayana kadar kapalı. Ajan çalışırken bilgisayarın başından kalkıyorsan işe yarar; [nasıl bağlanır](#telefondan-onay). |
| Silinen dosyalar | Ayarlar → Geçmiş | **7 gün** (varsayılan). Ajanların komutlarının sildikleri bu süre boyunca geri konabilir; [neleri kapsar](#ajanın-sildiğini-geri-alma). |
| Sorularını kim yanıtlasın | Ayarlar → Yapay zekâ | Kendi ChatGPT'n, Claude Code, Codex, Ollama ile bir model ya da kendi API anahtarın; balon da ilk sorunda sorar. [Nasıl](#maskota-sorma). |
| Sesli komutlar | Ayarlar → Konuşma | Sen açana kadar kapalı. Fareye uzanmak yerine “durdur” ya da “ne yapıyor” de; [nasıl](#sesli-komut). |
| Kısayollar | Ayarlar → Kısayollar | Ctrl+Alt+N adayı açar, Ctrl+Alt+D karttaki isteği reddeder. |
| Planının limitleri ve bağlam | Ayarlar → Ajanlar | Sen açana kadar kapalı. Bir oturumun bağlamının ne kadar dolduğunu, planından ne kaldığını Claude Code'un durum satırından okuyup gösterir; kendi satırın yerinde kalır ([ayrıntısı](#5-claude-codea-bağlama)). |
| Rahatsız etme | Adanın başlığındaki buton ya da tepsi menüsü; bir saatliğine ya da sabaha kadar Ayarlar → Bildirimler | Sunum ya da oyun sırasında. Tam ekranda zaten kendiliğinden sessizleşir. |

Birini mi arıyorsun? Sayfaların üstündeki alan (`Ctrl+K`, Mac'te `⌘K`) bir ayarı insanların ona verdiği
adlarla bulur: `koyu tema`, `pomodoro` ya da `telegram`; pencere hangi dilde olursa olsun Türkçe ya da
İngilizce, aksanlı ya da aksansız (`guvenlik` Güvenlik'i bulur).

**Ayarlar → Hakkında** ayarlarını bir dosyaya dışa aktarır ve bu bilgisayarda ya da başka birinde
yeniden içe aktarır. İçe aktarma yalnızca Nobi'nin kendi ayarlarını kabul eder (dışa aktarılan
dosyada `"nobiSettings": 1` bulunur); Claude Code'un `settings.json` dosyası dahil başka hiçbir
JSON'u almaz. Dosyada geçmeyen ayarlar olduğu gibi kalır. Dosya bir korumayı kapatacak, şimdikinden
fazlasını geçirecek ya da reddeden veya soran bir kuralını götürecekse Nobi önce bunları tek tek söyler;
olduğu gibi ya da onlar olmadan içe aktarırsın. İçe aktarma da **Varsayılanlara dön** de yerini
aldıkları ayarları dosyanın yanında `settings.bak-<tarih>.json` adıyla saklar, **Geri al** onları geri
getirir; sıfırlama hook'larına dokunmaz ve kurulum sihirbazını geri getirmez.

### Claude Code otomatik moddayken

Otomatik modda Claude Code neyi çalıştıracağına kendisi karar verir ve kimseye sormaz. İzin listesindeki
bir komut için de, izin sorularını kapattıysan (`bypassPermissions`, `--dangerously-skip-permissions`) her
şey için de böyledir. Nobi bu çağrıları yine de, çalışmalarından hemen önce okur; freni de geri
alınamayacak olanları Claude Code'a sordurur.

- **Hangilerini:** Claude Code kendisi karar verirken YÜKSEK'ten itibaren, ona hiç sormamasını
  söylediğinde KRİTİK'i. İkisini de **Ayarlar → Güvenlik → Fren**'den ayarlarsın: **YÜKSEK
  ve KRİTİK**, **Yalnız KRİTİK** ya da **Kapalı**. Kurulu paketlerin, önbelleklerin, geçici dosyaların ve
  git'in yok saydığı bir derleme klasörünün silinmesi sorulmaz.
- **Ne görürsün:** her zamanki kartı. Claude Code'un hiç sormayacağı bir moddaysan isteği frenin sordurduğu
  üstünde yazar. Cevap vermezsen soru her zamanki gibi terminalde bekler.
- **Bir betikte** (`claude -p`) soracak kimse yoktur: frenin durdurduğu çalışmaz, Claude nedenini öğrenir.
  Geçmişte görünür.
- **Sorun etmediğin bir şeyi mi soruyor?** **Ayarlar → Kurallar**'da tam o komut için riski yeniden
  puanlayan bir kural ekle. Tersi de geçerli: reddeden ya da her zaman soran bir kural, fren neye ayarlı
  olursa olsun her modda işler.
- **Hiç mi sormuyor?** Nobi'nin çalışıyor ve duraklatılmamış olması, **Ayarlar → Ajanlar → Claude Code →
  Ayrıntılar**'da `PreToolUse` ve `PermissionRequest` olaylarının açık olması gerekir; biri eksikse *Fren*
  kartı söyler.

Yine de kimseye sorulmadan çalışanlar oturumun sayfasında sayılır. YÜKSEK ya da KRİTİK olan zaman
çizelgesinde işaretlenir ve **Ayarlar → Geçmiş**'te yer alır.

### Ajanın sildiğini geri alma

Bir komut dosya silmeden ya da git'e değişikliklerini attırmadan önce (`git reset --hard`,
`git checkout -- .`, `git restore .`, `git clean`) Nobi onları saklar. Yerlerine koymak için **Geri al**'a
tıkla:

- oturumun sayfasında: adada satırına tıkla, liste **Geri alınabilir** başlığının altında;
- ya da **Ayarlar → Geçmiş**'teki ilk kartta; orada bütün oturumlarınki durur.

Her şey eski yerine döner. Yerine bu arada başka bir dosya gelmişse ona dokunulmaz, seninki listede kalır;
**Yanına kopyasını koy** onu başka bir adla geri getirir (`app (eski kopya).ts`). git'in attıkları dosyalarına
değişiklik olarak döner, commit'e hazır (staged) olarak değil.

- **Ne kadar süre:** 7 gün; istersen 1, 30 ya da **Kapalı**. Hepsi birlikte en çok 1 GB yer tutar, dolunca
  en eskiler gider.
- **Kimin sildikleri:** Claude Code'un, Codex'in, Qwen Code'un, Gemini CLI'nin, Copilot CLI'nin ve
  OpenCode'un her komutu; Cursor'un da Nobi'ye sorulan komutları. Nobi'nin çalışıyor olması gerekir;
  duraklatılmış olması fark etmez.
- **Saklanmayanlar:** yeniden kurulanlar ve derlenenler (`node_modules`), geçici klasördekiler; bir betiğin
  kendi sildikleri; komutun bir değişkenle ya da başka bir komutun çıktısıyla adlandırdığı dosya; başka bir
  bilgisayarda silinenler (`ssh`); atılan bir stash, silinen bir dal, `git clean`'in çalıştığı deponun
  içindeki başka bir depo; tek seferde 50.000 dosyayı ya da 512 MB'ı aşanlar ve `shred` gibi iz bırakmamak
  için silinenler. Komut, Nobi'nin saklayamadığı ya da ne olduğunu çözemediği bir şeyi siliyorsa kartında
  yazar; yalnızca bir kısmı olsa bile.
- **İyi bir nedenle silinmiş bir sır mı?** O da Nobi'nin klasöründe, yalnız senin hesabının açabildiği
  yerde durur. Listede yanındaki **Kalıcı olarak sil** onu, **Boşalt…** hepsini kaldırır.

### Ajana yazma ve durdurma

Adada bir oturumun satırına tıkla: ajanın son söylediğinin altında bir mesaj kutusu, sayfanın üstünde
**Durdur** var.

- **Çalışırken** ajan mesajını, içinde olduğu adımın sonucuyla ya da turu biterken alır ve işine onunla devam
  eder. O zamana kadar mesaj kutunun altında bekler, tek tıkla geri alırsın. Aynı anda iki mesaj bekleyebilir,
  her biri en çok 4.000 karakterdir.
- **Turu bittiyse** Nobi mesajı Claude Code'un kendi kutusuna yazar; bunun için oturumun tmux'ta ya da
  uzaktan kumandası açık kitty'de çalışması ve kutunun boş olması gerekir: oradaki bir taslağına
  dokunulmaz. Codex onu, sürümünde varsa, hangi terminalde olursa olsun kendi komutuyla (`codex queue`)
  alır. Başka yerde mesaj panoya konur ve oturumun penceresi öne gelir, sen yapıştırırsın.
- **Durdur**, ajanın içinde olduğu adımı bitirmesine izin verir, turunu orada kapatır. tmux'taki ya da
  kitty'deki Claude Code ise, Esc'e basmışsın gibi, bir komutun ortasında bile hemen durur. Adanın
  üstündeki kırmızı düğme, üç saniye içinde ikinci bir tıklamayla, çalışan bütün ajanları durdurur; bunun
  kısayolu **Ayarlar → Kısayollar**'dadır ve sen seçene kadar boştur, tepsi menüsünde de **Bütün ajanları
  durdur** var. Duran ajan bir sonraki mesajını bekler. Codex'e ve Copilot CLI'ye yalnızca durması
  söylenebilir; durana kadar her adımları reddedilir.
- **Cursor, Antigravity, Amp** ve kendi bağladığın araçlar çalışırken dinlemez: onlarda mesaj hep panoya gider,
  **Durdur** da yoktur.

Ada bazen bir ajanın **dönüp duruyor olabileceğini** söyler: aynı bir ila üç adımı aynı sonuçlarla dört kez
atmıştır, bir şey beş kez başarısız olmuştur, art arda altı hata almıştır ya da aynı değişikliği üçüncü kez
yapmıştır. Bu, yaptıklarından, senin bilgisayarında sayılır ve hiçbir şeyi durdurmaz. **Tamam** notu kaldırır.

### Ada bir oturum için ne gösterir

**Listede** seni bekleyen oturumlar en üstte durur, ajan kendi terminalinde sorduğunda da. Biten ama daha
bakmadığın oturumun bir noktası vardır, dinlenen tek satıra iner. Satır, oturumun başlığıyla adlanır,
`/rename` ile verdiğin ya da Claude Code'un verdiği; başlık yoksa oturumun başladığı klasörle. Claude Code'a
terminalinde cevap verirsen, orada Esc'e basarsan ya da onu kapatırsan ada bunu bilir. Bir dosyayı düzenlerken
kapalı ada dosyanın adını, eklenen ve silinen satırları gösterir (**Ayarlar → Ada**'dan kapatılır).

**Satıra tıklayınca** oturumun sayfası açılır:

- **Ajanın son söylediği** ve son turu için tek satır: kaç dosya değişti, kaç satır eklendi ve silindi, kaç
  dosya silindi, kaç araç kullanıldı, kaç isteğe izin verildi, kaçı reddedildi, kaçı otomatik karara bağlandı,
  ne sorulmadan çalıştı ve ne kadar sürdü. Bunlar yalnızca sayılardır, hiçbir zaman bir dosya adı ya da komut
  değil. Cevap gibi bellekte tutulur, Nobi kapanınca gider. Hatayla biten bir tur nedenini söyler; **Yeniden
  dene** ajana yeniden denemesini yazar.
- **Önce buna bak** bakmaya değeni söyler: yok olan ya da kapatılan testler, susturulan denetimler, yeni
  paketler, değişen bir iş akışı, dosyaya yazılmış bir anahtar, yüz satırdan fazla kısalmış bir dosya, yarım
  bırakılmış iş. Nobi bunu gördüğü farklardan çıkarır; bir komutun değiştirdiğini bilmez.
- **Ne kadar dolduğu.** [Durum satırını](#5-claude-codea-bağlama) açtıysan oturumun bağlamı ve maliyeti, 5
  saatlik ve haftalık plan limitlerin. Codex'in limitleri kendiliğinden gelir. Adanın üst satırı sınırına daha
  yakın olanı söyler, kapalı ada onu %80'den itibaren gösterir, %80'de ve %95'te de haber verir. Son değerler,
  sıfırlanana kadar Nobi yeniden başlasa da kalır.

**Riskli bir isteğin kartında** ajanın *az önce okudukları* durur: son iki mesajından beri sayfalar,
issue'lar, başka klasörlerin dosyaları, bağlı servisler. Bu bir bulgu değil, bilgidir: seviyeyi yükseltmez,
satırın olmaması da bir şey kanıtlamaz. Araçlarını bildiren bir ajan ister: Claude Code, Codex, Gemini CLI,
Qwen Code, Copilot CLI ve OpenCode bildirir.

**Haftalık özet** geçen haftanın sayılarını geçmişinden bir kez gösterir: pazartesi sabahından sonra, ada boş
olduğu ilk anda. Tepsi menüsündeki **Haftalık özet** onu her gün açar, **Ayarlar → Geçmiş** kapatır. **Görsel
olarak kaydet** onu bir PNG yapar; en yoğun projenin adı sen işaretlemedikçe görsele girmez.

### Ajanın okuduğu bir metin ona emir veriyorsa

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

Bir proje, bir ajana ya da editöre sormadan program çalıştıran dosyalar getirebilir: oturum başlarken
çalışan bir hook, klasör açılınca çalışan bir görev, projeyle birlikte yüklenen bir eklenti. Bir kez
güvendiğin klasöre böylesi bir başkasının commit'iyle de gelebilir. Nobi bu dosyalara oturum başlarken,
her mesajında ve commit getiren bir komuttan sonra bakar; neyin, ne zaman çalıştığını ve bunu hangi
dosyanın yazdığını ada bir kez söyler. **Göster** o dosyayı açar.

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

### Ajan çalışırken bilgisayarı uyanık tutmak

Sistem kartındaki fincan bilgisayarın uyumasını engeller: yarım saat, bir saat, iki saat, sürekli ya da **ajan
çalışırken**. Bu sonuncusu sen vazgeçene kadar seçili kalır: bir ajan ne zaman çalışsa bilgisayar uyanıktır,
sonuncusu bitirdikten bir dakika sonra uyuyabilir. Bu sırada ekran kararabilir. Bilgisayar uyanık tutuluyorsa
kapalı adada küçük bir fincan görünür.

- Senden cevap bekleyen bir soru onu on dakika, sessizce çalışan bir komut iki saat, ajanın arkada çalışır
  bıraktığı bir komut yarım saat uyanık tutar. Kapatılmış bir ajan sayılmaz.
- Pildeyken bilgisayar yine de uyuyabilir. **Ajan çalışırken**'e iki kez basarsan, yani kapatıp yeniden
  açarsan, o an çalışanlar bitirene kadar uyanık kalır.
- Kapağı kapatmak, güç düğmesi ve **Uyku** her zaman üstündür. Modern Standby kullanan bir Windows dizüstü,
  pildeyken ekran karardıktan birkaç dakika sonra yine de uyuyabilir.
- Nobi kapanınca bu da biter.

### Nobi'nin önerdiği kurallar

**Ayarlar → Kurallar**, son 30 gündeki cevaplarından çıkan kurallarla başlar: en az iki ayrı günde beş ya
da daha çok kez izin verip hiç reddetmediğin ya da üç kez reddedip hiç izin vermediğin istekler. Her
birinde neye dayandığı yazar. **Kuralı ekle** onu kurallarının sonuna koyar, **İstemiyorum** bir daha
önerilmemesini sağlar; hemen ardından çıkan **Geri al** bundan döner. İzin veren bir öneri, zaten otomatik
izin tavanının geçirdiğinden fazlasını kapsamaz.

### Telefondan onay

Bilgisayarda kimsenin cevaplamadığı bir istek, kendi Telegram botunla telefonuna gelebilir:

1. Telegram'da `@BotFather`'a `/newbot` yaz ve botuna bir ad ver. Cevabında botun anahtarı gelir.
2. Anahtarı **Ayarlar → Güvenlik → Telefondan onay** bölümüne yapıştırıp **Bağla**'ya bas.
3. Nobi altı haneli bir kod gösterir. Beş dakika içinde o kodu telefonundan botuna gönder.

Bundan sonra bir istek, 20 saniye cevapsız kalınca telefonuna gider; süreyi 5 ile 60 arasında seçebilirsin.
Bir istek toplam 108 saniye yaşar, cevaplamak için kalan süre budur. Telefondan DÜŞÜK ve ORTA riske izin
verebilirsin; YÜKSEK ve KRİTİK orada yalnızca reddedilir, bir soru ya da plan ise yalnızca haber verilir.
Mesaja sığmayan ya da içinden bir sır çıkarılan istek de orada yalnızca reddedilebilir: telefon ancak
bütünüyle gösterdiğine izin verir. Adadaki kart yerinde kalır; hangisi önce cevaplanırsa o geçerlidir.

- **Telegram'ı kilitle.** Onu açabilen herkes senin yerine cevap verebilir. Telegram'a bir kilit kodu
  koy ve iki adımlı doğrulamayı aç.
- **Telegram, taşıdığı mesajı okuyabilir.** Nobi gizli görünen değerleri önce çıkarır, ama alışılmadık
  bir tanesi gözden kaçabilir. Komutlarını başkasının görmemesi gereken işlerde telefonu kapalı tut.
- **Bir şey gelmiyor mu?** Bilgisayarın uyanık, Nobi'nin çalışıyor olması gerekir; rahatsız etme ve
  sessiz saatler telefon için de geçerlidir. Botu yalnızca Nobi kullanmalı, çünkü Telegram her mesajı
  tek bir okuyucuya verir. Karttaki **Deneme mesajı gönder** neyin yanlış olduğunu söyler.

### Masaüstündeki maskot

İstediğin yere koy; orada kalır, ada onun yerinde açılırsa kenara çekilir. Ekranın kenarından dışarı
bırakırsan yalnızca yüzü görünecek biçimde saklanır. `Ctrl` (Mac'te `⌘`) ile tekerlek onu büyütür, küçültür.

- **Tek tık** balonunu, **çift tık** adayı açar. **Sağ tık** menüsünü açar: bugün ne var, ne kadar hareketli
  olsun, ne giysin; bir de 15 dakika, bir saat, sabaha kadar ya da sen çağırana kadar gizlenmesi.
- **Fırlat onu:** havada takla atar, ekranın kenarından seker, başı dönerek doğrulur; yoldayken
  yakalayabilirsin. Her biri kendi yapısına göre düşer: robot taş gibi, hayalet tüy gibi, penguen de kayar
  gider.
- **Bir pencerenin üst kenarına koy:** orada oturur, pencereyi taşıyınca onunla gider, pencere gidince düşer.
  *Hareketli* iken pencerelere kendiliğinden uğrar, sonra yerine döner.
- **“Buraya gel”**, söylesen de yazsan da, onu imlecin yanına getirir. “Dans et” yedi saniye kadar süren bir
  danstır, her birinin ritmi kendine; “numaranı yap” yalnızca onun türünün yapabildiği içindir.
- **Ne kadar hareketli** olacağını **Ayarlar → Maskot** belirler, *Yalnızca gerekince*'den *Hareketli*'ye.

### Maskota sorma

Masaüstündeki maskota tıkla ya da `Ctrl+Alt+Space`'e bas ve yaz. Sen yazarken balon, Enter'ın ne yapacağını ve
başka ne olabileceğini gösterir; ↓ ve ↑ ile seçersin. Shift+Enter yeni satıra geçer, Esc balonu kapatır.
Maskot kendi anladığını hemen yapar ve bunun için hiçbir yapay zekâya sormaz:

| Yaz | Ne olur |
| --- | --- |
| `çay 4 dk`, `5 dakika zamanlayıcı kur` | En çok bir haftalık bir sayaç, aynı anda yirmi taneye kadar. Nobi yeniden başlasa da sürer. Süre dolunca maskot söyler ve sayaç çalar, sessiz saatlerde ve görüşmede de: yirmi saniye içinde üç kez ya da sen yanıtlayana, balonu kapatana kadar. Sesini **Ayarlar → Bildirimler** kapatır. |
| `cuma 15'te annemi ara`, `her gün 8'de vitamin` | Gün kartında bir not ve hatırlatması |
| `yarın ne var?`, `yarın yağmur var mı?` | O günün notlarını, Hava kartındaki yerin havasını gösterir |
| `duraklat`, `sonraki şarkı`, `ne çalıyor` | Oynatıcına gider ve onu düğmeleriyle gösterir. Birden çoğu açıksa bu, Medya kartında seçtiğin, seçmediysen en son çalmaya başlayandır; `duraklat` sesi gelene gider ve hiçbirini başlatmaz. |
| `ses 40`, `mikrofonu kapat`, `koyu mod`, `ekran görüntüsü`, `ekranı kilitle`, `2 saat uyanık tut` | Tam olarak bunu, bilgisayarının kendi düğmeleriyle |
| `spotify'ı aç`, `example.com` | Programı ya da sayfayı açar |
| bir YouTube, Vimeo ya da Twitch videosunun bağlantısı | *Burada izle* onu [Nobi'nin bir penceresinde](#oturumların-altındaki-kartlar) oynatır; istersen tarayıcında açılır |
| `sessiz ol`, `kim bekliyor`, `saklan`, `dans et`, `ayarları aç` | Aynı adlı [sesli komut](#sesli-komut) ne yapıyorsa onu. Buraya yazarak bir istek cevaplanmaz, bir ajan durdurulmaz. |
| `%18 340`, `10 mil kaç km` | Sonucu, sen yazarken gösterir |
| `100 $ kaç ₺` | Parayla da aynı: Enter günün kurlarını getirir, sonraki birkaç saat sonucu sen yazarken gösterir |

Kalan her şey bir sorudur; ilkinde balon kimin yanıtlayacağını sorar:

- **ChatGPT:** **ChatGPT ile devam et**, tarayıcında OpenAI'nin sayfasını açar. Orada giriş yapıp Nobi'nin
  planını (Plus ya da Pro) kullanmasına izin verince balon kendiliğinden devam eder. Nobi bunun için API
  anahtarı istemez; parolanı da sohbetlerini de görmez. Planının haftada ne kadarını kullanabileceğini
  ChatGPT'de sen belirlersin: **Ayarlar → Yapay zekâ**'daki **Kullanımı yönet** o sayfayı açar. Yanındaki
  **Çıkış yap** erişimi bitirir; bir ay kullanılmazsa kendiliğinden de biter.
- **Claude Code** ya da **Codex:** bu bilgisayardaysa ve orada oturumun açıksa, oradaki planınla. Nobi onu
  yalnızca o soru için, boş bir klasörde, ayarların, hook'ların, MCP sunucuların ve kabuk olmadan başlatır.
  Yapabildiği tek şey web'de aramaktır.
- **Kendi API anahtarın,** OpenAI, Anthropic, Google Gemini ya da OpenRouter için: **Ayarlar → Yapay zekâ**'da
  üreticiyi seç ve anahtarı kaydet. Nobi kullanabildiğin modelleri listeler, sen başkasını seçene kadar uygun
  birini kullanır. OpenAI ile aynı dili konuşan başka bir sunucu için **OpenAI uyumlu sunucu**'yu seç,
  adresini (LM Studio için `localhost:1234/v1`) ve isterse anahtarını yaz.
- **Ollama:** **Ayarlar → Yapay zekâ**'da seç. Bu bilgisayardaki bir modelle yanıtlar; **cloud** etiketli
  biriyle ancak onu sen seçersen.

Sunulanların sonundaki *Web'de ara* bunun yerine tarayıcını açar; hangi arama motoruyla olduğunu **Ayarlar →
Maskot** söyler.

**Ekranını göster:** maskotun menüsünden ya da balonundaki **+**'nın altından **Ekranıma bak**'ı seç ya da ona
bir kısayol ver (**Ayarlar → Kısayollar**). Balon, farenin bulunduğu ekranı Nobi'nin kendi pencereleri olmadan
gösterir; birden çok ekranın varsa ötekine de geçebilirsin. Sorduğun yeri çerçevele ya da üstüne tıkla:
yalnızca orası sorulur. En sık sorulanlar tek basış uzakta, istersen kendi sorunu yaz. Sen sormadan hiçbir şey
gönderilmez. Bir fotoğrafı göndermeden önce baktığın gibi önce resme bak: arkada açık duran bir sohbet de
içindedir, bir yeri çerçevelersen yalnızca orası gider. Maskot hiçbir yere tıklamaz; olmayan bir düğmenin
adını da söyleyebilir.

**Dosyanı ona ver:** maskotun, balonunun ya da adanın üstüne bırak ya da balondaki **+**'ya bas. Dosya satırda
durur, balon da bilmek isteyebileceklerini sunar: *Bu ne?*, *Benden ne istiyor?*, *Neye dikkat etmeliyim?*,
*Çevir*. Ya da kendi sorunu yaz. Yapıştırdığın, bir satırdan uzun bir metin de öyle durur; onun için *Yazımını
düzelt*, *Çevir*, *Kısalt* ve *Açıkla* vardır. Sonra Enter sonucu kopyalar ve balonu kapatır. Bir metinde
parola ya da anahtar gibi görünen bilgisayarında kalır, sonuçta yerine konur.

- **Okudukları:** 7 MB'a kadar PDF; resim (HEIC yalnızca Mac'te); 50 MB'a kadar Word, Excel, PowerPoint ve
  OpenDocument, web sayfası ve her türlü metin; bunların sözlerinden ilk 90 KB gider. Codex'e, Ollama'ya ve
  kendi sunucuna PDF gitmez.
- **Onunla ilgili bir yanıt** hatırlatma, sayaç ya da kopyalanacak bir metin önerir, açılacak bir adres hiç
  önermez, çünkü sözü edilen şeyi bir başkası yazmıştır. Bir tutara ya da bir güne göre davranmadan önce
  mektubun kendisine bak.

**Ayarlar → Yapay zekâ**, **Burada sor** ve Mesaj Atölyesi için de, kimin yanıtlayacağını değiştirir, bir
yanıt için ne kadar düşünüleceğini belirler; **Kimse** yanıtları kapatır. Sana ait bir şey de gidiyorsa, bir
dosya, bir metin, ekranının resmi ya da gününle ilgili bir soruda notların ve takvimlerinin önündeki iki
haftası, web'de hiçbir şey aranmaz. Soru da yanıt da saklanmaz: balon kapanalı beş dakika olunca konuşma
unutulur.

### Maskotla konuşma

Windows'ta ve macOS'ta. Maskotun balonundaki dalgaya bas ya da menüsünden **Konuşalım…**'ı seç, *Dinliyorum*
yazısını bekle ve konuş. Sesli, kendi dilinde ve kendi huyuyla yanıt verir, sözünü kesebilirsin;
konuştuklarınız balonda yazılı durur.

Yazarak isteyeceğini söyle: “çay için on dakika say”, “yarın ne var”, “sesi biraz kıs”, “Spotify'ı aç”.
İstediğin hemen yapılır ve balonda durur, yanında geri alma ya da durdurma düğmesiyle. Bilgisayarından dışarı
çıkan, en başta bir web sayfası, orada senin basmanı bekler. Sesin kendisinin bilemediği, “dün akşam kim
kazandı?”, balonda sana kim yanıt veriyorsa ona sorulur.

İki şeyden biri gerekir; ikisi de varsa Codex kullanılır:

- **Codex** 0.160 ya da daha yenisi, bu bilgisayarda, ChatGPT ile oturum açılmış (`codex login`), Plus ya da
  daha büyük bir planda. Konuşma o plandan sayılır.
- **Bir OpenAI API anahtarı,** **Ayarlar → Yapay zekâ**'da kaydettiğin gibi. Ücret o anahtara yazılır.

Sistem ilk seferinde Nobi'nin mikrofonu kullanıp kullanamayacağını sorar. Mikrofon konuşma bitene kadar
açıktır, balon da ada da bunu hep söyler; balondaki mikrofon düğmesi onu kapatır ve yeniden açar.

- **Kapatmak için** aynı düğmeye ya da Esc'ye bas veya vedalaş. Bir dakika ses çıkmazsa, ekran kilitlenirse,
  bilgisayar uyursa ve bir saat dolunca maskot kendisi kapatır.
- **Konuşmada söylenen hiçbir şey bir isteğe izin vermez,** bir ajana cevap olmaz, onu durdurmaz, Nobi'yi
  duraklatmaz.
- **Olmuyor mu?** Balon nedenini söyler ve altına `codex refused:404` gibi kısa bir kod yazar. Yardım
  edebilmemiz için bize o kod ile Nobi'nin kayıt dosyasındaki (**Ayarlar → Hakkında**) `live:` ile başlayan
  son satır yeter. İkisinde de konuştuklarından tek söz yoktur.
- **Balonda dalga yok mu?** Linux'ta Nobi'nin kullandığı web görünümü böyle bir görüşme yapamıyor.

### Sesli komut

Bir kısayola basılı tut, “durdur” de, bırak: Nobi birkaç sözü bilgisayarında kendisi anlar.

1. **Ayarlar → Konuşma**'yı aç ve **İndir ve aç**'a bas. Söylediklerini anlayan dosya (80 MB) Nobi'nin
   GitHub'daki sürümlerinden bir kez iner; ondan sonra bunun hiçbiri bağlantı istemez.
2. **Bir dene**'ye bas ve o sayfadaki sözlerden birini söyle. Nobi orada yalnızca ne anladığını gösterir.
3. Artık her pencerede `Ctrl+Alt+V`'ye basılı tutup konuş ya da bir kez basıp konuş: sustuğunda anlar. Adanın
   dinlediğini söylemesini bekle; bunu mikrofon açılınca söyler. Adadaki mikrofon düğmesi de aynı işi görür.
   Bir Wayland oturumunda kısayol Nobi'ye yalnızca bir X11 penceresi odaktayken ulaşır: orada o düğmeye bas ya
   da `nobi listen` komutuna bir tuş ver ([Wayland](#wayland)).

| Söyle | Ne yapar |
| --- | --- |
| “Durdur”, “Hepsini durdur” | Çalışan ajanı durdurur; birden çok ajan çalışıyorsa “durdur” hangisi olduğunu sorar |
| “Reddet” | Karttaki isteği reddeder |
| “Ne yapıyor”, “Kim bekliyor” | Ajanların ne yaptığını söyler; seni bekleyeni açar |
| “Claude'a yaz” | En son çalışan ajanın mesaj kutusunu açar; Windows'ta ve macOS'ta sistemin diktesi de başlar |
| “Sessiz ol”, “Sesini aç” | Rahatsız etmeyi bir saatliğine açar; yeniden kapatır |
| “Bir”, “İkincisi” ya da cevabın kendi sözleri | Karttaki soruda, ilk dört cevaptan o cevabı seçer |
| “Gönder” | Her soru cevaplanınca seçtiğin cevabı gönderir |
| “Duraklat”, “Devam et” | Bir tıkla onayladıktan sonra Nobi'yi duraklatır; yeniden nöbete koyar |
| “Saklan”, “Buraya gel”, “Dans et”, “Numaranı yap” | Masaüstündeki maskot için |
| “Adayı aç”, “Kapat”, “Asistanı aç”, “Ayarları aç”, “Sayacı başlat” | Adı üstünde |

Her birinin başka söyleniş biçimleri de var ve Nobi'nin her dilinin kendi sözleri var: hepsi o sayfada.

- **Hiçbir söz bir isteğe izin vermez,** hiçbiri bir planı onaylamaz. Ses bir videodan da gelebilir. “İzin
  ver” kartı açar, basmayı sana bırakır.
- **Bir cevap iki adımda gider.** Söyle, neyin seçildiğine bak, sonra “gönder” de. Bu beş saniye içinde, tek
  bir cevap için ve yalnızca Nobi onu kendisi duyduysa geçerlidir.
- **Yalnızca o sırada dinler.** Mikrofon, basmandan sözün sonuna kadar, en çok 12 saniye açıktır ve ada
  bunu hep gösterir. Ses, yaklaşık bir saniye sonra anlaşılana kadar bellekte durur. Hiçbir zaman yazılmaz
  ya da gönderilmez; kayıt dosyasına yalnızca hangi komut olduğu yazılır.
- **Nobi dinlerken çalan şey kısılır,** sonra eski sesine döner: Mac'te medya kartı açıkken, Linux'ta `pactl`
  varsa (`pulseaudio-utils` paketi, Arch'ta `libpulse`).
- **Seni duymuyor mu?** Windows'ta **Ayarlar → Gizlilik ve güvenlik → Mikrofon**'a, Mac'te **Sistem
  Ayarları → Gizlilik ve Güvenlik → Mikrofon**'a bak. Linux'ta Nobi, hangisi varsa `parec`
  (`pulseaudio-utils`), `pw-record` (`pipewire`) ya da `arecord` (`alsa-utils`) ile dinler.
- **Bir sözü başkasıyla mı karıştırıyor?** Şimdiye kadar yalnızca yapay seslerle denendi, on yedi dilin hepsinde.
  Ne söylediğini ve hangi dilde olduğunu [bize yaz](https://github.com/tahap0l/nobi/issues).
- Aynı sayfada *İndirilen dosya*'nın yanındaki **Sil** 80 MB yer açar ve sesli komutu kapatır.

### Oturumların altındaki kartlar

Oturumların altındaki sırada bir basış kartı açar, ikincisi kapatır; hangilerinin orada olacağını **Ayarlar →
Kartlar** söyler.

- **Medya** ne çaldığını oynatıcının kendi düğmeleriyle gösterir: şarkıda karıştırma ve tekrar; filmde, derste
  on saniye geri, on saniye ileri ve hız. Birden çok oynatıcı açıksa simgeleri yan yana durur: birine basınca
  kart onun olur, bir daha basınca penceresi öne gelir. Ay düğmesi müziği bu şarkı bitince ya da 15, 30, 60
  dakika sonra durdurur.
- **Çalışırken bir video.** Bir YouTube, Vimeo ya da Twitch bağlantısını Medya kartına ya da maskotun balonuna
  yapıştır. Sitenin kendi oynatıcısı ötekilerin üstünde duran küçük bir pencerede açılır: üstteki şeridinden
  tutup taşı, kenarından çekip büyüt. Oklu düğme aynı saniyeden tarayıcında sürdürür. Düğmeleri Medya kartında
  da vardır; bir istek her zaman onun üstünde açılır.
- **Gün** kendi sözlerinle yazdığın notları alır, ne anladığını satırın altında gösterir; × bir parçasını geri
  verir. Yanıtlamadığın bir hatırlatma bir saat sonra kapalı adada küçük bir zile çekilir ve kartın en üstünde
  bekler. Önceki günden açık kalanı tek basışla bugüne taşırsın. Haftanın yanındaki oklar kartı büyütür:
  noktalarıyla bir ay, gün ve ardından gelenler, ne kadar kaldığıyla.
- **Hava** adını yazdığın her yer için çalışır, °C ya da °F ile. Büyütülünce dışarı çıktığın dört saate kadar
  alır, işe, köpekle, bisikletle, ve her birinde seni neyin beklediğini söyler; dört başka yere kadar da;
  **Göster** ile hava kalitesi ve polen de gelir. Şehrinde yağmur yağarken maskot şemsiyesini açar.
- **Odak** 25 dakikadır, istersen 5 ile 180 arası. Düğmelerinin yanındaki dalgalar yağmur, rüzgâr, deniz ya da
  uğultu ekler; sesler bilgisayarında üretilir, sayaçla başlayıp onunla biter, sana ihtiyacı olan bir şey
  olunca geri çekilir. O sırada maskot bir bere örer ve gece yarısına kadar takar.
- **Sistem** işlemcinin, belleğin ve ekran kartının ne kadar dolu olduğunu ve hangi ajanın kullandığını
  söyler. Altındaki düğmeler bilgisayarının kendi düğmeleridir,
  [fincan](#ajan-çalışırken-bilgisayarı-uyanık-tutmak) da.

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

### Asistan ve yeni oturum

Adanın üstündeki ✦ bir kutu açar: yaz ve kime gideceğini seç. Claude, ChatGPT, Perplexity ya da Copilot
uygulaman varsa o, yoksa sitesi açılır; mesajın panoya da kopyalanır. Hangisinin mesajı hemen aldığını,
hangisinde yapıştırmanın sana kaldığını [gizlilik politikası](../PRIVACY.md#ada-asistanı) söyler. **Burada
sor**'u adada, **Ayarlar → Yapay zekâ**'da kimi seçtiysen o yanıtlar. **Hazır promptlar**'da yirmiye yakın
doldur-gönder kalıbı vardır, 🎙 sisteminin diktesini başlatır (Windows ve macOS). Aynı kutuda `/duraklat`,
`/sessiz`, `/odak 25`, `/müzik`, `/sonraki`, `/önceki` ve `/ayarlar` Nobi'yi yönetir; ↑ ve ↓ önceki mesajları
geri getirir.

**Yeni bir Claude Code oturumu** oradan **Claude Code** ile, bir oturumun sayfasındaki **+** ile ya da hiç
oturum yokken **Oturum başlat** ile başlar. Oturumlarının klasörlerinden birini ya da **Başka klasör…**'ü seç
ve **Başlat**'a bas: terminalin orada `claude` ile açılır, yazdığın da ilk mesajı olur. Oturum kendi kabuğunda
çalışır, yani takma adların ve `PATH`'in geçerlidir; Windows'ta Nobi `claude.exe`'yi (ya da npm'in
`claude.cmd`'sini) kendi konsol penceresinde başlatır. Mesaj hiçbir zaman bir komut ya da `claude`'un bir
seçeneği olarak okunmaz. Linux'ta terminal, ayarladıysan `$TERMINAL`; yoksa x-terminal-emulator, GNOME
Terminal, Ptyxis, Konsole, Xfce Terminal, kitty, Alacritty, WezTerm, foot ve xterm'den ilk bulunan; Mac'te
Terminal.

## 8. Güncelleme

Nobi 4.4'ten itibaren kendini tek tıkla güncelleyebilir. Daha eski bir sürüm bunu yapamaz: orada düğme
sürümler sayfasını açar, son sürümü resimlerin altında anlatıldığı gibi bir kez elle kurarsın. Sonrasında şöyle
olur:

1. **Ayarlar → Hakkında**'yı aç ve **Güncellemeleri denetle**'ye bas. Ya da orada **Yeni sürüm çıkınca
   haber ver**'i aç: Nobi günde bir kez GitHub'a sorar ve yeni sürümü adada gösterir.
2. **Şimdi güncelle**'ye bas. Nobi sistemine uygun dosyayı indirir, Nobi'nin kendi imzasını taşıdığını
   doğrular, eskisinin üstüne kurar ve yeniden açılır. Adada bekleyen bir istek varsa önce onu
   yanıtlamanı bekler. Sonra ada neyin yeni olduğunu bir kez söyler.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/update-day.webp"><img src="media/tr/update.webp" width="360" alt="Ada, düğmelerinin yanında küçük bir düğmeyle: 5.0.0, Güncelle"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-update-day.webp"><img src="media/tr/settings-update.webp" width="360" alt="Ayarlar → Hakkında: yeni bir sürüm çıkmış; Şimdi güncelle, Güncellemeleri denetle ve Yenilikleri gör düğmeleri"></picture>
</p>

Bu tıklama olmadan hiçbir şey indirilmez ya da kurulmaz. Nobi kendini değiştiremiyorsa (örneğin
kaynaktan derlediysen ya da o sürüm imzasız çıktıysa) düğme sürümler sayfasını açar.

Elle kurmak için yeni sürümün kurulum programını indirip (parmak izini doğrulayarak) çalıştırman
yeterli. Güncelleme sırasında Nobi kapanır; kurulum bitince yeniden aç.

Kurulu sürümün üstüne, hangi yolla olursa olsun, başka bir sürüm kurmak kaldırma değil güncellemedir:
ayarların, notların ve geçmişin, Claude Code, Codex, Cursor, Gemini CLI ve Qwen Code hook'ların ve
**Windows açılınca başlat** yeni sürümde de eskisine dönerken de korunur. Bunları yalnızca, zaten kurulu
olan sürümü yeniden çalıştırdığında kurulum programının gösterdiği sayfada kaldırmayı seçmek siler.

Yeni bir sürüm hook'ların ihtiyacını değiştirirse **Ayarlar → Ajanlar** hangi bağlantının güncel olmadığını
söyler; farkı inceleyip orada güncelle. 4.6'dan eski bir sürümden geliyorsan Codex (orada değişen hook'ları
bir kez daha güvenilir olarak işaretlersin) ve OpenCode için böyle olur. 4.4'ten de eski bir sürümden
geliyorsan Qwen Code ve Copilot CLI için de; hepsini güncelleyene kadar ada onların çağrılarını soramaz. Açık
olan oturumları yeniden başlat.

### 2.x'ten geçiş

3.0'dan önceki sürümlerin adı başkaydı; sistemin için ayrı bir uygulamadırlar. Nobi yerlerini
kendiliğinden alır: ilk açılışta ayarlarını, kurallarını, geçmişini ve ajandanı kopyalar; Windows'ta
kurulum programı eski uygulamayı kaldırır, **Windows açılınca başlat** da bıraktığın gibi kalır. Sana
kalanlar:

1. **Ayarlar → Ajanlar** hangi bağlantının güncel olmadığını söyler.
   Farkı inceleyip orada yenile, her biri tek tık; o zamana kadar eski hook'lar da Nobi'ye ulaşır.
2. ChatGPT Web köprüsünü kullanıyorsan eklentisini `integrations\chatgpt-web\extension` klasöründen
   yeniden yükle ve `register-windows.ps1` betiğini çalıştır
   ([ayrıntılar](../integrations/chatgpt-web/README.tr.md)).
3. Mac'te eski uygulamayı Çöp Sepeti'ne taşı; Linux'ta eski bir AppImage'ı sil (`.deb`, eski paketin
   yerine geçer). Eski sürümün verisi kendi klasöründe, Nobi'ninkinin yanında kalır.

## 9. Kaldırma

**Ayarlar → Uygulamalar → Yüklü uygulamalar** (Windows 10'da **Uygulamalar ve özellikler**) içinde
**Nobi**'yi bulup **Kaldır**'a tıkla. Kaldırıcı:

1. Nobi açıksa kapatmanı ister — orada **İptal** hiçbir şeyi değiştirmez;
2. `nobi.exe --remove-hooks` çalıştırır; bu da `~/.claude/settings.json`'dan, Codex'in `hooks.json`
   dosyasından, `~/.cursor/hooks.json`'dan, Gemini CLI ile Qwen Code'un `settings.json` dosyalarından ve
   Antigravity'nin `hooks.json` dosyasından **yalnızca Nobi'ye ait** girdileri, her birinin yanına
   tarihli bir yedek aldıktan sonra (`settings.json.bak-…`, `hooks.json.bak-…`) siler; yalnızca Nobi'nin
   olan dosyaları da (Copilot CLI'deki `nobi.json`, Amp ve OpenCode eklentileri) kaldırır. Bu dosyalarda
   başka hiçbir şey değişmez. Onlara ekranda fark göstermeden yapılan tek yazma budur;
3. uygulamayı, relay'i, kayıt dosyasını, **Windows açılınca başlat** girdilerini ve
   [ChatGPT Web köprüsünü](../integrations/chatgpt-web/README.tr.md) kurduysan onun Chrome ve
   Edge'deki kaydını siler.

Hook'lar kaldırılamazsa (örneğin salt okunur ya da kilitli bir dosya yüzünden) kaldırıcı relay'i ve
kayıt dosyasını yerinde bırakır; böylece Claude Code, Codex, Cursor, Gemini CLI ve Qwen Code çalışmaya devam
eder. Hangi girdileri elle sileceğini de gösterir; neyin ters gittiğini kayıt dosyası söyler.
`nobi.exe --remove-hooks` konsol penceresi açmaz, bu yüzden yazdığı hiçbir şey görünmez: temizlediği
ya da temizleyemediği her dosyayı `%LOCALAPPDATA%\Nobi\nobi.log` dosyasına not eder, çıkış kodunu da
kaldırıcı okur — temizleyemediği bir dosya olursa 1, Nobi'ye ait hiçbir girdi kalmadıysa 0. Kendin
çalıştırıp bu kodu görmek istersen PowerShell'de şöyle başlat:

```powershell
(Start-Process "$env:LOCALAPPDATA\Nobi\nobi.exe" -ArgumentList '--remove-hooks' -Wait -PassThru).ExitCode
```

Ayarların, notların (`%APPDATA%\Nobi`) ve geçmişin (`%LOCALAPPDATA%\Nobi\audit.jsonl`) kalır; yeniden kurarsan
kaldığın yerden devam eder. Nobi'nin o sırada sakladığı silinmiş dosyalar da kalır
(`%LOCALAPPDATA%\Nobi\undo`, en çok 1 GB) ve Nobi gidince onları temizleyen olmaz: gerekenleri geri al, önce
**Ayarlar → Geçmiş**'te **Boşalt…**'a bas. `%APPDATA%\Nobi`, `%LOCALAPPDATA%\Nobi` ve WebView'ün kendi
klasörlerini de silmek için kaldırıcıda **Uygulama verilerini sil** kutusunu işaretle; 3.0'dan eski bir
sürümden kalan veri de gider. Kaydettiğin API anahtarları, ChatGPT oturumun, telefonunun botuna ait anahtar ve
takvimlerinin adresleri her durumda Windows Kimlik Bilgisi Yöneticisi'nde (`Nobi`) kalır: kaldırmadan önce
onları **Ayarlar → Yapay zekâ**'daki **Kaldır** ve **Çıkış yap**, **Ayarlar → Güvenlik**'teki **Bağlantıyı
kaldır** ve **Ayarlar → Kartlar → Gün**'deki **Kaldır** ile sil.

Her değişikliği incelemek istersen önce bağlantıları **Ayarlar → Ajanlar**'da, her ajanın kartındaki
**Ayrıntılar → Bağlantıyı kaldır…** ile kaldır.

ChatGPT Web köprüsünü kurduysan eklentisini de `chrome://extensions` ya da `edge://extensions`
sayfasından kaldır.

## 10. Dosyalar nerede?

| Ne | Nerede |
| --- | --- |
| Uygulama | `%LOCALAPPDATA%\Nobi\` |
| Relay | `%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe` |
| Ayarlar | `%APPDATA%\Nobi\settings.json` (içe aktarmadan ya da sıfırlamadan önce alınan kopyalar: `settings.bak-*.json`) |
| Gün kartının notları ve hatırlatmaları, çalışan sayaçlar | `%APPDATA%\Nobi\agenda.json`, `%LOCALAPPDATA%\Nobi\timers.json` |
| Öteki takvimlerin ve her birinin son kopyası | `%APPDATA%\Nobi\calendars.json`, `%APPDATA%\Nobi\calendars` |
| Video penceresinin durduğu yer | `%LOCALAPPDATA%\Nobi\cinema.json` |
| ChatGPT'de kimin oturum açtığı (erişimin kendisi Windows Kimlik Bilgisi Yöneticisi'nde) | `%APPDATA%\Nobi\chatgpt.json` |
| Kendi seslerin | `%APPDATA%\Nobi\sounds` |
| Geçmiş | `%LOCALAPPDATA%\Nobi\audit.jsonl` (+ `audit.1.jsonl`) |
| Ajanların sildikleri, geri alınabilsin diye | `%LOCALAPPDATA%\Nobi\undo` |
| İndirdiysen sesli komut dosyası | `%LOCALAPPDATA%\Nobi\voice` |
| İzin verdiğin hâliyle MCP sunucuları | `%LOCALAPPDATA%\Nobi\mcp-servers.json` |
| Sorun yok dediğin metinlerin, emir okumuş oturumların, istemediğin kuralların ve her projenin kendiliğinden çalıştırdıklarının parmak izleri | `%LOCALAPPDATA%\Nobi\fine-texts.json`, `wary-sessions.json`, `unwanted-rules.json`, `self-starts.json` |
| Nobi'nin yeni sürüme en son ne zaman baktığı ve en son ne zaman kazayla kapandığı | `%LOCALAPPDATA%\Nobi\update.json`, `accident.txt` |
| Kayıt (log) | `%LOCALAPPDATA%\Nobi\nobi.log` |
| Pencerelerin WebView verisi; adanın en son bildiği oturumlar ve plan limitleri de burada | `%LOCALAPPDATA%\io.github.tahap0l.nobi\` |
| Claude Code hook'ları | `%USERPROFILE%\.claude\settings.json` (yedekler: `settings.json.bak-*`) |
| Codex hook'ları | `%CODEX_HOME%\hooks.json` ya da `%USERPROFILE%\.codex\hooks.json` (yedekler: `hooks.json.bak-*`) |
| Cursor hook'ları | `%USERPROFILE%\.cursor\hooks.json` (yedekler: `hooks.json.bak-*`) |
| Gemini CLI hook'ları | `%GEMINI_CLI_HOME%\.gemini\settings.json` ya da `%USERPROFILE%\.gemini\settings.json` (yedekler: `settings.json.bak-*`) |
| Qwen Code hook'ları | `%QWEN_HOME%\settings.json` ya da `%USERPROFILE%\.qwen\settings.json` (yedekler: `settings.json.bak-*`) |
| Copilot CLI, Antigravity, Amp ve OpenCode | [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) altında adı geçen dosyalar |

**Ayarlar → Hakkında** sayfasındaki butonlar bu dosyaları Dosya Gezgini'nde gösterir.

**Kendi seslerin.** Sesler klasöründeki bir dosya, adını taşıdığı sesin yerine çalar: örneğin `finish.wav`.
Adlar: `approval`, `danger`, `finish`, `error`, `focus`, `timer`, `reminder`, `hoot`, `allow`, `deny`, `peek`,
`open`, `close`, `blip`, `tick`, `poke` ve `dizzy`. 1 MB'ı geçmeyen wav, mp3, m4a, ogg ve flac olur ve ilk on
saniyesi çalar; çalınamayan bir dosyanın yerine Nobi'nin kendi sesi çalar.

## 11. Sorun giderme

### Ada oturumlarımı göstermiyor

- **Ayarlar → Ajanlar → Claude Code → Sağlık testi**'ni çalıştır ve ✗ olan satırı oku.
- Hook'ları kurduktan sonra **Claude Code oturumunu yeniden başlattın mı?** Açık oturumlar yeni
  hook'ları görmez.
- Claude Code WSL içinde mi çalışıyor? O zaman ayarları Linux tarafında durur; Nobi aynı sistemde
  çalışan Claude Code'u izler — Nobi'yi Linux tarafına kur (WSLg penceresini gösterir) ya da
  Claude Code'u Windows'ta çalıştır.
- Hook'lar sonradan silindiyse Nobi açılışta "hook'lar kaldırılmış" uyarısı verir;
  **Ayarlar → Ajanlar**'dan yeniden bağla.

### Sağlık testi: "Relay bulunamadı"

Nobi'yi kapatıp yeniden aç; relay her açılışta yerine kopyalanır. Antivirüs yazılımın
`%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe` dosyasını karantinaya aldıysa geri yükle ve istisna
ekle. Relay eksikken Nobi hook kurmaz, çünkü o zaman her hook hata verirdi.

### Sağlık testi: "Ping pipe'a ulaşmadı" (ya da "sokete")

Nobi'nin çalıştığından emin ol (tepside baykuş). Başka bir güvenlik yazılımı named pipe'ları
engelliyor olabilir. Sorun sürerse `%LOCALAPPDATA%\Nobi\nobi.log` dosyasındaki son satırlarla
bir issue aç.

macOS ve Linux'ta relay bunun yerine bir Unix soketiyle konuşur ve test *soket* der: Mac'te
`~/Library/Application Support/Nobi/nobi.sock`, Linux'ta `~/.local/state/nobi/nobi.sock` (o
klasör kullanılamazsa `/tmp/nobi-<uid>/`). Nobi'nin çalıştığından emin ol, sonra
`~/Library/Application Support/Nobi/nobi.log` ya da `~/.local/share/nobi/nobi.log` dosyasının
son satırlarına bak: Nobi soketi neden açamadığını oraya yazar.

### Onay reddedildi: fiziksel tıklama değil

Kartta *"Onay fiziksel bir tıklamadan gelmedi ve reddedildi"* yazıyor ama sen tıkladın.
Fiziksel tıklama koruması, onayın butonun üzerinde yapılmış gerçek bir fare basışından geldiğini
doğrular. Şunlar "gerçek fare basışı" üretmeyebilir:

- dokunmatik ekran ya da kalem,
- uzak masaüstü / uzaktan kontrol yazılımları,
- ekran klavyesi, sesli kontrol gibi erişilebilirlik araçları.

Bunlardan birini kullanıyorsan **Ayarlar → Güvenlik → Yalnızca gerçek bir tıklama geçsin**'i kapat. Koruma
o zaman DÜŞÜK ve ORTA onayları denetlemeyi bırakır; YÜKSEK ve KRİTİK onaylar her zaman gerçek bir
basış ve basılı tutma ister. Bunu yapamadığında o istekleri terminalde karara bağla (**Terminale
bırak**).

**Dizüstü dokunmatik yüzeyinde:** Bazı Windows dizüstülerinin hassas dokunmatik yüzeyleri basışı,
geldiği aygıtın adını vermeden bildirir; bir programın sahte tıklaması da tam böyle görünür, bu yüzden
Nobi onu reddeder. Dokunmatik yüzeyle yaptığın tıklama reddediliyorsa
`%LOCALAPPDATA%\Nobi\nobi.log` dosyasında *a press without a device handle counts as
synthetic* diye başlayan bir satır ara. Varsa bir fareyle onayla ya da korumayı yukarıdaki gibi
kapat. Korumanın bu aygıtı tanımayı öğrenebilmesi için dizüstünün modeliyle bir issue da aç.

**Bir uzaktan kontrol ya da otomasyon aracı bir tıklamanın ortasında durduysa:** bekleyen istek
kalmayana kadar Nobi tıklamaları reddetmeye devam eder. Bekleyenleri **Reddet** ya da **Terminale
bırak** ile yanıtla; sonraki istek temiz başlar.

Normal bir fareyle tıkladığın hâlde reddediliyorsa lütfen bir issue aç; bu bir hata olur. Fare
düğmelerini yer değiştirdiysen (solak kullanım) koruma seçtiğin birincil düğmeyi izler.

> [!WARNING]
> Bu uyarıyı **sen tıklamadığın hâlde** görüyorsan, bilgisayarındaki bir program senin yerine
> onaylamaya çalışmış demektir. İsteği reddet ve o sırada ne çalıştığını kontrol et.

### Kısayollar çalışmıyor

**Ayarlar → Kısayollar** her kısayolun durumunu gösterir. "Başka bir uygulama kullanıyor olabilir" yazıyorsa o
tuşlar dolu; farklı bir kombinasyon seç.

### Ses ya da bildirim gelmiyor

Rahatsız etme, sessiz saatler ya da tam ekran sessizliği açık olabilir (adanın başlığında yazar). Başlangıcı
ve bitişi aynı olan sessiz saatler hiç uygulanmaz. Tam önünde duran pencerede biten bir tur ses çıkarmaz, odak
sayacı işlerken biten işler de (**Ayarlar → Bildirimler** ikisini de kapatır). Windows'un **Odaklanma /
Rahatsız etmeyin** modu da Nobi bildirimlerini gizler. Varsayılan ayarlarla Nobi bildirimi yalnızca ada açık
değilken gönderir (**Ayarlar → Bildirimler**).

**Nasıl haber versin**, aynı sayfada, sana kalmış: kısa tonlarla, maskotun kendi sesiyle ya da sözle; sözü
bilgisayarının sesi söyler.

### Ada yanlış ekranda ya da bir şeyin üstünü kapatıyor

**Ayarlar → Ada**'daki **Konum**, adanın durabileceği altı yeri, üstte ve altta, küçük bir ekranda gösterir.
**Ekran** da hangi ekranda duracağını söyler: ana ekranda ya da imlecin olduğunda.

### Cursor her komutta soruyor ya da her komutu engelliyor

Nobi bir Cursor isteğine cevap vermezse — kapalı ya da duraklatılmışsa, isteği geri verdiysen ya da süre
dolduysa — Cursor sana kendisi sorar. Bu beklenen davranış; zamanında izin vermediğin bir MCP sunucusu
çağrısının reddedilmesi de öyle ([nedeni](#diğer-ajanlar-isteğe-bağlı)). Cursor her kabuk ve MCP komutunu
*engelliyorsa*, hook'ları çalışamayan bir relay'i gösteriyordur; çoğunlukla Nobi, Cursor bağlantısı
kaldırılmadan silindiği içindir: Nobi'yi yeniden kurup **Ayarlar → Ajanlar → Cursor / Grok Build → Ayrıntılar
→ Bağlantıyı kaldır…**'ı kullan ya da `~/.cursor/hooks.json` dosyasından `nobi-hook` geçen girdileri sil (veya
`hooks.json.bak-*` yedeklerinden birini geri yükle).

### Pencereye git terminali açıyor ama doğru sekmeyi değil

Nobi sekmeyi tmux'ta, WezTerm'de, kitty'de, Terminal'de ve iTerm2'de açabilir. kitty'nin kendini
yönettirmesi gerekir: `kitty.conf`'a `allow_remote_control yes` ve bir `listen_on` adresi yazıp yeniden
başlat. Nobi'yi güncellediğinde zaten açık olan bir oturum yerini bir sonraki mesajınla bildirir. Windows
Terminal bir oturumun hangi sekmesinde olduğunu söylemez; orada penceresi öne gelir.

### Mesajım ajana gitmedi, panoya kopyalandı

Demek ki turu bitmişti; ajanların çoğuna çalışmadıkları sırada yazılamaz. Mesajı, Nobi'nin öne getirdiği
pencereye yapıştır. Nobi onu oraya yalnızca Claude Code tmux'ta ya da `kitty.conf`'unda
`allow_remote_control yes` ve bir `listen_on` adresi olan kitty'de çalışıyorsa, kutu ekranda ve boşsa kendisi
yazar: yanlış yere yazmaktansa hiç yazmamayı yeğler. Codex onu, sürümünde varsa, kendi `codex queue`
komutuyla alır.

Bu, ajan çalışırken oluyorsa hook'ları yerinde değildir: **Ayarlar → Ajanlar**'a bak ve oturumu yeniden
başlat. Nobi açıldığından beri sesi çıkmamış bir ajana bir sonraki adımından itibaren yazabilirsin.

### Claude masaüstü uygulamasında komutlar adayı bekliyor

Claude masaüstü uygulaması Claude Code'un `PermissionRequest` hook'unu hiç çalıştırmaz; bu yüzden Nobi
`PreToolUse` üzerinden sorar. Bu hook uygulamanın kendi izin denetiminden önce çalıştığı için Claude izin
kurallarının zaten izin verdiği komutlar da adayı bekler; kimse cevap vermezse uygulama en fazla 108 saniye
sonra normalde nasıl davranacaksa öyle devam eder. Bir masaüstü oturumunu başında kimse olmadan çalışmaya
bırakmadan önce Nobi'yi tepsiden duraklat (istekler o zaman doğrudan geri döner) ya da DÜŞÜK istekleri
güvenilir bir proje veya kurallarla geçir. Bir ajanın ekranda yaptıkları (bilgisayar kullanımı, Chrome'daki
Claude, uygulamanın tarayıcı bölmesi) yalnızca ORTA'dan başlayarak bekler.

### Ayarlarım sıfırlandı ve bir `.unreadable-…` dosyası belirdi

Nobi `settings.json`'ı olduğu gibi kullanamazsa (JSON'u bozan ya da bir ayara yanlış türde değer
yazan bir elle düzenleme, bir disk hatası) varsayılan ayarlarla — yalnızca bazı değerler
okunamıyorsa okuyabildiği her değerle — açılır, dosyayı yanına `settings.json.unreadable-<tarih>`
adıyla kopyalar ve ne olduğunu söylemek için Ayarlar'ı açar. Yeniden başlatana kadar asıl dosyanın
üzerine kaydetmez. Dosyayı düzelt ya da geri yükle, sonra Nobi'yi yeniden başlat.

`agenda.json` için de aynı özen gösterilir. Bayt sırası işaretli (BOM) ya da UTF-16 olarak kaydedilmiş
(Windows PowerShell 5'in `Out-File` ve `>` komutları) bir dosya olduğu gibi okunur; bozuk bir öğe — örneğin
takvimde olmayan bir tarih — yalnızca o öğeyi kaybettirir. Dosya olduğu gibi korunamıyorsa herhangi bir
kayıttan önce `agenda.json.unreadable-<tarih>` adıyla kopyalanır ve gün kartı, sen kapatana kadar kaç öğenin
dışarıda kaldığını söyler ve kopyanın adını verir. Var olan ama okunamayan (kilitli ya da izni olmayan) bir
dosyanın üzerine asla yazılmaz: dosya yeniden okunabilene kadar öğe eklemek ya da değiştirmek bir mesajla
reddedilir. Ajanda en çok 1.000 öğe tutar; dolunca yeni öğeye en eski tamamlanmış öğe yer açar, tamamlanmış
öğe yoksa yeni öğe bir mesajla reddedilir. Tamamlananlar tarihinden 30 gün, tekrar eden bir notun tikleri 7
gün sonra silinir.

Her kaydın bir `id`'si, `text`'i, `date`'i ve istersen `time`'ı (24 saat) vardır. Gerisi isteğe bağlıdır:
`"repeat": {"every": "week", "n": 2, "on": [1, 4], "since": "2026-12-28"}` (`day`, `week`, `month` ya da
`year`; `on` pazarı 0 sayar; ayın 31'i kısa aylarda son gündür), saatinden şu kadar dakika önce hatırlatmak
için `"early": 10` ve önemli olan için `"star": true`. Tekrar eden not tek kayıttır, `date` sıradaki günüdür;
işaretlenince geride tamamlanmış bir kopya bırakıp ilerler. Nobi'nin bilmediği alanlar olduğu gibi kalır.

Nobi çalışırken `agenda.json`'da yapılan bir değişiklik — elle, geri yüklenen bir kopyadan, bağlı
bir dotfiles klasörüne `git pull` ile ya da bir eşitleme uygulamasıyla — Nobi'nin bir sonraki
değişikliğinden önce okunur ve bir dakika içinde adada görünür; Nobi kendi değişikliğini onun
üzerine uygular, üstüne yazmaz. Silinen bir dosya, açılışta olacağı gibi boş bir ajanda olarak
okunur.

### Windows açılınca başlat kendiliğinden kapandı

Nobi her açılışta Windows'un kendi kaydına bakar. Nobi'yi Görev Yöneticisi'nin **Başlangıç
uygulamaları** sekmesinden (Windows 10'da **Başlangıç**) kapattıysan ya da başka bir şey kaydı
sildiyse **Ayarlar → Genel → Windows açılınca başlat** senin seçimini ezmek yerine ona uyar ve
kapanır. İstersen oradan yeniden aç.

### Nobi görüşme yüzünden sessiz, ama görüşmede değilim

Bir uygulama mikrofonunu kullanıyor: Windows bunu görev çubuğunda küçük bir mikrofonla, macOS menü çubuğunda
turuncu bir noktayla gösterir. Hep dinleyen ve Nobi'den sonra açılmış bir programsa Nobi'yi yeniden başlat,
onu tanır; ya da **Ayarlar → Bildirimler**'de **Görüşmede**'yi kapat.

### Maskot masaüstünden kayboldu

Durduğu ekranı bir şey kaplayınca gider, o bitince bir saniye kadar sonra döner. Yalnızca büyütülmüş bir
pencere de, içinde ajan çalışan tam ekran bir terminal de bundan sayılmaz. **Ayarlar → Bildirimler**'de,
*Sessizlik* altındaki **Tam ekranda** bunu kapatır. Bu değilse ya gizlenmiştir (tepsi menüsündeki **Maskot
masaüstünde** geri getirir) ya da **Ayarlar → Maskot**'taki **Ne kadar hareketli** *Yalnızca gerekince*'dedir.

### Maskot yerinden kıpırdamıyor

*Normal* ya da *Hareketli* iken (**Ayarlar → Maskot → Ne kadar hareketli**) ve yapacak bir şey yokken gezinir.
Sen yazarken, balonu açıkken, sessiz saatlerde, ekranın kenarında saklanırken ve sistemin hareketi azaltacak
biçimde ayarlıyken gezinmez. İki dakika sakin geçince uyuklar.

### Maskot pencerenin üstünde durmuyor

Kendisinden biraz geniş bir başlık çubuğu, üstünde de boyu kadar boşluk ister: büyütülmüş bir pencerede,
ekranın üst kenarına çok yakın bir pencerede ve pencereyi kapatan düğmelerin üstünde durmaz. Yerinin önüne
başka bir pencere gelirse düşer. Sistemin hareketi azaltacak biçimde ayarlıyken uçmadan konur ve kalkar. Nobi
yeniden başlayınca ekranda en son nerede durduysa oradadır.

### Maskot dosyamı almıyor

7 MB'a kadar PDF, resim, Word (`.docx`), Excel (`.xlsx`), PowerPoint (`.pptx`), OpenDocument, web sayfası ve
her türlü metni okur. Eski bir `.doc`, `.xls` ya da `.ppt`'yi yeni biçimde kaydet. Taranmış bir PDF fazla
büyükse gereken sayfalarını ver. Sürüklemek işe yaramazsa dosyayı balondaki **+** ile seç.

### Hatırlatma bildiriminde düğme yok

Linux'ta masaüstün düğme gösteriyorsa (GNOME ve KDE gösterir) **10 dk sonra** ve **Yapıldı** vardır.
Windows'ta bildirim ekrandayken çalışırlar, sonradan bildirim merkezinden değil. macOS'ta düğme yoktur. Dört
cevabın hepsi her yerde maskotun balonunda ve Gün kartındadır.

### "Hook'lar yalnızca Claude Code'un Git Bash kullandığı yerde çalışır"

Claude Code hook'ları Git Bash'te, Git Bash'i bulamazsa PowerShell'de çalıştırır (Claude masaüstü
uygulaması çoğu zaman bulamaz). Nobi hook komutunu ikisinde de çalışacak şekilde yazar; ama
relay'in kullanıcı klasörünün altındaki yolunda iki kabuktan da geçemeyen karakterler varsa — `$`,
ters tırnak, kesme işareti, parantez gibi işaretler ya da kısa (8.3) adlar tutmayan bir sürücüde
boşluk — hook'lar yalnızca Git Bash için yazılır, **Ayarlar → Ajanlar** bunu söyler ve
`nobi.log` her açılışta not eder. Git for Windows kuruluyken terminalde ya da VS Code'da çalışan
Claude Code yine Nobi'ye ulaşır; hook'ların PowerShell'de çalıştığı yerde, örneğin masaüstü
uygulamasında, istekler ulaşmaz.

### Ada odağı alıyor ya da Alt-Tab'da görünüyor

Bunu yapmamalı: Windows'ta ada ve masaüstü maskotu Alt-Tab'da ve Görev Görünümü'nde yer almaz, onlara tıklamak
terminalini ya da editörünü etkin bırakır. Klavye adaya yalnızca iki durumda geçer: yazı kutularından birine —
asistan, ajana mesaj kutusu, oturum araması, gün kartı, odak sayacı, soru ile plan kartlarındaki cevap ve not
kutuları — yazarken ve adayı kendi kısayoluyla açtığında. Maskotun balonu klavyeyi sen içine yazarken alır,
kapanınca geri verir. Başka türlü görüyorsan lütfen Windows sürümünle bir issue aç.

### Windows Defender kurulum programını işaretledi

İmzasız yeni programlarda makine öğrenmesi tabanlı yanlış pozitifler görülebilir. Önce parmak izini
`SHA256SUMS.txt` ile doğrula. Eşleşiyorsa bir issue aç; dosyayı Microsoft'a yanlış pozitif olarak
bildirmek de yardımcı olur.

### Nobi'yi elle sildim, Claude Code her adımda hook hatası veriyor

Hook'lar artık olmayan bir dosyayı gösteriyor. En kolayı Nobi'yi yeniden kurup **Ayarlar → Ajanlar → Claude
Code → Ayrıntılar → Bağlantıyı kaldır…** (bağladıysan öbür ajanların kartlarındaki de) ile hook'ları silmek ya
da normal yoldan kaldırmak. Alternatif olarak `~/.claude/settings.json.bak-*` yedeklerinden birini geri
yükleyebilirsin.

### Daha fazla yardım

- Kayıt dosyası: `%LOCALAPPDATA%\Nobi\nobi.log`
- Hata bildirimi: [Issues](https://github.com/tahap0l/nobi/issues)
- Güvenlik açığı: herkese açık issue yerine [özel bildirim](https://github.com/tahap0l/nobi/security/advisories/new)
  ([SECURITY.md](../SECURITY.md))

## 12. Kaynaktan derleme

Gerekenler: MSVC araç zinciriyle [Rust](https://rustup.rs), Node.js 22.12+, "Desktop development
with C++" iş yüküyle [Visual Studio Build
Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/).

```powershell
git clone https://github.com/tahap0l/nobi.git
cd nobi
npm ci
npm test          # Rust testleri (relay'i de derler)
npm run pack      # → release\Nobi-<sürüm>-setup.exe
```

Mac'te: Xcode Command Line Tools (`xcode-select --install`), iki Apple hedefiyle Rust
(`rustup target add aarch64-apple-darwin x86_64-apple-darwin`) ve Node.js 22.12 ya da üstünü kur;
sonra `npm ci`, `npm test` ve `npm run pack:mac` (→ `release/Nobi-<sürüm>-macos-universal.dmg`).

Linux'ta: Rust, Node.js 22.12 ya da üstü ve [CONTRIBUTING.md](../CONTRIBUTING.md#setting-up)'deki
geliştirme paketleri; sonra `npm ci`, `npm test` ve `npm run pack:linux`.

Uygulamayı bu betiklerle ya da `npm run tauri build` ile derle. Yalnızca `cargo build --release`
bir geliştirme derlemesi üretir: sayfalarını `http://localhost:1420` adresindeki geliştirme
sunucusundan yükler, sunucu yoksa adada yalnızca "Could not connect to localhost" görünür.
Uygulamayı elle nasıl derleyeceğin [CONTRIBUTING.md](../CONTRIBUTING.md#setting-up)'de (İngilizce)
anlatılıyor. Ayrıntılar için [CONTRIBUTING.md](../CONTRIBUTING.md).

## macOS

Kurulum sihirbazı, Claude Code'a bağlama, deneme,
önerilen ayarlar ve sorun gidermenin çoğu (4–7. ve 11. bölümler) Mac'te de aynı. Bu bölüm farklı
olanları anlatır.

### Gereksinimler

| | |
| --- | --- |
| macOS | 11 Big Sur ya da üstü; Apple Silicon ya da Intel (tek, universal uygulama) |
| Claude Code | Doğrudan Mac'te çalışan: Terminal, iTerm2, VS Code, Cursor, Claude masaüstü uygulaması… |
| Yetki | Bir uygulamayı Uygulamalar klasörüne sürüklemekten fazlası gerekmez |

### İndirme ve doğrulama

1. [Son sürüm sayfasından](https://github.com/tahap0l/nobi/releases/latest)
   `Nobi-x.y.z-macos-universal.dmg` ve `SHA256SUMS.txt` dosyalarını indir.
2. İndirdiğini Terminal'de doğrula:

   ```sh
   cd ~/Downloads
   shasum -a 256 Nobi*macos-universal.dmg
   grep macos SHA256SUMS.txt
   ```

   Değer, o dosya için listelenenle aynı olmalı. Farklıysa dosyayı açma, tekrar indir. Nerede derlendiğini
   `gh attestation verify Nobi-x.y.z-macos-universal.dmg --repo tahap0l/nobi` söyler
   ([ayrıntısı](#2-dosyayı-indirme-ve-doğrulama)).

### Kurulum ve ilk açılış

1. Disk görüntüsünü aç, baykuşu **Uygulamalar** (Applications) klasörüne sürükle, sonra disk
   görüntüsünü çıkar. (Diskte `/Applications/Nobi.app` olarak durur.)
2. Uygulamayı Uygulamalar'dan ya da Spotlight'tan aç. Sürümler henüz Apple tarafından
   onaylanmadığı (notarize edilmediği) için macOS ilk seferde durdurur:
   - **macOS 15 Sequoia ve sonrası:** Apple'ın uygulamanın zararlı yazılım içermediğini
     doğrulayamadığını söyleyen bir mesaj çıkar. **Bitti**'yi seç. **Sistem Ayarları → Gizlilik
     ve Güvenlik**'i aç, uygulamanın Mac'ini korumak için engellendiğini söyleyen satıra in, **Yine
     de Aç**'a tıkla, parolan ya da Touch ID ile onayla ve bir kez daha **Yine de Aç**'ı seç.
   - **macOS 14 ve öncesi:** Uygulamalar'da uygulamaya Control tuşuyla tıkla, **Aç**'ı seç, sonra
     yine **Aç**'ı seç.

   Bunu bir kez, bir de her güncellemeden sonra yaparsın.
3. **"… hasarlı ve açılamıyor" mu diyor?** Gerçek bir hasar değil, indirmenin karantina işareti.
   SHA-256'yı doğruladıktan sonra Terminal'de işareti kaldırıp tekrar aç:

   ```sh
   xattr -dr com.apple.quarantine /Applications/Nobi.app
   ```

   (Bir ajan bu komutu çalıştırmak isterse Nobi onu KRİTİK sayar, çünkü Nobi'nin kendi
   uygulamasını değiştirir — burada az önce doğruladığın bir uygulama için bunu yapan sensin.)
4. macOS sorduğunda bildirimlere izin ver. Sonradan **Sistem Ayarları → Bildirimler**'den
   değiştirebilirsin.

Baykuş menü çubuğunun hemen altında selam verir ve kurulum sihirbazı açılır —
[4. bölümden](#4-kurulum-sihirbazı-ilk-açılış) devam et.

### Mac'te neler farklı

- **Menü çubuğu uygulaması.** Dock'ta simgesi yok, ⌘-Sekme'de görünmez; Nobi'nin menüsü menü
  çubuğunda, menü çubuğunun açık ya da koyu görünümüne uyan bir baykuşun altında.
- **Ada menü çubuğunun altında durur.** Çentikli MacBook'larda kamera çıkıntısının arkasında
  hiçbir şey kaybolmaz.
- **Kısayollar.** Ctrl, ⌃ Control; Alt, ⌥ Option tuşudur. Varsayılanlar ⌃⌥N (adayı aç) ve ⌃⌥D
  (reddet). Kendi kısayollarında ⌘ da kullanabilirsin. macOS kısayolu tuşun yerine bağlar; bu
  yüzden harfler ABD klavyesindeki adlarıyla görünür.
- **Pencereye git**, Terminal'de ve iTerm2'de oturumun kendi sekmesini açar. macOS ilk seferde Nobi'nin o
  uygulamayı yönetip yönetemeyeceğini sorar (**Sistem Ayarları → Gizlilik ve Güvenlik → Otomasyon**);
  hayır dersen uygulama yine de öne gelir. tmux'ta, WezTerm'de ve kitty'de (uzaktan kumandası açıksa)
  bölmeyi açar. Başka bir uygulama (VS Code…) öne gelir, belirli bir penceresi değil.
- **Masaüstü, Belgeler ve İndirilenler** klasörlerini macOS korur. Bir ajanın komutu bunlardan birinde ilk
  kez bir şey sildiğinde macOS, Nobi'nin o klasörü açıp açamayacağını sorabilir: izin verirsen Nobi
  dosyaları saklar. Hayır dersen komut normalde çalışacağı gibi çalışır, kart da bir şeyin
  saklanamadığını söyler.
- **Ada hiç odak almaz.** Yüzen bir paneldir: ona tıklamak terminalini etkin uygulama olarak
  bırakır. Klavyeyi yalnızca yazı kutularından birine (asistan, ajana mesaj kutusu, oturum araması, gün
  kartı, odak sayacı, soru ile plan kartlarındaki cevap ve not kutuları) yazarken ya da adayı kendi
  kısayoluyla açtığında alır.
- **Tam ekranda sessizlik** Windows'taki gibi çalışır: önde tam ekran bir video, oyun ya da sunum
  varken Nobi sessiz kalır.
- **Medya kartı** Spotify ya da Müzik açıkken onları gösterir. İlk seferde macOS, Nobi'nin o
  uygulamayı yönetip yönetemeyeceğini sorar (**Sistem Ayarları → Gizlilik ve Güvenlik →
  Otomasyon**). Kapalı bir oynatıcı asla başlatılmaz.
- **Ekranıma bak** için ayrı bir izin gerekir. macOS onu ilk seferinde sorar (**Sistem Ayarları → Gizlilik ve
  Güvenlik → Ekran ve Sistem Sesi Kaydı**), ardından Nobi'nin yeniden açılmasını ister. Nobi henüz bir Apple
  sertifikasıyla imzalanmadığı için macOS her güncellemeyi başka bir program sayar: anahtar hâlâ açık görünür
  ama izin geçmez. Nobi'yi listeden **−** ile çıkar ve yeniden ekle.
- **Bilgisayarının kendi düğmeleri** Sistem kartında hiçbir izin istemez. Kilit, yerleşik ekranın parlaklığı
  ve koyu ya da açık görünüm için macOS'ta yalnızca Apple'ın kendi işlevleri var; yeni bir sürüm bunları
  kaldırabilir. O zaman yalnızca o düğme kaybolur.
- **Tıklama koruması**, onay tıklamasının gerçek bir fareden ya da trackpad'den geldiğini
  denetler: macOS her fare olayına onu kimin ürettiğini yazar. Bir program ancak ona Erişilebilirlik
  izni verdiysen (**Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik**) tıklama taklit
  edebilir; o listeyi kısa tut.
- **Oturum açınca başlat**, Nobi için bir LaunchAgent ekler.

### Güncelleme

4.4'ten itibaren bunu **Ayarlar → Hakkında**'daki [tek tık](#8-güncelleme) yapar;
Nobi'nin Uygulamalar'da olması gerekir (disk görüntüsünden çalışırken olmaz). Elle yapmak için: yeni
disk görüntüsünü indirip doğrula, Nobi'den menü çubuğundan çık, yeni uygulamayı Uygulamalar'a sürükle
ve **Değiştir**'i seç. **Yine de Aç**'ı bir kez daha onaylaman gerekebilir. Ayarların, notların,
geçmişin ve hook'ların korunur.

### Kaldırma

Nobi'nin hook'ları başka programların ayar dosyalarında durur; uygulamayı silmeden önce onları
çıkar. Relay yerinde durduğu sürece unutulan bir hook zarar vermez; ama relay silinince Claude Code
her adımda hook hatası bildirir, izin hook'ları güvenli tarafta kapanan (fail-closed) Cursor da her
kabuk ve MCP komutunu engeller.

1. Terminal'de şunu çalıştır:

   ```sh
   /Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks
   ```

   Bu, bağladığın her ajanın dosyasından (bkz. [Kaldırma](#9-kaldırma)) yalnızca Nobi'nin kendi
   girdilerini, her birinin yanına tarihli bir yedek bırakarak siler ve fark göstermez: her dosya için bir
   satır yazar, temizleyemediği bir dosya olursa da 1 koduyla çıkar. (Bir ajan onu çalıştırmak isterse
   Nobi bunu KRİTİK sayar — burada çalıştıran sensin.) Her değişikliği incelemek istersen
   **Ayarlar → Ajanlar**'da her ajanın kartındaki **Ayrıntılar → Bağlantıyı kaldır…**'ı kullan.
2. **Oturum açınca başlat** açıksa **Ayarlar → Genel**'den kapat.
3. Nobi'den menü çubuğundan çık ve uygulamayı Uygulamalar'dan Çöp Sepeti'ne taşı.
4. Verinin de gitmesini istiyorsan `~/Library/Application Support/Nobi` klasörünü de sil; içindeki `undo`,
   Nobi'nin hâlâ sakladığı silinmiş dosyaları tutar (en çok 1 GB) ve Nobi gidince onu temizleyen olmaz.
   Kaydettiğin API anahtarları, ChatGPT oturumun, telefonunun botuna ait anahtar ve takvimlerinin adresleri,
   önce **Ayarlar → Yapay zekâ**'daki **Kaldır** ve **Çıkış yap**, **Ayarlar → Güvenlik**'teki **Bağlantıyı
   kaldır** ve **Ayarlar → Kartlar → Gün**'deki **Kaldır** ile silmedikçe anahtar zincirinde (`Nobi`) kalır.

### Dosyalar nerede?

| Ne | Nerede |
| --- | --- |
| Uygulama | `/Applications/Nobi.app` |
| Ayarlar | `~/Library/Application Support/Nobi/settings.json` (içe aktarmadan ya da sıfırlamadan önce alınan kopyalar: `settings.bak-*.json`) |
| Gün kartının notları ve hatırlatmaları, çalışan sayaçlar | `~/Library/Application Support/Nobi/agenda.json` ve `timers.json` |
| Öteki takvimlerin ve her birinin son kopyası | aynı klasörde `calendars.json` ve `calendars` |
| Video penceresinin durduğu yer | aynı klasörde `cinema.json` |
| ChatGPT'de kimin oturum açtığı (erişimin kendisi anahtar zincirinde) | `~/Library/Application Support/Nobi/chatgpt.json` |
| Kendi seslerin | `~/Library/Application Support/Nobi/sounds` |
| Geçmiş | `~/Library/Application Support/Nobi/audit.jsonl` (+ `audit.1.jsonl`) |
| Ajanların sildikleri, geri alınabilsin diye | `~/Library/Application Support/Nobi/undo` |
| İndirdiysen sesli komut dosyası | `~/Library/Application Support/Nobi/voice` |
| İzin verdiğin hâliyle MCP sunucuları | `~/Library/Application Support/Nobi/mcp-servers.json` |
| Sorun yok dediğin metinlerin, emir okumuş oturumların, istemediğin kuralların ve her projenin kendiliğinden çalıştırdıklarının parmak izleri | aynı klasörde `fine-texts.json`, `wary-sessions.json`, `unwanted-rules.json` ve `self-starts.json` |
| Nobi'nin yeni sürüme en son ne zaman baktığı ve en son ne zaman kazayla kapandığı | aynı klasörde `update.json` ve `accident.txt` |
| Kayıt (log) | `~/Library/Application Support/Nobi/nobi.log` |
| Relay | `~/Library/Application Support/Nobi/bin/nobi-hook` |
| Relay soketi | `~/Library/Application Support/Nobi/nobi.sock` |
| Claude Code hook'ları | `~/.claude/settings.json` (yedekler: `settings.json.bak-*`) |
| Codex ve Cursor hook'ları | `$CODEX_HOME/hooks.json` ya da `~/.codex/hooks.json`; `~/.cursor/hooks.json` (yedekler: `hooks.json.bak-*`) |
| Gemini CLI hook'ları | `$GEMINI_CLI_HOME/.gemini/settings.json` ya da `~/.gemini/settings.json` (yedekler: `settings.json.bak-*`) |
| Qwen Code hook'ları | `$QWEN_HOME/settings.json` ya da `~/.qwen/settings.json` (yedekler: `settings.json.bak-*`) |
| Copilot CLI, Antigravity, Amp ve OpenCode | [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) altında adı geçen dosyalar |

Finder `~/Library` klasörünü gizler: **Git → Klasöre Git…** (⇧⌘G) ile yolu yapıştır ya da
**Ayarlar → Hakkında**'daki butonları kullan.

### Mac'te sorun giderme

- **Ada oturumlarımı göstermiyor.** [11. bölümdeki](#11-sorun-giderme) gibi sağlık testini
  çalıştır ve Claude Code oturumunu yeniden başlat.
- **Onay reddedildi: fiziksel tıklama değil.** Ekran Paylaşımı ve diğer uzaktan kontrol araçları, Universal
  Control (başka bir Mac'in klavye ve faresi) ve Sesle Denetim ya da Anahtar Denetimi gibi erişilebilirlik
  araçları, macOS'un "bir programdan geldi" diye işaretlediği tıklamalar gönderir. Mac'in kendi faresini ya da
  trackpad'ini kullan veya **Ayarlar → Güvenlik → Yalnızca gerçek bir tıklama geçsin**'i kapat (yalnızca DÜŞÜK
  ve ORTA için; YÜKSEK ve KRİTİK her zaman gerçek bir basılı tutma ister). Sıradan bir trackpad tıklaması
  reddediliyorsa lütfen bir issue aç.
- **Bildirim gelmiyor.** **Sistem Ayarları → Bildirimler**'den izin ver; bir Odak modu da
  bildirimleri gizleyebilir.
- **Medya kartı bir şey göstermiyor ya da oynatıcıyı yönetemiyor.** **Sistem Ayarları → Gizlilik
  ve Güvenlik → Otomasyon**'dan Nobi'ye izin ver.
- **Kısayollar çalışmıyor.** **Ayarlar → Kısayollar**, bir kombinasyonu başka bir
  uygulamanın kullanıp kullanmadığını gösterir.
- **Ada istediğim ekranda değil.** **Ayarlar → Ada**'dan **Ekran**'ı değiştir.
- **Oturum açınca başlat kendiliğinden kapandı.** Nobi her açılışta oturum açılış kaydına bakar;
  Nobi dışında bir şey onu kaldırdıysa **Ayarlar → Genel**'deki anahtar da buna uyup kapanır.
  Oradan yeniden aç.

## Linux

Kurulum sihirbazı, Claude Code'a bağlama, deneme, önerilen ayarlar ve sorun gidermenin çoğu
(4–7. ve 11. bölümler) Linux'ta da aynı.

### Gereksinimler

| | |
| --- | --- |
| Dağıtım | WebKitGTK 4.1 olan x86-64: Ubuntu 22.04+, Debian 12+, Fedora 38+, Arch… |
| Masaüstü | X11 ya da XWayland üzerinden Wayland (GNOME, KDE Plasma, Xfce, Cinnamon…) — bkz. [Wayland](#wayland) |
| Bileşikleştirici | X11'de bileşikleştirme yapan bir pencere yöneticisi: ada saydam bir penceredir. GNOME, KDE Plasma ve Cinnamon'da hazır gelir; Xfce'de pencere yöneticisinin ince ayarlarındaki (**Window Manager Tweaks**) **Compositor** sekmesinden aç; yalın bir pencere yöneticisinde `picom` gibi birini çalıştır. Yoksa Nobi penceresini adanın kendisine (köşeler kare, gölge yok), masaüstü maskotunun penceresini de maskota ve çevresindeki dar bir kenara kırpar |
| Tepsi | GNOME'da AppIndicator eklentisi gerekir (Ubuntu'da zaten var); diğer masaüstlerinin çoğunda tepsi var |

### Kurulum

[Son sürümden](https://github.com/tahap0l/nobi/releases/latest) `.deb` ya da AppImage ile
`SHA256SUMS.txt` dosyasını indir ve indirme klasöründe doğrula:

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

İndirdiğin her dosya için `OK` yazmalı. Nerede derlendiğini
`gh attestation verify <dosya> --repo tahap0l/nobi` söyler ([ayrıntısı](#2-dosyayı-indirme-ve-doğrulama)).
Sonra ya paketi kur:

```sh
sudo apt install ./Nobi-x.y.z-linux-amd64.deb
```

ya da AppImage'ı çalıştırılabilir yapıp aç:

```sh
chmod +x Nobi-x.y.z-linux-amd64.AppImage
./Nobi-x.y.z-linux-amd64.AppImage
```

### Linux'ta neler farklı

- **Pencere X11 üzerinden çalışır.** Wayland'de Nobi kendini XWayland'de başlatır; böylece ada
  ekranın üstüne yerleşip diğer pencerelerin üstünde kalabilir. Senin için açtığı programlar —
  tarayıcıda bir bağlantı, VS Code, dosya yöneticisi — her zamanki gibi, doğrudan Wayland'de açılır;
  AppImage'dan açıldıklarında da AppImage'ın kendisi için kurduğu ayarları (GTK teması ve
  modülleri, GStreamer eklentileri) değil, masaüstünün kendi ayarlarını alırlar. X11'e izin veren
  bir `GDK_BACKEND` listesinde (bazı bileşikleştiricilerin rehberlerinin önerdiği `wayland,x11,*`
  gibi) yalnızca Nobi için X11 öne alınır, yedekler korunur; tek başına adını verdiğin bir arka uç
  olduğu gibi kalır. `wayland` olarak ayarlıysa ada kendini yerleştiremez ve tıklama koruması,
  XWayland'siz bir Wayland oturumundaki gibi devreden çıkar.
- **Ada klavyeyi almaz.** Ona tıklamak terminalini odakta bırakır. Klavyeyi yalnızca yazı kutularından
  birine (asistan, ajana mesaj kutusu, oturum araması, gün kartı, odak sayacı, soru ile plan kartlarındaki
  cevap ve not kutuları) yazarken ya da adayı kendi kısayoluyla açtığında alır. Kutudan çıkınca — onu
  kapatınca ya da ada katlanınca — klavye önceden kendisinde olan pencereye geri döner.
- **YÜKSEK ve KRİTİK terminalde onaylanır.** X11, senin hesabınla çalışan her programın gerçek fare
  üzerinden tıklamasına izin verir ve böyle bir tıklamayı seninkinden ayıran hiçbir şey yoktur; bu
  yüzden ada Linux'ta YÜKSEK ya da KRİTİK bir isteği asla onaylamaz. Kartı nedenini söyler ve
  **Terminale bırak** (Cursor isteğinde **Cursor'a bırak**) ile **Reddet** sunar: cevabı terminalde
  ya da Cursor'da ver. DÜŞÜK ve ORTA istekler her yerde olduğu gibi adada onaylanır.
- **Tıklama koruması** XInput2 ham olaylarını okur ve her basışta arkasındaki aygıtı X sunucusuna
  sorar: XTEST aygıtından gelen tıklamalar — `xdotool` gibi araçların kullandığı, bir programın
  sonradan eklediği dahil — reddedilir. Gerçek fare aygıtı üzerinden basan bir programı
  yakalayamaz; bu yüzden burada yalnızca DÜŞÜK ve ORTA onayları korur.
- **Pencereye git**, pencere yöneticisinden oturumun süreç zincirine ait pencereyi öne getirmesini
  ister. tmux'ta, WezTerm'de ve kitty'de (uzaktan kumandası açıksa) önce oturumun kendi bölmesini açar.
- **Medya kartı** MPRIS destekleyen her oynatıcıyla çalışır: Spotify, VLC, Firefox, Chromium, MPRIS eklentili
  mpv. Yalnızca zaten çalışan bir oynatıcıyla konuşur; hiçbirini kendisi başlatmaz. Oynatıcının gösterip de
  yapmadığı bir düğme, sen o oynatıcıyı yeniden açana kadar kaybolur.
- **Video izlemek** için WebKitGTK ile gelmeyen bir çözücü gerekir: `gstreamer1.0-libav` (Debian, Ubuntu;
  `.deb` onu önerir), `gstreamer1-plugin-libav` (Fedora), `gst-libav` (Arch) ya da `gstreamer-plugins-libav`
  (openSUSE). Yoksa pencere hangisinin kurulacağını söyler. AppImage gerekeni içinde taşır.
- **Bilgisayarının kendi düğmeleri** Sistem kartında, masaüstünün sunduğu kadardır. Ses düzeyi, hoparlör ve
  mikrofonlar için PipeWire ya da PulseAudio ile `pactl` gerekir (`pulseaudio-utils` paketi, Arch'ta
  `libpulse`); yalnız WirePlumber'ın `wpctl`'i varsa hoparlör seçilemez. Koyu ve açık görünüm GNOME'da, KDE
  Plasma'da ve aynı ayarı kullanan masaüstlerinde; ekran görüntüsü GNOME, KDE, Xfce, MATE, Cinnamon ve
  LXQt'te; parlaklık dizüstünün kendi ekranında çalışır. Masaüstünün sunmadığının düğmesi yoktur.
- **Sesle yazma yok.** Linux'ta sistem dikte özelliği olmadığı için asistanda 🎙 düğmesi yok.
  [Sesli komut](#sesli-komut) yine de çalışır: onu Nobi kendisi dinler ve anlar.
- **Bildirimler** bir komutu, bildirim sunucusu biçimlendirme okusa bile düz metin olarak gösterir:
  içindeki hiçbir şey bağlantıya dönüşemez.
- **Gizli bilgiler** (API anahtarları, ChatGPT oturumun, telefonunun botuna ait anahtar, takvimlerinin
  adresleri) Secret Service'e gider. Bunun için GNOME Keyring ya da KWallet kurulu ve açık olmalı. İkisi de
  yoksa Nobi bir anahtarı kaydedemez ve bunu söyler; ChatGPT oturumun da Nobi kapanana kadar sürer.

### Wayland

Bir Wayland oturumunda (güncel Ubuntu, Fedora ve KDE Plasma'nın varsayılanı) Nobi'nin penceresi
XWayland'de çalışır ve yalnızca X11'in ona gösterdiğini görür:

- **Genel kısayollar** yalnızca bir X11 (XWayland) penceresi odaktayken çalışır. Önde yerel bir Wayland
  penceresi varken tepsi menüsünü kullan ya da adaya tıkla. Ya da masaüstünün kendi klavye ayarlarında bir
  tuşa bir komut ver (GNOME'da Klavye sayfasındaki özel kısayollar, KDE Plasma'da Kısayollar sayfasında yeni
  bir komut); bu her yerde çalışır: `nobi toggle` adayı açar ve küçültür, `nobi deny` karttaki isteği
  reddeder, `nobi stop` çalışan ajanları durdurur, `nobi assistant` maskotun balonunu açar, `nobi look` onu
  ekranının resmiyle açar, `nobi listen` sesli komutu dinler, `nobi mascot` masaüstü maskotunu çağırır ya da
  gönderir. (AppImage kullanıyorsan `nobi` yerine onun yolunu yaz.) Hiçbir komut bir isteğe izin vermez: onu
  her program çalıştırabilirdi.
- **Pencereye git**, doğrudan Wayland'de çalışan terminalleri ve editörleri (GNOME Terminal,
  Konsole ve daha birçoğu) bulamaz; onun yerine oturumun klasörünü açar. tmux'ta, WezTerm'de ve kitty'de
  terminale kendin geçtiğinde yine oturumun bölmesini açık bulursun.
- **Tam ekranda sessizlik**, tam ekrandaki yerel Wayland uygulamalarını fark etmez; maskot da onlar varken
  ekranda kalır. Sunumda Rahatsız etme'yi aç ve maskotu bir süreliğine gizle. Senin yazdığını da, masaüstü X11
  programlarına ne kadarını söylüyorsa o kadar bilir.
- **Maskot** fırlatılamaz, pencerelere oturamaz: böyle bir oturumda hiçbir programa ötekilerin pencerelerinin
  nerede olduğu ve düğmenin ne zaman bırakıldığı söylenmez. Taşımak, kenara gizlemek ve çağırmak her zamanki
  gibidir.
- **Ekranıma bak** masaüstünden geçer; o da Nobi'ye izin verip vermediğini bir kez sorar. Hayır dersen GNOME
  bunu hatırlar ve bir daha sormaz: o zaman ekran görüntüsünü kendin alıp balona yapıştır ya da şu komutla
  GNOME'un bütün programlara yeniden sormasını sağla: `busctl --user call
  org.freedesktop.impl.portal.PermissionStore /org/freedesktop/impl/portal/PermissionStore
  org.freedesktop.impl.portal.PermissionStore Delete ss screenshot screenshot`. Resim bütün ekranları birden
  gösterir: sorduğun yeri çerçevele.
- **Tıklama koruması** X11 programlarının XTEST tıklamalarını yine reddeder. Ama bileşikleştiricinin
  kendisinin ürettiği girdi XWayland'e sıradan işaretçi girdisi olarak ulaşır. GNOME ve KDE bunu
  ancak bir uzak masaüstü onayından sonra yapar; wlroots tabanlı bileşikleştiriciler (sway, Hyprland,
  river…) ise sanal işaretçi protokolleriyle her programın girdi üretmesine izin verir ve orada
  koruma böyle bir tıklamayı seninkinden ayıramaz.

Masaüstün sunuyorsa bir X11 oturumuyla giriş yapmak bunların hepsini ortadan kaldırır. YÜKSEK ve KRİTİK
istekler X11'de de terminalde onaylanır.

### Güncelleme

4.4'ten itibaren bunu **Ayarlar → Hakkında**'daki [tek tık](#8-güncelleme) yapar, hem `.deb` hem AppImage
için: `.deb`'de sistemin parolanı sorar, AppImage olduğu yerde değiştirilir. Elle yapmak için: yeni
dosyaları indirip yukarıdaki gibi doğrula. Nobi'den tepsiden çık, sonra yeni `.deb`'i
`sudo apt install ./Nobi-x.y.z-linux-amd64.deb` ile kur ya da AppImage'ı değiştir. **Oturum açınca
başlat** açıksa ve yeni AppImage'ın dosya adı farklıysa yenisini bir kez elle aç: Nobi oturum açılış
kaydını başlatıldığı AppImage'a yönlendirir. Kaydın `Exec=` satırında yalnızca bu yol değişir; onun
çevresine senin eklediklerin (`env …`, `--minimized`) kalır, oraya kendi yazdığın bir sarmalayıcı betik
koyduysan ona dokunulmaz. Ayarlar, notlar, geçmiş ve hook'lar korunur.

### Kaldırma

Paket yöneticisi root olarak çalışır ve hook'ları ev klasöründen çıkaramaz; bunu önce sen yap. Relay
yerinde durduğu sürece unutulan bir hook zarar vermez; ama relay silinince Claude Code her adımda
hook hatası bildirir, Cursor da her kabuk ve MCP komutunu engeller.

1. Hook'ları kaldır:

   ```sh
   nobi --remove-hooks                                # .deb
   ./Nobi-x.y.z-linux-amd64.AppImage --remove-hooks   # AppImage
   ```

   Bu, bağladığın her ajanın dosyasından (bkz. [Kaldırma](#9-kaldırma)) yalnızca Nobi'nin kendi
   girdilerini, her birinin yanına tarihli bir yedek bırakarak siler ve fark göstermez: her dosya için bir
   satır yazar, temizleyemediği bir dosya olursa da 1 koduyla çıkar. (Bir ajan onu çalıştırmak isterse
   Nobi bunu KRİTİK sayar — burada çalıştıran sensin.) Her değişikliği incelemek istersen
   **Ayarlar → Ajanlar**'da her ajanın kartındaki **Ayrıntılar → Bağlantıyı kaldır…**'ı kullan.
2. **Oturum açınca başlat** açıksa **Ayarlar → Genel**'den kapat
   (`~/.config/autostart/Nobi.desktop` dosyasıdır).
3. Nobi'den tepsiden çık, sonra `sudo apt remove nobi` çalıştır ya da AppImage'ı sil.
4. Hiç iz kalmasın istiyorsan `~/.config/nobi`, `~/.local/share/nobi`, `~/.local/state/nobi` ve
   `~/.local/share/io.github.tahap0l.nobi` (pencerenin WebView verisi ve önbelleği) klasörlerini de sil.
   Nobi'nin hâlâ sakladığı silinmiş dosyalar `~/.local/share/nobi/undo` içindedir (en çok 1 GB) ve Nobi
   gidince onları temizleyen olmaz. Kaydettiğin API anahtarları, ChatGPT oturumun, telefonunun botuna ait
   anahtar ve takvimlerinin adresleri, önce **Ayarlar → Yapay zekâ**'daki **Kaldır** ve **Çıkış yap**,
   **Ayarlar → Güvenlik**'teki **Bağlantıyı kaldır** ve **Ayarlar → Kartlar → Gün**'deki **Kaldır** ile
   silmedikçe Secret Service'te (`Nobi`) kalır.

### Dosyalar nerede?

| | |
| --- | --- |
| Ayarlar (ve içe aktarmadan ya da sıfırlamadan önce alınan kopyaları: `settings.bak-*.json`), gün kartının notları (`agenda.json`), öteki takvimlerin ve her birinin son kopyası (`calendars.json`, `calendars`), ChatGPT'de kimin oturum açtığı (`chatgpt.json`) ve kendi seslerin (`sounds`) | `~/.config/nobi` (tanımlıysa `$XDG_CONFIG_HOME/nobi`) |
| Geçmiş, günlük, relay, izin verdiğin hâliyle MCP sunucuları (`mcp-servers.json`), sorun yok dediğin metinlerin (`fine-texts.json`), emir okumuş oturumların (`wary-sessions.json`), istemediğin kuralların (`unwanted-rules.json`) ve her projenin kendiliğinden çalıştırdıklarının (`self-starts.json`) parmak izleri, Nobi'nin yeni sürüme en son ne zaman baktığı (`update.json`) ve en son ne zaman kazayla kapandığı (`accident.txt`), ajanların sildikleri, geri alınabilsin diye (`undo`), çalışan sayaçlar (`timers.json`), video penceresinin durduğu yer (`cinema.json`) ve indirdiysen sesli komut dosyası (`voice`) | `~/.local/share/nobi` (tanımlıysa `$XDG_DATA_HOME/nobi`) |
| Relay soketi | `~/.local/state/nobi/nobi.sock` (yedek olarak `/tmp/nobi-<uid>/`) |
| Pencerelerin WebView verisi ve önbelleği; adanın en son bildiği oturumlar ve plan limitleri de burada | `~/.local/share/io.github.tahap0l.nobi` |
| Oturum açınca başlat | `~/.config/autostart/Nobi.desktop` |
| Uygulama (`.deb`) | `/usr/bin/nobi` |
| Claude Code, Codex, Cursor, Gemini CLI ve Qwen Code hook'ları | `~/.claude/settings.json`, `$CODEX_HOME/hooks.json` ya da `~/.codex/hooks.json`, `~/.cursor/hooks.json`, `$GEMINI_CLI_HOME/.gemini/settings.json` ya da `~/.gemini/settings.json`, `$QWEN_HOME/settings.json` ya da `~/.qwen/settings.json` |
| Copilot CLI, Antigravity, Amp ve OpenCode | [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) altında adı geçen dosyalar |

### Linux'ta sorun giderme

- **Köşeler kare, gölge yok.** Bileşikleştirici yok, bu yüzden ada saydam olamıyor. Nobi
  penceresini adanın kendisine, masaüstü maskotununkini de maskota ve çevresindeki dar bir kenara
  kırpar ve bunu kayıt dosyasına bir kez yazar. Masaüstünün bileşikleştiricisini aç ya da bir tane başlat
  (`picom`, `xcompmgr`); Nobi tam görünüme kendiliğinden geçer.
- **GNOME'da tepsi simgesi yok.** AppIndicator eklentisini kur ve etkinleştir.
- **Kısayollar, Pencereye git ya da tam ekran sessizliği çalışmıyor.** Büyük olasılıkla
  Wayland'desin: bkz. [Wayland](#wayland).
- **Oturum açınca başlat kendiliğinden kapandı.** Nobi her açılışta
  `~/.config/autostart/Nobi.desktop` dosyasına bakar; masaüstünün otomatik başlatma ayarları onu
  kaldırdıysa ya da kapattıysa (`Hidden=true`, `X-GNOME-Autostart-enabled=false`) **Ayarlar →
  Genel**'deki anahtar da buna uyup kapanır. Oradan yeniden aç.
- **YÜKSEK ya da KRİTİK bir kartta İzin ver düğmesi yok.** Linux'ta bu bilerek böyle (bkz.
  [Linux'ta neler farklı](#linuxta-neler-farklı)): **Terminale bırak**'ı seçip terminalde cevap ver
  ya da isteği reddet.
- **Onay reddedildi: fiziksel tıklama değil.** Uzak masaüstü araçları ve `xdotool` XTEST tıklamaları gönderir;
  koruma bunları reddeder. Gerçek fareyi kullan ya da **Ayarlar → Güvenlik → Yalnızca gerçek bir tıklama
  geçsin**'i kapat (yalnızca DÜŞÜK ve ORTA için). Fare düğmelerini yer değiştirdiysen (solak kullanım,
  `xmodmap` ya da `xinput` ile) koruma birincil tıklama işini gören düğmeyi izler.
- **Kayıt dosyası** `~/.local/share/nobi/nobi.log`.
