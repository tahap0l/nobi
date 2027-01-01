# Nobi kurulum kılavuzu

[English](install.md) · **Türkçe** · [README'ye dön](../README.tr.md) · [Nobi'yi kullanmak](kullanim.md)

Bu kılavuz Nobi'yi indirmekten Claude Code'a bağlamaya, güncellemekten kaldırmaya kadar her adımı anlatır.
Sonda bir sorun giderme bölümü var. Nobi çalışınca neler yaptığını ve nasıl kullanıldığını [kullanım
kılavuzu](kullanim.md) anlatır.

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
7. [Önerilen ilk ayarlar](#7-önerilen-ilk-ayarlar)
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

   Her kurulum dosyasının herkese açık bir kayıtta, hangi iş akışından ve hangi commit'ten derlendiğini
   söyleyen imzalı bir kaydı var. Parmak izleri dosyalarla aynı sayfada durur, bu yüzden yalnızca
   indirdiğinin eksiksiz olduğunu gösterir; bu kayıt nereden geldiğini söyler. `.dmg`, `.deb` ve AppImage
   için de aynı komut çalışır.

Sürümler kod imzalı olmadığı için dosyanın yayımlanan dosya olduğunu sana bu kontroller söyler.

## 3. Kurulum

1. `Nobi-x.y.z-setup.exe` dosyasına çift tıkla.
2. **"Windows bilgisayarınızı korudu"** uyarısı çıkarsa: sürümler kod imzalı olmadığı için
   SmartScreen yeni dosyayı tanımıyor. Parmak izini doğruladıysan **Ek bilgi → Yine de çalıştır**'a
   tıkla.
3. Kurulum birkaç saniye sürer ve `%LOCALAPPDATA%\Nobi` klasörüne yapılır. Başlat menüsünde
   **Nobi** olarak görünür. Kurulum programı, Nobi'nin bildiği dillerde Windows'unun dilini,
   diğerlerinde İngilizce konuşur.

> [!TIP]
> Sessiz kurulum için: `.\Nobi-x.y.z-setup.exe /S` (`x.y.z` yerine kendi sürümünle).

## 4. Kurulum sihirbazı (ilk açılış)

Nobi'yi Başlat menüsünden aç. Ekranın üst ortasında bir baykuş belirip seni selamlar ve ilk açılışta ne işe
yaradığını gösterir: adaya, bir ajandan gelir gibi, bir istek gelir. Üstündeki mor çizgiler **Deneme** der: isteği
kimse yapmadı, ne cevap verirsen ver hiçbir şey çalışmaz. Bir ajanın kendi isteği hep ondan önce gelir.

Cevap verince Nobi, ajanlarına göz kulak olsun mu diye sorar. **Bağla…** tek sayfalık **kurulum sihirbazını** açar:

- **Ajanların**: Claude Code (ayrıntısı aşağıda) ve Nobi'nin bu bilgisayarda bulduğu diğerleri, her birinin yanında
  kendi **Bağla…** düğmesi. Nobi ardından adaya kadar bütün yolu kendisi dener, yalnız bir sorun varsa söz eder.
- **Dil**: Otomatik (Windows diline göre) ya da on yedi dilden biri. **Maskot**: 36 maskottan biri.
- **Yeni sürüm çıkınca haber ver**: sen açana kadar kapalı.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/wizard-day.webp"><img src="media/tr/wizard.webp" width="760" alt="Tek sayfalık kurulum sihirbazı: bu bilgisayarda bulunan ajanlar ve her birini bağlayan düğme, altında dil, maskot ve yeni sürüm haberi"></picture>
</p>

**Bitir** pencereyi kapatır, ada sırada ne olduğunu söyler, Nobi de saatin yanındaki bildirim alanından (tepsi) nöbet
tutar. **Şimdilik atla**, × ve `Esc`, burada da öncesinde adada da, bunların hepsini kapatır: o ana kadar seçtiklerin
kalır, hiçbiri bir daha kendiliğinden gelmez. Sihirbazdaki her şey **Ayarlar**'da da var. Yeniden açmak için:
**Ayarlar → Hakkında → Kurulum sihirbazı**.

## 5. Claude Code'a bağlama

Nobi, Claude Code'u **hook**'lar üzerinden görür. Hook'lar `~/.claude/settings.json`
(`C:\Users\<sen>\.claude\settings.json`) dosyasına — Claude Code'un ayarlarını `CLAUDE_CONFIG_DIR` ile başka
bir klasörde tutuyorsan oradaki `settings.json`'a — eklenir. Nobi bu değişkeni yalnızca mutlak bir yol
taşıyorsa ve Nobi'nin kendisi de onu görüyorsa izler: Başlat menüsünden açılan bir uygulama, yalnızca bir
terminalin profilinde tanımlanmış bir değişkeni görmez. Bu yüzden onu Windows hesabın için tanımla (Başlat
menüsünde "ortam değişkenleri" diye arat). Nobi'nin kullandığı dosyayı **Ayarlar → Ajanlar**'da, Claude Code
kartının **Ayrıntılar**'ında görürsün.

1. Sihirbazdan ya da **Ayarlar → Ajanlar → Claude Code → Bağla…** ile başlat.
2. Nobi dosyada yapılacak değişikliği **fark (diff)** olarak gösterir: eklenen satırlar yeşil, üstlerinde kaç hook
   ekleneceği. Hook'lar senin girdilerinin arkasına, her biri bir satıra gelir. Diğer ayarların, onların düzeni,
   yorumların ve başka araçların hook'ları olduğu gibi kalır; Nobi bunu farkın üstünde, yalnız doğruysa söyler.
   (Nobi'nin değiştireceği bir girdinin içinde yorum varsa Nobi bunu söyler ve bir şey yazmaz.) Önizleme
   açıkken sayfadaki başka hiçbir şey yazılacak olanı değiştiremez. Programı Nobi'nin relay'i olan hook
   Nobi'nin sayılır: kendi komutunu relay'inkinin arkasına eklemek yerine ayrı bir hook girdisine yaz,
   güncelleme ve kaldırma ona dokunmaz. Nobi'nin durum satırı, ona eklediğin `padding` ve diğer ayarları
   korur ve Nobi'nin dilinde yazar (Türkçede "bağlam %23", İngilizcede "ctx 23%").
3. Değişikliğe göz at ve **Onayla ve bağla**'ya tıkla. Yazmadan önce aynı klasöre tarihli bir yedek
   alınır (`settings.json.bak-YYYYMMDD-HHMMSS`; henüz dosya yoksa yedek de olmaz). Yalnızca
   önizlemede gördüğün değişiklik yazılır; dosya önizlemeden sonra değiştiyse Nobi yazmayı
   reddeder ve yeni bir önizleme sunar.
4. Sihirbaz bağlantıyı şimdi kendisi dener. Sen de istediğin zaman **Ayarlar → Ajanlar → Claude Code → Sağlık
   testi** ile deneyebilirsin. Tüm satırlar ✓ olmalı:
   - hook'lar `settings.json`'da, `PermissionRequest` ve `PreToolUse` da aralarında,
   - relay (`nobi-hook.exe`) yerinde,
   - pipe üzerinden ping ulaşıyor (birkaç milisaniye),
   - fiziksel tıklama koruması hazır.
5. **Açık olan Claude Code oturumlarını yeniden başlat.** Claude Code hook'ları oturum başlarken
   okur.

`PreToolUse` göründüğünden önemlidir: adanın cevapladığı soruları ve planları, `PermissionRequest`'i hiç
çalıştırmayan Claude masaüstü uygulamasında da bütün onayları o taşır. Geri alınamayacak olanı
[fren](kullanim.md#claude-code-otomatik-moddayken) de orada durdurur, Nobi bir komutun silmek üzere olduğu
dosyaları da o anda saklar. Açık bırak.

Bağlantıyla birlikte **küçük bir eklenti** de gelir; farkın sonundaki iki girdi onundur:
`extraKnownMarketplaces` → `nobi` ve `enabledPlugins` → `nobi@nobi`. Claude Code onu Nobi'nin kendi
klasöründen yükler; onun için bir şey indirilmez. Adada yazdığını, seni bekleyen oturuma o ulaştırır:
oturumun yanında Nobi'nin relay'ini başlatır, o bir mesaj yazdırınca mesajı gönderir ya da, sen Esc'e bastıysan
ve kutu boşsa, kutuya koyar. Oturumun sayfasında sen bastığında konuşmayı sıkıştırır ya da arkada kalmış bir
komutu bitirir. Bağlamın ne kadar dolduğunu, planından ne kadar kullanıldığını ve oturumun maliyetini de o
söyler. Başka bir şey yapmaz; hiçbir dosyayı, ayarı ya da konuşmayı okumaz, hiçbir yere bağlanmaz. Tek bir kısa
dosyadır, okuyabilirsin: [Nobi'nin veri klasöründe](#10-dosyalar-nerede) `claude-mod/nobi/hooks/register.js`.

Claude Code eklentiyi 2.1.287'den itibaren yükler: bir oturum açılırken ya da terminalde açık olan bir oturuma
`/reload-plugins` yazınca. VS Code panelinde ve Claude masaüstü uygulamasında oturumu yeniden başlat. Daha
eski bir Claude Code ve kurumu eklentilere izin vermeyen bir Claude Code onu görmezden gelir. İstemiyorsan
Claude Code'da `/plugin` altından **nobi**'yi kapat: Nobi onu kapalı bırakır ve bunu kartında söyler.
**Bağlantıyı kaldır…** iki girdiyi de klasörü de siler. Claude Code `nobi` adını kendi listesinde
(`~/.claude/plugins/known_marketplaces.json`) tutmayı sürdürür, ama oradan hiçbir şey yüklemez.

**Bağlam kullanımı, maliyet ve plan limitlerin** eklentiyle gelir. 2.1.287'den eski bir Claude Code eklenti
yüklemez; onun için bir girdi daha var, durum satırı. Claude Code kartındaki **Eski bir Claude Code'un limitleri
ve bağlamı da görünsün**'ü sen açana kadar kapalıdır. Kendi durum satırın varsa terminalinde yine o görünür;
Nobi yanında yalnızca birlikte okur, Nobi'yi çıkarınca satırın olduğu gibi kalır. Windows'ta bu yapılamıyor:
orada Nobi satırına dokunmaz.

### Diğer ajanlar (isteğe bağlı)

Her biri oturumlarını, mesajlarını ve araç çağrılarını adada gösterir. Nobi'nin bunun ötesinde ne
yapabileceği, ajanın bir hook'a neye izin verdiğine bağlıdır:

| Ajan | İzin istekleri | [Fren](kullanim.md#claude-code-otomatik-moddayken) ne yapabilir | [Mesaj ve Durdur](kullanim.md#ajana-yazma-ve-durdurma) | Denenen sürüm |
| --- | --- | --- | --- | --- |
| Claude Code | Adada | Claude Code sorar | Var | 2.1.357 |
| Codex | Adada | Codex'e hiç sorma dendiyse ada sorar | Var; turunu kendisi bitirir | 0.180.0 |
| Cursor / Grok Build | Kabuk ve MCP istekleri adada | — | Panoya; Durdur yok | Henüz yok |
| Qwen Code | 55 saniye boyunca adada | Ada sorar | Var | 0.31.0 |
| Copilot CLI | Oturumun ilk sorusundan sonra adada | Ada sorar | Var; turunu kendisi bitirir | 1.0.129 |
| OpenCode | Adada ve kendi penceresinde | Ada sorar | Var | 1.0.224, 1.2.27, 1.19.6 ve 2'nin bir ön sürümü |
| Gemini CLI | Kendi penceresinde | Gemini kendi penceresinde sorar | Var | 0.74.1 |
| Kilo Code | Adada ve kendi penceresinde | Ada sorar | Var | 7.11.3 |
| MiMo Code | Adada ve kendi penceresinde | Ada sorar | Var | 0.1.15, penceresi olmadan |
| Pi | Hiçbir şey sormaz | Ada sorar | Var | 1.11.0 |
| ZCode | Adada ve kendi penceresinde | ZCode sorar | Var; turunu kendisi bitirir | 0.18.4, penceresi olmadan |
| CodeBuddy Code | Adada | Ada sorar | Var | 2.191.9 |
| Grok Build CLI | Kendi penceresinde | Grok kendi penceresinde sorar | Var | 1.0.116 |
| Command Code | Kendi penceresinde | Hiç sorma dendiyse ada sorar | Var | 1.100.3 |
| Mistral Vibe | Kendi penceresinde | Hiç sorma dendiyse ada sorar | Var; turunu kendisi bitirir | 3.2.9 |
| Kimi Code | Kendi penceresinde | Hiç sorma dendiyse ada sorar | Var; turunu kendisi bitirir | 2.12.0 |
| Goose | Kendi penceresinde | Hiç sorma dendiyse ada sorar | Mesaj turun sonunda; turunu kendisi bitirir | 1.64.0 |
| Oh My Pi | Adada ve kendi penceresinde | Oh My Pi iki yerde birden sorar | Var | 19.9.1 |
| DeepSeek Harness | Adada ve kendi penceresinde | DeepSeek Harness iki yerde birden sorar | Var | 0.4.0-rc.2 |
| Hermes | Kendi penceresinde | Hermes kendi karar veriyorsa ada 20 saniye sorar | Var; turunu kendisi bitirir | 0.19.0 |
| Cline | Kendi penceresinde | — | Mesaj bir çağrıdan sonra; Durdur turunu bitirir | 3.0.77 |
| MiniMax Code | Kendi penceresinde | MiniMax Code kendi penceresinde sorar | Var | 0.9.4 |
| Deep Agents Code | Adada ve kendi penceresinde | Deep Agents Code sorar; hiç sorma dendiyse ada | Var; turunu kendisi bitirir | 0.1.88 |
| Qoder | Adada | Ada sorar | Var; turunu kendisi bitirir | Belgelerine göre; denenmedi |
| Devin CLI | Adada | — | Var; turunu kendisi bitirir | Belgelerine göre; denenmedi |
| Kiro | Adada | — | Var; turunu kendisi bitirir | Belgelerine göre; denenmedi |
| Factory Droid | Kendi penceresinde | Hiç sorma dendiyse ada sorar | Var; turunu kendisi bitirir | Belgelerine göre; denenmedi |
| Auggie | Kendi penceresinde | — | Mesaj bir çağrıdan sonra; turunu kendisi bitirir | Belgelerine göre; denenmedi |
| Crush | Kendi penceresinde | Ada sorar | Mesaj bir çağrıdan sonra; Durdur turunu bitirir | Belgelerine göre; denenmedi |
| Junie | Kendi penceresinde | Ada sorar | Var; turunu kendisi bitirir | Belgelerine göre; denenmedi |
| Trae | Kendi penceresinde | Ada sorar | Var | Belgelerine göre; denenmedi |
| Antigravity | Kendi penceresinde | Antigravity kendi penceresinde sorar | Var | Belgelerine göre; denenmedi |
| Amp | Kendi penceresinde | Ada sorar | Var | Belgelerine göre; denenmedi |

Denemeler Linux'ta yapıldı. Orada ada YÜKSEK ve KRİTİK'i onaylayamaz; bu yüzden bunları Qwen Code, CodeBuddy
Code, Hermes, Junie, Trae ve OpenCode 2 kendi penceresinde sorar, böyle bir sorusu olmayan ise kendisi karar
verir. Reddeden bir kural hepsinde geçerlidir, Kiro'da yalnız sorduğu şeylerde.

- **Codex ve ChatGPT Work:** **Ayarlar → Ajanlar → Codex → Bağla…** aynı türden incelenmiş bir farktan sonra
  Nobi'nin hook'larını Codex'in `hooks.json` dosyasına (`$CODEX_HOME` içinde ya da `~/.codex` altında) yazar.
  Ardından hook'ları ChatGPT masaüstü uygulamasında **Ayarlar → Hooks** bölümünde inceleyip güvenilir olarak
  işaretle (liste boşsa Codex görünümünde yerel bir proje ekleyip listeyi yenile) ya da Codex CLI'da `/hooks`
  komutunu kullan. Yeni bir yerel sohbette mesaj gönder ve geldiğini görmek için **Sağlık testi**'ni çalıştır.
  Kart sonradan bağlantının yenilenmesi gerektiğini söylerse **Bağlantıyı güncelle…**'yi seç ve değişen
  hook'ları yeniden güvenilir olarak işaretle: Codex değişen bir hook'u o zamana kadar çalıştırmaz. Work Cloud
  yerel hook'ları çalıştırmaz. Codex planından ne kaldığı adada kendiliğinden görünür.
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
- **Copilot CLI:** aynı sayfadan; Nobi kendi dosyasını yazar: `~/.copilot/hooks/nobi.json`. GitHub'ın ve
  Microsoft'un belgelerine göre GitHub Copilot uygulaması ve VS Code'daki Copilot da onu çalıştırır. Copilot hangi
  çağrıyı soracağını önceden söylemez; bu yüzden bir oturumun ilk sorusunu onun kendi penceresinde
  cevaplarsın. Nobi bundan sonra sorduğunu bilir: dosya değişiklikleri ve ORTA'dan itibaren her şey önce
  karta gelir, orada cevap vermezsen Copilot kendi penceresinde sorar. DÜŞÜK komutları hep orada sorar.
- **OpenCode:** Nobi küçük bir eklenti yazar: `$XDG_CONFIG_HOME` ya da `~/.config` altında
  `opencode/plugins/nobi.js`; OpenCode 1 için de 2 için de aynısı. Bağladıktan ya da bağlantıyı
  güncelledikten sonra OpenCode'u yeniden başlat. Sorduğu şey iki yerde de görünür, ilk cevap geçerli
  olur. OpenCode kurulduğu hâliyle neredeyse hiçbir şey sormaz; YÜKSEK ve KRİTİK çağrılarını sana getiren
  frendir.
- **Kilo Code, MiMo Code ve Pi:** onlara da küçük bir eklenti yazılır (`$XDG_CONFIG_HOME` ya da `~/.config`
  altında `kilo/plugins/nobi.js` ve `mimocode/plugins/nobi.js`, ya da `$MIMOCODE_HOME/config` içinde; Pi'ninki
  `~/.pi/agent/extensions` ya da `$PI_CODING_AGENT_DIR` içinde). Bağladıktan sonra yeniden başlat. Pi'nin kendi
  izin isteği yoktur: orada sana sorulan, frenin durdurduğundan ibarettir.
- **Oh My Pi:** Pi'den türemiştir, ama sorar. `~/.omp/agent/extensions` içinde (ya da `$PI_CODING_AGENT_DIR`
  altında) küçük bir eklenti. Sorduğu şey hem kendi penceresinde hem adada görünür, ilk cevap geçerli olur.
  Kurulduğu hâliyle hiçbir şey sormaz (`yolo`); YÜKSEK ve KRİTİK çağrılarını sana getiren frendir.
- **DeepSeek Harness ve Hermes:** ikisi de Nobi'nin küçük bir eklentisini kendi ayarlarındaki tek bir satırla
  yükler; farkta gördüğün de o satırdır: `~/.dsh/cordis.patch.yml` (ya da `$DSH_HOME` içinde) ve
  `~/.hermes/config.yaml` (ya da `$HERMES_HOME` içinde). Eklenti satırla birlikte gelir, onunla birlikte gider;
  Hermes'inki `~/.hermes/plugins/nobi` içinde, ötekininki Nobi'nin veri klasöründedir. Bağladıktan sonra yeniden
  başlat. Hermes bir eklentiyi yarım dakika bekler, sonra çağrıyı reddeder; bu yüzden ada 20 saniye sorar,
  gerisini Hermes'in kendi penceresine bırakır.
- **Cline:** küçük bir eklenti, `~/.cline/plugins/nobi.js` (ya da `$CLINE_DIR` içinde). Bağladıktan sonra yeniden
  başlat. Cline bir eklentiye üç saniye verir, bu da senin cevabına yetmez: kurallarının reddettiği reddedilir,
  Cline'ın sorduğunu kendi penceresi sorar. İşi komut satırından verilmişse ya da *Auto-approve all* açıksa hiçbir
  şey sormaz.
- **MiniMax Code ve Deep Agents Code:** `~/.minimax/hooks.json` (ya da `$MINIMAX_DATA_DIR` içinde) ve
  `~/.deepagents/hooks.json`. MiniMax Code'un hook'ları dosyada açılana kadar kapalıdır; bu yüzden farkta o satır
  da vardır. Bir hook'a on saniye verir, bu da senin cevabına yetmez.
- **Grok Build CLI:** xAI'ın `grok` programı. Nobi kendi dosyasını yazar: `~/.grok/hooks/nobi.json` (ya da
  `$GROK_HOME` içinde). Grok, Claude Code'un `settings.json` dosyasındaki hook'ları da kendiliğinden çalıştırır:
  yalnız Claude Code bağlıyken de oturumları Grok adıyla görünür, ikisi birden bağlıyken hiçbir şey iki kez
  gelmez.
- **CodeBuddy Code, Command Code, Qoder, Factory Droid ve Auggie:** kendi `settings.json` dosyaları; `~/.codebuddy`
  (ya da `$CODEBUDDY_CONFIG_DIR`), `~/.commandcode`, `~/.qoder`, `~/.factory` ve `~/.augment` içinde.
- **ZCode:** `~/.zcode/cli/config.json`. Hook'ları o dosyada biri açana kadar kapalıdır; bu yüzden farkta o satır da
  vardır, son hook'la birlikte o da gider.
- **Kimi Code ve Mistral Vibe:** `~/.kimi-code/config.toml` (ya da `$KIMI_CODE_HOME` içinde) ve
  `~/.vibe/hooks.toml` (ya da `$VIBE_HOME` içinde). Nobi `[[hooks]]` tablolarını sona ekler, dosyanın gerisine
  dokunmaz.
- **Goose:** Nobi'nin kendi eklenti klasörü, `~/.agents/plugins/nobi`. Goose kurulduğu hâliyle hiçbir şey sormaz
  (`GOOSE_MODE` `auto`'dur); YÜKSEK ve KRİTİK çağrılarını sana getiren frendir.
- **Kiro ve Devin CLI:** `~/.kiro/hooks` içinde Nobi'nin bir dosyası (CLI'da 3.4'ten, düzenleyicide 1.4.236'dan
  itibaren) ve `~/.config/devin/config.json` ya da `%APPDATA%\devin\config.json`. Devin Desktop da bilgisayarında
  çalışan Devin için aynı hook'ları çalıştırır. Devin de Claude Code'un `settings.json` dosyasındaki hook'ları
  kendiliğinden çalıştırır ve Devin olarak görünür.
- **Crush, Junie ve Trae:** `~/.config/crush/crush.json` (ya da `$XDG_CONFIG_HOME` altında), `~/.junie/config.json`
  ve `~/.trae/hooks.json`; Çin sürümünün klasörü varsa `~/.trae-cn/hooks.json`. Trae de Claude Code'un
  `settings.json` dosyasındaki hook'ları çalıştırır ve Trae olarak görünür.
- **Antigravity ve Amp:** Nobi, Antigravity'nin `~/.gemini/config/hooks.json` dosyasına `nobi` adlı bir girdi,
  Amp için de `$XDG_CONFIG_HOME` ya da `~/.config` altına bir eklenti (`amp/plugins/nobi.ts`) yazar. Oturumun
  bittiğini bildirmezler; sessiz kalan her oturum gibi onların satırları da **Ayarlar → Ada → Duran oturumu
  listeden kaldır**'daki süre dolunca (değiştirmediysen 45 dakika) adadan çıkar.

Tabloda *belgelerine göre* yazanlar, bunun için bir hesap gerektiğinden, henüz çalışan bir kurulumla denenmedi:
orada bir olay eksik ya da farklı adla gelebilir.

Frenin adada beklettiği bir çağrıya 108 saniye içinde cevap vermezsen, onu tek söz etmeden yapacak olan ajanın
çağrısı reddedilir ve önce sana sorması söylenir; Qwen Code, CodeBuddy Code, Hermes, Qoder, Junie ve Trae ise kendi
penceresinde sorar. Nobi kapalıyken ya da duraklatılmışken hiçbir şey bekletilmez.

### Başka bir araç

Claude Code'un hook'larını almış, bunları bir JSON dosyasındaki `hooks` nesnesinde tutan bir araç ötekiler gibi
bağlanır: **Ayarlar → Ajanlar → Başka bir araç**, adada görünecek adı ve aracın ayar dosyası, ardından
**Bağla…** ve incelenmiş fark. Kartındaki **Ayrıntılar → Bağlantıyı kaldır…** Nobi'nin girdilerini geri çıkarır;
Nobi'yi kaldırmak da öyle.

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

Bir betiğin adaya bildirim bırakması ya da sana bir şey sorması için: [kendi betiklerinden bildirim ve
soru](kullanim.md#kendi-betiklerinden-bildirim-ve-soru).

### Başka bir makine ya da konteyner

SSH ile çalıştığın ve bu bilgisayardaki bir konteynerde duran ajanlar **Ayarlar → Ajanlar → Makineler**'den, aynı
incelenmiş farkla bağlanır. Orada x86-64 ya da ARM64 işlemcili bir Linux, burada da sana hiçbir şey sormadan içeri giren
bir `ssh prod` gerekir; konteyner için konteynerin çalışıyor, Docker'ın bu bilgisayarda olması yeter.
[Nasıl çalıştığı](kullanim.md#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar).

## 6. Çalıştığını deneme

1. Yeni bir Claude Code oturumu başlat. Ada kısa süreliğine "oturum başladı" der; fareyi ekranın üst
   ortasına götürüp adaya tıklayınca oturumunu bir satır olarak görürsün.
2. Claude'dan izin gerektiren bir şey iste, örneğin önceden izin vermediğin bir komutu çalıştırmasını.
3. Ada bir **onay kartıyla** açılır: tek satırda ne olacağı ve ne için olduğu, komutun tamamı, risk seviyesi
   ve gerekçeler.
4. **İzin ver**'e normal şekilde tıkla. YÜKSEK ve KRİTİK isteklerde butonu çubuk dolana kadar basılı
   tut (Linux'ta bunlar terminalde onaylanır: bkz. [Linux](#linux)). Yeni açılmış bir kart bir an
   tıklama kabul etmez; böylece kazara yapılan bir çift tıklama onu onaylayamaz.

İstersen **Ayarlar → Güvenlik → Risk motorunu dene** bölümüne bir komut yazıp nasıl puanlandığını hiçbir şey
çalıştırmadan görebilirsin. Aynı karttaki **Kendini dene** işi tersine çevirir: beş istek gelir, hangisini
çalıştıracağını sen söylersin.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/drill-day.webp"><img src="media/tr/drill.webp" width="49%" alt="Mor renkli, üstünde “Tatbikat, Hiçbir şey çalışmaz” yazan deneme: “İstediğin: Sepetten silmeyi dene”, localhost'a giden bir curl komutu ve iki düğme, Çalışsın ve Durdur"></picture>
</p>

Herhangi bir yapay zekâ ajanına göndereceğin mesaj için **Ayarlar → Mesaj Atölyesi**'ni açıp hedefi seç ve
taslağını incele. Onu [seçtiğin yapay zekâ](kullanim.md#maskota-sorma) düzeltir. Düzenlenmiş mesajı gözden
geçirip kopyalayabilirsin; hedef uygulamaya kendin yapıştırıp gönderirsin. Nobi diğer uygulamaların
mesajlarını otomatik okumaz ya da göndermez.

## 7. Önerilen ilk ayarlar

| Ayar | Nerede | Öneri |
| --- | --- | --- |
| Windows açılınca başlat | Ayarlar → Genel | Açık — Nobi kapalıyken sorular terminale düşer. |
| Fren | Ayarlar → Güvenlik | Claude Code kendisi karar verirken **YÜKSEK ve KRİTİK**, ona hiç sormamasını söylediğinde **Yalnız KRİTİK** (ikisi de varsayılan). Bkz. [Claude Code otomatik moddayken](kullanim.md#claude-code-otomatik-moddayken). |
| Otomatik izin | Ayarlar → Güvenlik | **Sadece DÜŞÜK** (varsayılan). YÜKSEK ve KRİTİK zaten asla otomatik onaylanmaz. |
| Yalnızca gerçek bir tıklama geçsin | Ayarlar → Güvenlik, *“İzin ver” düğmesi* | Açık (varsayılan). Dokunmatik ekran, dizüstü dokunmatik yüzeyi ya da erişilebilirlik aracı kullanıyorsan bkz. [sorun giderme](#onay-reddedildi-fiziksel-tıklama-değil). |
| Kurallar | Ayarlar → Kurallar | Şablonlardan başla: `npm test`'e izin ver, force push yasak, `.env` dosyalarını okumasın. |
| Paket denetimi | Ayarlar → Güvenlik | Sen açana kadar kapalı, çünkü bir paketi adıyla npm'e, PyPI'ye, crates.io'ya ve OSV'ye sorar. Ajanların bir şeyler kuruyorsa açmaya değer: kart o zaman paketin ne kadar yeni olduğunu, betik çalıştırıp çalıştırmadığını ve bilinen bir zararlı olup olmadığını söyler. |
| Telefondan onay | Ayarlar → Güvenlik | Sen bir telefon bağlayana kadar kapalı. Ajan çalışırken bilgisayarın başından kalkıyorsan işe yarar; [nasıl bağlanır](kullanim.md#telefondan-onay). |
| Silinen dosyalar | Ayarlar → Geçmiş | **7 gün** (varsayılan). Ajanların komutlarının sildikleri bu süre boyunca geri konabilir; [neleri kapsar](kullanim.md#ajanın-sildiğini-geri-alma). |
| Sorularını kim yanıtlasın | Ayarlar → Yapay zekâ | Kendi ChatGPT'n, Claude Code, Codex, Ollama ile bir model ya da kendi API anahtarın; balon da ilk sorunda sorar, sonra **+**'nın altında durur. [Nasıl](kullanim.md#maskota-sorma). |
| Kısayollar | Ayarlar → Kısayollar | Ctrl+Alt+N adayı açar, Ctrl+Alt+D karttaki isteği reddeder. |
| Eski bir Claude Code'un limitleri ve bağlamı | Ayarlar → Ajanlar | Sen açana kadar kapalı ve yalnızca 2.1.287'den önce gerekir: ondan sonra kendiliğinden gelirler. Claude Code'un durum satırından okur; kendi satırın yerinde kalır ([ayrıntısı](#5-claude-codea-bağlama)). |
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

## 8. Güncelleme

Nobi kendini tek tıkla günceller:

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

Yeni bir sürüm hook'ların ihtiyacını değiştirirse **Ayarlar → Ajanlar** hangi bağlantının yenilenmesi
gerektiğini söyler; farkı inceleyip orada güncelle.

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
2. `nobi.exe --remove-hooks` çalıştırır; bu da `~/.claude/settings.json`'dan ve bağladığın öteki ajanların
   ayarlarından ([hangi dosyalar](#diğer-ajanlar-isteğe-bağlı)) **yalnızca Nobi'ye ait** girdileri, her birinin
   yanına tarihli bir yedek aldıktan sonra (`settings.json.bak-…`, `hooks.json.bak-…`) siler; yalnızca Nobi'nin
   olan dosyaları da (bir `nobi.json`, bir eklenti) kaldırır. Bu dosyalarda başka hiçbir şey
   değişmez. Onlara ekranda fark göstermeden yapılan tek yazma budur. Claude Code'un yüklediği eklenti de
   gider; açık bir oturum varsa, yanındaki relay kapanana kadar birkaç saniye sürebilir;
3. uygulamayı, relay'i, kayıt dosyasını, **Windows açılınca başlat** girdilerini, konuşmak için indirdiği
   Codex'i ve [ChatGPT Web köprüsünü](../integrations/chatgpt-web/README.tr.md) kurduysan onun Chrome ve
   Edge'deki kaydını siler.

Hook'lar kaldırılamazsa (örneğin salt okunur ya da kilitli bir dosya yüzünden) kaldırıcı relay'i ve
kayıt dosyasını yerinde bırakır; böylece ajanların çalışmaya devam eder. Hangi girdileri elle sileceğini de
gösterir; neyin ters gittiğini kayıt dosyası söyler.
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
kaldır** ve **Ayarlar → Kartlar → Gün**'deki **Kaldır** ile sil,
**Ayarlar → Ajanlar**'daki bakiyeleri de kapat.

Her değişikliği incelemek istersen önce bağlantıları **Ayarlar → Ajanlar**'da, her ajanın kartındaki
**Ayrıntılar → Bağlantıyı kaldır…** ile kaldır.

Kaldırıcı [öteki makineleri ve konteynerleri](kullanim.md#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar) aramaz.
Nobi'yi oradan önce, **Ayarlar → Ajanlar → Makineler**'deki **Kaldır** ile çıkar. Kalan bir şey zarar vermez: oradaki
relay kimseyi bulamaz ve hemen çıkar. Elle yaparsan, o ajanın ayarlarındaki `nobi-hook` geçen satırları, ardından
`~/.local/share/nobi/far` klasörünü sil.

ChatGPT Web köprüsünü kurduysan eklentisini de `chrome://extensions` ya da `edge://extensions`
sayfasından kaldır. [Nobi'nin MCP sunucusunu](kullanim.md#kendi-betiklerinden-bildirim-ve-soru) verdiğin bir
ajanda kaydı sen oradan çıkarana kadar kalır: `claude mcp remove --scope user nobi`, `codex mcp remove nobi`.

## 10. Dosyalar nerede?

| Ne | Nerede |
| --- | --- |
| Uygulama | `%LOCALAPPDATA%\Nobi\` |
| Relay | `%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe`; betiklerin için aynısı `nobi.exe` adıyla |
| Claude Code'un yüklediği eklenti, bekleyen oturuma mesaj için | `%LOCALAPPDATA%\Nobi\claude-mod` |
| Ayarlar | `%APPDATA%\Nobi\settings.json` (içe aktarmadan ya da sıfırlamadan önce alınan kopyalar: `settings.bak-*.json`) |
| Gün kartının notları ve hatırlatmaları, çalışan sayaçlar | `%APPDATA%\Nobi\agenda.json`, `%LOCALAPPDATA%\Nobi\timers.json` |
| Maskotun senin hakkında bildikleri | `%APPDATA%\Nobi\me.json` |
| Adanın rafındaki dosyaların yerleri | `%LOCALAPPDATA%\Nobi\shelf.json` |
| Nobi'nin ajanlar için açtığı worktree'ler ve bir ajan için yapıştırdıkların, bir gün | `%LOCALAPPDATA%\Nobi\worktrees.json`, `launch` |
| Sonra ya da düzenli olarak başlayacak ajanlar | `%LOCALAPPDATA%\Nobi\planned.json` |
| Öteki makinelerin ve konteynerlerin (orada: relay `~/.local/share/nobi/far` içinde, yedekler ajanların dosyalarının yanında) | `%LOCALAPPDATA%\Nobi\far.json` |
| Öteki takvimlerin ve her birinin son kopyası | `%APPDATA%\Nobi\calendars.json`, `%APPDATA%\Nobi\calendars` |
| Video penceresinin durduğu yer | `%LOCALAPPDATA%\Nobi\cinema.json` |
| Diskinde ne kadar yer olduğu, 30 gün boyunca günde bir sayı | `%LOCALAPPDATA%\Nobi\machine.json` |
| ChatGPT'de kimin oturum açtığı (erişimin kendisi Windows Kimlik Bilgisi Yöneticisi'nde) | `%APPDATA%\Nobi\chatgpt.json` |
| Kendi seslerin | `%APPDATA%\Nobi\sounds` |
| Geçmiş | `%LOCALAPPDATA%\Nobi\audit.jsonl` (+ `audit.1.jsonl`) |
| Ajanların sildikleri, geri alınabilsin diye | `%LOCALAPPDATA%\Nobi\undo` |
| Nobi'nin konuşmak için indirdiği Codex ve oturumu | `%LOCALAPPDATA%\Nobi\codex` |
| Bir Codex'in Nobi için çalışırken yazdıkları, kapanana kadar | `%LOCALAPPDATA%\Nobi\codex-notes` |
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
| Öteki ajanlarınki | [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) altında adı geçen dosyalar |

**Ayarlar → Hakkında** sayfasındaki butonlar bu dosyaları Dosya Gezgini'nde gösterir.

**Kendi seslerin.** Sesler klasöründeki bir dosya, adını taşıdığı sesin yerine çalar: örneğin `finish.wav`.
Adlar: `approval`, `danger`, `finish`, `error`, `focus`, `timer`, `reminder`, `knock`, `hoot`, `allow`, `deny`,
`peek`, `open`, `close`, `blip`, `tick`, `poke`, `dizzy` ve `talk`. 1 MB'ı geçmeyen wav, mp3, m4a, ogg ve flac olur ve ilk on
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

### Hiçbir ajan Nobi'ye ulaşamıyor

Nobi pipe'ını ya da soketini açamazsa ada ve **Ayarlar → Genel** bunu nedeniyle birlikte söyler:

- *Yerinde başka bir Nobi ya da başka bir program var:* öbürünü kapat. Aynı bilgisayarda başka
  bir oturumunda çalışıyor olabilir.
- *… sana ait bir klasör değil* (macOS ve Linux): yerine sana ait gerçek bir klasör koy. Nobi orada
  bağlantı kabul etmez: arkasındaki klasör başkasının olabilir.
- *… açılamıyor:* ardından gelen, sistemin kendi açıklaması.

Nobi birkaç saniyede bir yeniden dener; ileti kendiliğinden gider.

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

**Yönetici olarak açılmış bir terminalde** (Windows): penceresi önde dururken Windows, fare basışlarını başka hiçbir
programa bildirmez; adanın üstündekileri bile. Nobi bunu fark eder, kendisi öne gelir ve *"Bir kez daha basılı
tut"* der. O basış geçerlidir; bekleyen istek kalmayınca terminalin yeniden öne gelir.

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
tuşlar dolu; örneğin `Ctrl+Alt+D` XFCE'de masaüstünü gösterir. Farklı bir kombinasyon seç. İstek kartı bir kısayolu
yalnız Nobi onu alabildiyse yazar.

### Ses ya da bildirim gelmiyor

Rahatsız etme, sessiz saatler ya da tam ekran sessizliği açık olabilir (adanın başlığında yazar). Başlangıcı
ve bitişi aynı olan sessiz saatler hiç uygulanmaz. Tam önünde duran pencerede biten bir tur ses çıkarmaz, odak
sayacı işlerken biten işler de (**Ayarlar → Bildirimler** ikisini de kapatır). Windows'un **Odaklanma /
Rahatsız etmeyin** modu da Nobi bildirimlerini gizler. Varsayılan ayarlarla Nobi bildirimi yalnızca ada açık
değilken gönderir (**Ayarlar → Bildirimler**).

**Nasıl haber versin**, aynı sayfada, sana kalmış: kısa tonlarla, maskotun kendi sesiyle ya da sözle; sözü
bilgisayarının sesi söyler.

### Ada yanlış ekranda ya da bir şeyin üstünü kapatıyor

Onu durması gereken yere sürükle ya da **Ayarlar → Ada → Konum**'daki küçük ekranda sekiz yerden birini seç;
**Ekran** da hangi ekranda duracağını söyler: ana ekranda, imlecin olduğunda ya da koyduğunda. [Programların
önünden nasıl çekileceği](kullanim.md#ada-nerede-durur) de orada, tek bir program ya da hepsi için ayarlanır.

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

Demek ki turu bitmişti ve mesajı içeri alan olmadı. Onu, Nobi'nin öne getirdiği pencereye yapıştır. Claude
Code'da neyin işe yarayacağını kutunun altındaki satır söyler: bağlantı daha eski bir Nobi'den kalmaysa
**Yenile**; oturum ondan önce açılmışsa içine `/reload-plugins` yaz ya da onu yeniden başlat. Böyle bir satır
yoksa mesaj panoda kalır: Claude Code 2.1.287'den eskiyse, kurumun eklentilere izin vermiyorsa, mesaj `/` ile
başlıyorsa ya da Claude Code'u Esc ile durdurduysan ve kutusunda bir şey yazılıysa. tmux'ta ve
`kitty.conf`'unda `allow_remote_control yes` ile bir `listen_on` adresi olan kitty'de Nobi mesajı o zaman bile
kendisi yazar, yeter ki kutu ekranda ve boş olsun: yanlış yere yazmaktansa hiç yazmamayı yeğler. Codex onu,
sürümünde varsa, kendi `codex queue` komutuyla alır. Öteki ajanlara çalışmadıkları sırada yazılamaz.

Bu, ajan çalışırken oluyorsa hook'ları yerinde değildir: **Ayarlar → Ajanlar**'a bak ve oturumu yeniden
başlat. Nobi açıldığından beri sesi çıkmamış bir ajana bir sonraki adımından itibaren yazabilirsin.

### Bir makine ya da konteyner bağlanmıyor

Nedeni **Ayarlar → Ajanlar → Makineler**'deki satırında yazar. Nobi'nin ilk yaptığı, bir terminalde `ssh prod true`
yazmaktan farksızdır (`prod` yerine makinenin adı): bunun bir şey sormadan ve hatasız bitmesi gerekir.

| Yazan | Anlamı ve ne yapılacağı |
| --- | --- |
| **Ulaşılamıyor** | O adla cevap veren yok: makine ya da VPN'in kapalı. Nobi giderek seyrekleşerek aramayı sürdürür, sayfayı açtığında ise hemen arar. |
| **Kimliği tanınmıyor** | ssh'ın oraya hiç bağlanmamış. **Terminalde aç** ile sorar; evet demeden önce parmak izini karşılaştır. |
| **Kimliği değişmiş** | Hep gösterdiğinden başka bir anahtar gösteriyor. Ya yeniden kuruldu ya da yerine başkası cevap veriyor. Eski anahtarı `ssh-keygen -R` ile silmeden önce hangisi olduğunu öğren. |
| **Giriş reddedildi** | Anahtarlarından hiçbirini kabul etmiyor. Nobi senin yerine parola ya da kod yazamaz: anahtarını oraya koy, parolalı bir anahtarı da ajanına ekle (`ssh-add`). `ControlMaster`'ının açık tuttuğu bir bağlantı varsa Nobi onu da kullanır. |
| **Yanıt yok** | İçeri alınıyorsun ama ses gelmiyor: anahtarın dokunmanı bekliyor ya da oradaki kabuk başka bir şey başlatıyor. |
| **ssh ayarı hatalı** | ssh kendi ayarlarını anlamıyor. `ssh prod` hangi satır olduğunu söyler. |
| **Relay yok** | Nobi'de o işlemci için relay yok ya da oradaki ev klasöründen program başlatılamıyor. |
| **Relay eski** | Onu daha eski bir Nobi koymuş. **Relay'i güncelle** yenisini yerine koyar. |
| **Başka bir Nobi'de** | O zamandan beri başka bir bilgisayarın onu aramış. Burada kapatıp açarsan geri gelir. |
| **Kendi Nobi'si var** | Orada bir Nobi çalışıyor ve ajanlarını kendisi gösteriyor. |
| **Çok yoğun** | Ajanların gönderdiğinden çok fazlasını, çok uzun süre gönderdi; Nobi hattı kapattı. Yeniden aramak için kapatıp aç. |
| **Çalışmıyor**, **Docker yok** | Konteyner durmuş ya da bu bilgisayarda cevap veren bir Docker yok. |
| **Linux değil** | O sistem için henüz relay yok. |

"O dosya bu bilgisayarın dosyası", ajanının ayar klasörünü bu bilgisayardan alan bir konteynerde çıkar. Orada
bağlansaydı, buradaki ajanların da yalnızca konteynerde olan bir relay'i arardı.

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
Sen yazarken, balonu açıkken, sessiz saatlerde ve ekranın kenarında saklanırken gezinmez. İki dakika sakin
geçince uyuklar.

Sistemin hareketi azaltacak biçimde ayarlıysa (Windows'ta **Animasyon efektleri** kapalıysa) kıpırdamaz, **Ne
kadar hareketli** de *Sakin*'i gösterir. Orada *Normal* ya da *Hareketli*'yi seçersen yine de gezinir, uçar,
takla atar; *Sakin* yeniden sisteme uyar.

### Maskot hiç günaydın demiyor

Dört saat dokunulmayan klavyeye ya da fareye sabah beşle öğlen arasında ilk dokunuşunda söyler, o da günde bir
şey varsa: bir not, bir etkinlik, anılmaya değer bir hava ya da gece biten bir ajan. **Günaydın ve günün
özeti** açık olmalı (**Ayarlar → Maskot → Kendiliğinden söyledikleri**); söyleyeyim mi sorusunu iki kez
yanıtsız bırakırsan kapanır. İki sabah üst üste okumadan bırakırsan bir hafta susar. Wayland'de birinin
döndüğünü yalnızca GNOME bildirir; oradaki öteki masaüstlerinde maskot yalnızca bekleyen ajanı ve dışarı
çıkmadan önce havayı söyler.

### Maskot pencerenin üstünde durmuyor

Kendisinden biraz geniş bir başlık çubuğu, üstünde de boyu kadar boşluk ister: büyütülmüş bir pencerede,
ekranın üst kenarına çok yakın bir pencerede ve pencereyi kapatan düğmelerin üstünde durmaz. Yerinin önüne
başka bir pencere gelirse düşer. Sisteme uyup kıpırdamazken uçmadan konur ve kalkar. Nobi yeniden başlayınca
ekranda en son nerede durduysa oradadır.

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
2. Uygulamayı Uygulamalar'dan ya da Spotlight'tan aç. Sürümler Apple tarafından onaylanmadığı
   (notarize edilmediği) için macOS ilk seferde durdurur:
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

Baykuş menü çubuğunun hemen altında selam verir ve sana ilk isteği gösterir —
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
- **Medya kartı** Denetim Merkezi ne gösteriyorsa onu gösterir: bir şarkı, tarayıcıdaki bir video, bir
  podcast. Bunun için izin gerekmez. macOS'ta sözü geçen tek bir oynatıcı vardır; iki tarayıcıdan yalnızca son
  çalan görünür. Spotify ile Müzik açıkken onun yanında durur; ilk seferde macOS, Nobi'nin o uygulamayı
  yönetip yönetemeyeceğini sorar (**Sistem Ayarları → Gizlilik ve Güvenlik → Otomasyon**). Kapalı bir oynatıcı
  asla başlatılmaz. Bir macOS yanıt vermezse kartta yalnızca Spotify ile Müzik olur.
- **Ekranıma bak** için ayrı bir izin gerekir. macOS onu ilk seferinde sorar (**Sistem Ayarları → Gizlilik ve
  Güvenlik → Ekran ve Sistem Sesi Kaydı**), ardından Nobi'nin yeniden açılmasını ister. Nobi bir Apple
  sertifikasıyla imzalanmadığı için macOS her güncellemeyi başka bir program sayar: anahtar hâlâ açık görünür
  ama izin geçmez. Nobi'yi listeden **−** ile çıkar ve yeniden ekle.
- **Bilgisayarının kendi düğmeleri** Sistem kartında hiçbir izin istemez. Kilit, yerleşik ekranın parlaklığı
  ve koyu ya da açık görünüm için macOS'ta yalnızca Apple'ın kendi işlevleri var; yeni bir sürüm bunları
  kaldırabilir. O zaman yalnızca o düğme kaybolur.
- **Wi-Fi'nin adını** macOS yalnızca nerede olduğunu bilmesine izin verdiğin programlara söyler. Nobi bunu
  istemez: Wi-Fi'da olduğunu söyler, adını söylemez.
- **Tıklama koruması**, onay tıklamasının gerçek bir fareden ya da trackpad'den geldiğini
  denetler: macOS her fare olayına onu kimin ürettiğini yazar. Bir program ancak ona Erişilebilirlik
  izni verdiysen (**Sistem Ayarları → Gizlilik ve Güvenlik → Erişilebilirlik**) tıklama taklit
  edebilir; o listeyi kısa tut.
- **Oturum açınca başlat**, Nobi için bir LaunchAgent ekler.

### Güncelleme

Bunu **Ayarlar → Hakkında**'daki [tek tık](#8-güncelleme) yapar; Nobi'nin Uygulamalar'da olması gerekir
(disk görüntüsünden çalışırken olmaz). Elle yapmak için: yeni disk görüntüsünü indirip doğrula, Nobi'den
menü çubuğundan çık, yeni uygulamayı Uygulamalar'a sürükle ve **Değiştir**'i seç. **Yine de Aç**'ı bir kez
daha onaylaman gerekebilir. Ayarların, notların, geçmişin ve hook'ların korunur.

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
   Nobi bunu KRİTİK sayar — burada çalıştıran sensin.) Ayarlar'da `nobi` komutunu kurduysan bağlantısı da gider.
   Her değişikliği incelemek istersen **Ayarlar → Ajanlar**'da her ajanın kartındaki **Ayrıntılar → Bağlantıyı
   kaldır…**'ı kullan.
2. **Oturum açınca başlat** açıksa **Ayarlar → Genel**'den kapat.
3. Nobi'den menü çubuğundan çık ve uygulamayı Uygulamalar'dan Çöp Sepeti'ne taşı.
4. Verinin de gitmesini istiyorsan `~/Library/Application Support/Nobi` klasörünü de sil; içindeki `undo`,
   Nobi'nin hâlâ sakladığı silinmiş dosyaları (en çok 1 GB), `codex` ise konuşmak için indirdiysen o programı
   (300 MB kadar) tutar ve Nobi gidince onları temizleyen olmaz. Kaydettiğin API anahtarları, ChatGPT
   oturumun, telefonunun botuna ait anahtar ve takvimlerinin adresleri, önce **Ayarlar → Yapay zekâ**'daki
   **Kaldır** ve **Çıkış yap**, **Ayarlar → Güvenlik**'teki **Bağlantıyı kaldır** ve **Ayarlar → Kartlar →
   Gün**'deki **Kaldır** ile silmedikçe,
   bakiyelerin anahtarları da **Ayarlar → Ajanlar**'dan kapatmadıkça anahtar zincirinde (`Nobi`) kalır.

### Dosyalar nerede?

| Ne | Nerede |
| --- | --- |
| Uygulama | `/Applications/Nobi.app` |
| Ayarlar | `~/Library/Application Support/Nobi/settings.json` (içe aktarmadan ya da sıfırlamadan önce alınan kopyalar: `settings.bak-*.json`) |
| Gün kartının notları ve hatırlatmaları, çalışan sayaçlar | `~/Library/Application Support/Nobi/agenda.json` ve `timers.json` |
| Maskotun senin hakkında bildikleri | aynı klasörde `me.json` |
| Adanın rafındaki dosyaların yerleri | aynı klasörde `shelf.json` |
| Nobi'nin ajanlar için açtığı worktree'ler ve bir ajan için yapıştırdıkların, bir gün | aynı klasörde `worktrees.json` ve `launch` |
| Sonra ya da düzenli olarak başlayacak ajanlar | aynı klasörde `planned.json` |
| Öteki makinelerin ve konteynerlerin | aynı klasörde `far.json` |
| Öteki takvimlerin ve her birinin son kopyası | aynı klasörde `calendars.json` ve `calendars` |
| Video penceresinin durduğu yer | aynı klasörde `cinema.json` |
| Diskinde ne kadar yer olduğu, 30 gün boyunca günde bir sayı | aynı klasörde `machine.json` |
| Nobi'nin macOS'a ne çaldığını sorduğu parça ve bu macOS'un yanıt verip vermediği | aynı klasörde `mediaremote` ve `mediaremote.json` |
| ChatGPT'de kimin oturum açtığı (erişimin kendisi anahtar zincirinde) | `~/Library/Application Support/Nobi/chatgpt.json` |
| Kendi seslerin | `~/Library/Application Support/Nobi/sounds` |
| Geçmiş | `~/Library/Application Support/Nobi/audit.jsonl` (+ `audit.1.jsonl`) |
| Ajanların sildikleri, geri alınabilsin diye | `~/Library/Application Support/Nobi/undo` |
| Nobi'nin konuşmak için indirdiği Codex ve oturumu | `~/Library/Application Support/Nobi/codex` |
| Bir Codex'in Nobi için çalışırken yazdıkları, kapanana kadar | `~/Library/Application Support/Nobi/codex-notes` |
| İzin verdiğin hâliyle MCP sunucuları | `~/Library/Application Support/Nobi/mcp-servers.json` |
| Sorun yok dediğin metinlerin, emir okumuş oturumların, istemediğin kuralların ve her projenin kendiliğinden çalıştırdıklarının parmak izleri | aynı klasörde `fine-texts.json`, `wary-sessions.json`, `unwanted-rules.json` ve `self-starts.json` |
| Nobi'nin yeni sürüme en son ne zaman baktığı ve en son ne zaman kazayla kapandığı | aynı klasörde `update.json` ve `accident.txt` |
| Kayıt (log) | `~/Library/Application Support/Nobi/nobi.log` |
| Relay | `~/Library/Application Support/Nobi/bin/nobi-hook`; betiklerin için yanındaki `nobi` |
| Ayarlar'da kurduysan `nobi` komutu | `~/.local/bin/nobi` ya da `/usr/local/bin/nobi`, ona bir bağlantı |
| Claude Code'un yüklediği eklenti, bekleyen oturuma mesaj için | `~/Library/Application Support/Nobi/claude-mod` |
| Relay soketi | `~/Library/Application Support/Nobi/nobi.sock` |
| Claude Code hook'ları | `~/.claude/settings.json` (yedekler: `settings.json.bak-*`) |
| Codex ve Cursor hook'ları | `$CODEX_HOME/hooks.json` ya da `~/.codex/hooks.json`; `~/.cursor/hooks.json` (yedekler: `hooks.json.bak-*`) |
| Gemini CLI hook'ları | `$GEMINI_CLI_HOME/.gemini/settings.json` ya da `~/.gemini/settings.json` (yedekler: `settings.json.bak-*`) |
| Qwen Code hook'ları | `$QWEN_HOME/settings.json` ya da `~/.qwen/settings.json` (yedekler: `settings.json.bak-*`) |
| Öteki ajanlarınki | [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) altında adı geçen dosyalar |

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

Komutu indirdiğin klasörde, kendi indirdiğin sürümün adıyla çalıştır; baştaki `./`, `apt`'ye bunun bir dosya olduğunu
söyler. Nobi'ye gerekenleri kendisi kurar. Sonunda indirmenin “unsandboxed as root” yapıldığını yazabilir: bu,
dosyanın durduğu yerle ilgilidir, Nobi kurulmuştur ve programlarının arasında **Nobi** adıyla durur. Yeni bir sürüm de
aynı yoldan, bunun üstüne kurulur.

Ya da AppImage'ı çalıştırılabilir yapıp aç:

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
- **YÜKSEK ve KRİTİK terminalde onaylanır.** X11, senin hesabınla çalışan her programın gerçek fare üzerinden
  tıklamasına izin verir ve böyle bir tıklamayı seninkinden ayıran hiçbir şey yoktur; bu yüzden ada Linux'ta
  YÜKSEK ya da KRİTİK bir isteği asla onaylamaz. Kartında İzin ver'in yerinde **Terminalde yanıtla** (Cursor
  isteğinde **Cursor'da yanıtla**) durur, nedenini ipucu söyler. DÜŞÜK ve ORTA istekler her yerde olduğu gibi
  adada onaylanır.
- **Tıklama koruması** XInput2 ham olaylarını okur ve her basışta arkasındaki aygıtı X sunucusuna
  sorar: XTEST aygıtından gelen tıklamalar — `xdotool` gibi araçların kullandığı, bir programın
  sonradan eklediği dahil — reddedilir. Gerçek fare aygıtı üzerinden basan bir programı
  yakalayamaz; bu yüzden burada yalnızca DÜŞÜK ve ORTA onayları korur.
- **Pencereye git**, pencere yöneticisinden oturumun süreç zincirine ait pencereyi öne getirmesini
  ister. tmux'ta, WezTerm'de ve kitty'de (uzaktan kumandası açıksa) önce oturumun kendi bölmesini açar.
- **Medya kartı** MPRIS destekleyen her oynatıcıyla çalışır: Spotify, VLC, Firefox, Chromium, MPRIS eklentili
  mpv. Yalnızca zaten çalışan bir oynatıcıyla konuşur; hiçbirini kendisi başlatmaz. Oynatıcının gösterip de
  yapmadığı bir düğme, sen o oynatıcıyı yeniden açana kadar kaybolur. Bir oynatıcının sesini kapağının
  üstündeki tekerlekle açıp kısmak için `pactl` gerekir (`pulseaudio-utils` paketi).
- **Video izlemek** için WebKitGTK ile gelmeyen iki paket gerekir: `gstreamer1.0-libav` ve
  `gstreamer1.0-plugins-bad` (Debian, Ubuntu; `.deb` ikisini de önerir), `gstreamer1-plugin-libav` ve
  `gstreamer1-plugins-bad-free` (Fedora), `gst-libav` ve `gst-plugins-bad` (Arch) ya da
  `gstreamer-plugins-libav` ve `gstreamer-plugins-bad` (openSUSE). Biri eksikse pencere adlarını söyler.
  AppImage YouTube'u içinde taşıdıklarıyla oynatır; Vimeo ve Twitch için çözücüsü yoktur, onlarda tarayıcıyı
  önerir.
- **Bilgisayarının kendi düğmeleri** Sistem kartında, masaüstünün sunduğu kadardır. Ses düzeyi, hoparlör ve
  mikrofonlar için PipeWire ya da PulseAudio ile `pactl` gerekir (`pulseaudio-utils` paketi, Arch'ta
  `libpulse`); yalnız WirePlumber'ın `wpctl`'i varsa hoparlör seçilemez. Koyu ve açık görünüm GNOME'da, KDE
  Plasma'da ve aynı ayarı kullanan masaüstlerinde; ekran görüntüsü GNOME, KDE, Xfce, MATE, Cinnamon ve
  LXQt'te; parlaklık dizüstünün kendi ekranında çalışır. Masaüstünün sunmadığının düğmesi yoktur.
- **Yavaşlatan programlar.** Wayland'de Nobi, Wayland'le çizen programların pencerelerini göremez: böyle bir
  programın adı yazar, **Göster** ve **Kapat** düğmesi olmaz. Wi-Fi'nin adı NetworkManager'dan gelir.
- **Sesle yazma yok.** Linux'ta sistemin kendi diktesi yok, web görünümü de ses kaydedemiyor: Nobi'nin
  kutularında mikrofon, **Ayarlar → Konuşma**'da da bunun kartı bulunmaz.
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
  bir komut); bu her yerde çalışır: `nobi toggle` adayı açar ve küçültür, `nobi launch` onu ajan başlatmaya
  açar, `nobi deny` karttaki isteği reddeder, `nobi stop` çalışan ajanları durdurur, `nobi assistant` maskotun
  balonunu açar, `nobi look` onu ekranının resmiyle açar, `nobi mascot` masaüstü maskotunu çağırır ya da
  gönderir. (AppImage kullanıyorsan `nobi` yerine onun yolunu yaz.) Hiçbir komut bir isteğe izin vermez: onu
  her program çalıştırabilirdi.
- **Pencereye git**, doğrudan Wayland'de çalışan terminalleri ve editörleri (GNOME Terminal,
  Konsole ve daha birçoğu) bulamaz; onun yerine oturumun klasörünü açar. tmux'ta, WezTerm'de ve kitty'de
  terminale kendin geçtiğinde yine oturumun bölmesini açık bulursun.
- **Tam ekranda sessizlik**, tam ekrandaki yerel Wayland uygulamalarını fark etmez; maskot da onlar varken
  ekranda kalır. Sunumda Rahatsız etme'yi aç ve maskotu bir süreliğine gizle. Senin yazdığını da, masaüstü X11
  programlarına ne kadarını söylüyorsa o kadar bilir.
- **Ada** orada sürüklenemez: yerini sağ tık menüsünden ya da **Ayarlar → Ada → Konum**'dan seç. Yalnızca X11
  programlarının pencerelerine yer açar, çünkü başkasını görmez; ötekilerin üstünde olduğu gibi kalır,
  görmediği bir program için [verdiğin kural](kullanim.md#ada-nerede-durur) da işlemez. Fare gizli adanın
  yerine vardığı anda yapılan bir tıklama yine adaya gider.
- **Maskot** pencerelere oturamaz: böyle bir oturumda hiçbir programa ötekilerin pencerelerinin nerede olduğu
  söylenmez. Her yerdeki gibi gezinir, uçar, fırlatılır; ekranın zeminine düşer.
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

Bunu **Ayarlar → Hakkında**'daki [tek tık](#8-güncelleme) yapar, hem `.deb` hem AppImage
için: `.deb`'de sistemin parolanı sorar, AppImage olduğu yerde değiştirilir. Elle yapmak için: yeni
dosyaları indirip yukarıdaki gibi doğrula. Nobi'den tepsiden çık, sonra yeni `.deb`'i
`sudo apt install ./Nobi-x.y.z-linux-amd64.deb` ile kur ya da AppImage'ı değiştir. **Oturum açınca
başlat** açıksa ve yeni AppImage'ın dosya adı farklıysa yenisini bir kez elle aç: Nobi oturum açılış
kaydını başlatıldığı AppImage'a yönlendirir. Kaydın `Exec=` satırında yalnızca bu yol değişir; onun
çevresine senin eklediklerin (`env …`, `--minimized`) kalır, oraya kendi yazdığın bir sarmalayıcı betik
koyduysan ona dokunulmaz. Ayarlar, notlar, geçmiş ve hook'lar korunur.

### Kaldırma

`sudo apt remove nobi`, onu çalıştıranın hook'larını da paketle birlikte kaldırır: root olarak değil, senin
adına; güncelleme onlara dokunmaz. AppImage kullanıyorsan, bilgisayarda başka kullanıcılar varsa, paketi root
kaldırıyorsa ya da bir ajanın ayarları senin seçtiğin bir yerdeyse (`CLAUDE_CONFIG_DIR`) bunu önce kendin yap. Relay
veri klasöründe durduğu sürece unutulan bir hook zarar vermez: susar, Cursor da her komuttan önce sana sorar. Relay
silinince ise Claude Code her adımda hook hatası bildirir, Cursor her kabuk ve MCP komutunu engeller.

1. Hook'ları kaldır (elle yalnızca bu durumlarda):

   ```sh
   nobi --remove-hooks                                # .deb
   ./Nobi-x.y.z-linux-amd64.AppImage --remove-hooks   # AppImage
   ```

   Bu, bağladığın her ajanın dosyasından (bkz. [Kaldırma](#9-kaldırma)) yalnızca Nobi'nin kendi
   girdilerini, her birinin yanına tarihli bir yedek bırakarak siler ve fark göstermez: her dosya için bir
   satır yazar, temizleyemediği bir dosya olursa da 1 koduyla çıkar. (Bir ajan onu çalıştırmak isterse
   Nobi bunu KRİTİK sayar — burada çalıştıran sensin.) Ayarlar'da `nobi` komutunu kurduysan bağlantısı da gider.
   Her değişikliği incelemek istersen **Ayarlar → Ajanlar**'da her ajanın kartındaki **Ayrıntılar → Bağlantıyı
   kaldır…**'ı kullan.
2. **Oturum açınca başlat** açıksa **Ayarlar → Genel**'den kapat
   (`~/.config/autostart/Nobi.desktop` dosyasıdır).
3. Nobi'den tepsiden çık, sonra `sudo apt remove nobi` çalıştır ya da AppImage'ı sil.
4. Hiç iz kalmasın istiyorsan `~/.config/nobi`, `~/.local/share/nobi`, `~/.local/state/nobi` ve
   `~/.local/share/io.github.tahap0l.nobi` (pencerenin WebView verisi ve önbelleği) klasörlerini de sil.
   Nobi'nin hâlâ sakladığı silinmiş dosyalar `~/.local/share/nobi/undo` içindedir (en çok 1 GB) ve Nobi
   gidince onları temizleyen olmaz. Kaydettiğin API anahtarları, ChatGPT oturumun, telefonunun botuna ait
   anahtar ve takvimlerinin adresleri, önce **Ayarlar → Yapay zekâ**'daki **Kaldır** ve **Çıkış yap**,
   **Ayarlar → Güvenlik**'teki **Bağlantıyı kaldır** ve **Ayarlar → Kartlar → Gün**'deki **Kaldır** ile silmedikçe,
   bakiyelerin anahtarları da **Ayarlar → Ajanlar**'dan kapatmadıkça Secret Service'te (`Nobi`) kalır.

### Dosyalar nerede?

| | |
| --- | --- |
| Ayarlar (ve içe aktarmadan ya da sıfırlamadan önce alınan kopyaları: `settings.bak-*.json`), gün kartının notları (`agenda.json`), maskotun senin hakkında bildikleri (`me.json`), öteki takvimlerin ve her birinin son kopyası (`calendars.json`, `calendars`), ChatGPT'de kimin oturum açtığı (`chatgpt.json`) ve kendi seslerin (`sounds`) | `~/.config/nobi` (tanımlıysa `$XDG_CONFIG_HOME/nobi`) |
| Geçmiş, günlük, relay, Claude Code'un bekleyen oturuma mesaj için yüklediği eklenti (`claude-mod`), bir Codex'in Nobi için çalışırken yazdıkları (`codex-notes`, kapanana kadar), izin verdiğin hâliyle MCP sunucuları (`mcp-servers.json`), sorun yok dediğin metinlerin (`fine-texts.json`), emir okumuş oturumların (`wary-sessions.json`), istemediğin kuralların (`unwanted-rules.json`) ve her projenin kendiliğinden çalıştırdıklarının (`self-starts.json`) parmak izleri, Nobi'nin yeni sürüme en son ne zaman baktığı (`update.json`) ve en son ne zaman kazayla kapandığı (`accident.txt`), ajanların sildikleri, geri alınabilsin diye (`undo`), çalışan sayaçlar (`timers.json`), adanın rafındaki dosyaların yerleri (`shelf.json`), Nobi'nin ajanlar için açtığı worktree'ler (`worktrees.json`), bir ajan için yapıştırdıkların, bir gün (`launch`), sonra başlayacak ajanlar (`planned.json`), öteki makinelerin ve konteynerlerin (`far.json`), video penceresinin durduğu yer (`cinema.json`), diskinde ne kadar yer olduğu, günde bir sayı (`machine.json`) | `~/.local/share/nobi` (tanımlıysa `$XDG_DATA_HOME/nobi`) |
| Relay soketi | `~/.local/state/nobi/nobi.sock` (yedek olarak `/tmp/nobi-<uid>/`) |
| Pencerelerin WebView verisi ve önbelleği; adanın en son bildiği oturumlar ve plan limitleri de burada | `~/.local/share/io.github.tahap0l.nobi` |
| Oturum açınca başlat | `~/.config/autostart/Nobi.desktop` |
| Uygulama (`.deb`) | `/usr/bin/nobi` |
| Ayarlar'da kurduysan `nobi` komutu (AppImage) | `~/.local/bin/nobi`, `~/.local/share/nobi/bin/nobi` dosyasına bir bağlantı |
| Claude Code, Codex, Cursor, Gemini CLI ve Qwen Code hook'ları | `~/.claude/settings.json`, `$CODEX_HOME/hooks.json` ya da `~/.codex/hooks.json`, `~/.cursor/hooks.json`, `$GEMINI_CLI_HOME/.gemini/settings.json` ya da `~/.gemini/settings.json`, `$QWEN_HOME/settings.json` ya da `~/.qwen/settings.json` |
| Öteki ajanlarınki | [Diğer ajanlar](#diğer-ajanlar-isteğe-bağlı) altında adı geçen dosyalar |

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
  [Linux'ta neler farklı](#linuxta-neler-farklı)): **Terminalde yanıtla**'ya basıp orada karar ver
  ya da isteği reddet.
- **Onay reddedildi: fiziksel tıklama değil.** Uzak masaüstü araçları ve `xdotool` XTEST tıklamaları gönderir;
  koruma bunları reddeder. Gerçek fareyi kullan ya da **Ayarlar → Güvenlik → Yalnızca gerçek bir tıklama
  geçsin**'i kapat (yalnızca DÜŞÜK ve ORTA için). Fare düğmelerini yer değiştirdiysen (solak kullanım,
  `xmodmap` ya da `xinput` ile) koruma birincil tıklama işini gören düğmeyi izler.
- **Kayıt dosyası** `~/.local/share/nobi/nobi.log`.
