<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Nobi'nin baykuşu">

# Nobi

**Yapay zekâ ajanının ne çalıştırmak üzere olduğunu bil.**<br>
Nobi, Claude Code'un, Codex'in ve Cursor'un her izin isteğini okur, ne kadar riskli olduğunu ve<br>
nedenini söyler; tehlikeli hiçbir şeyi sensiz geçirmez.

[![Windows](https://img.shields.io/badge/Windows-setup.exe-0078D4?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-universal.dmg-333333?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-macos-universal.dmg)
[![Linux .deb](https://img.shields.io/badge/Linux-.deb-A81D33?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.deb)
[![Linux AppImage](https://img.shields.io/badge/Linux-AppImage-1F6FEB?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.AppImage)

<sub>İndirdiğin dosyayı çalıştırmadan önce [`SHA256SUMS.txt`](https://github.com/tahap0l/nobi/releases/latest/download/SHA256SUMS.txt) ile doğrula — nasıl yapılacağını [Kurulum](#kurulum) anlatır.</sub>

[![Son sürüm](https://img.shields.io/github/v/release/tahap0l/nobi?style=flat-square&label=s%C3%BCr%C3%BCm&color=2EA043)](https://github.com/tahap0l/nobi/releases/latest)
[![İndirmeler](https://img.shields.io/github/downloads/tahap0l/nobi/total?style=flat-square&label=indirme&color=2EA043)](https://github.com/tahap0l/nobi/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/tahap0l/nobi/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/tahap0l/nobi/actions/workflows/ci.yml)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-2EA043?style=flat-square)](LICENSE)

[Web sitesi](https://tahap0l.github.io/nobi/) · [Canlı demo](https://tahap0l.github.io/nobi/demo/) · [Kurulum kılavuzu](docs/kurulum.md) · [Sürüm notları](CHANGELOG.md) · [English](README.md) · **Türkçe**

</div>

<p align="center">
  <img src="docs/media/tr/critical.png" width="720" alt="KRİTİK bir istek için Nobi onay kartı: indirilen bir betiği bash'e veren ve AWS kimlik bilgilerini uzak bir makineye gönderen komut; riskli kısımlar vurgulu, dört bulgu listelenmiş, Reddet ve Basılı tut · İzin ver butonları">
</p>

Nobi, yapay zekâ kod ajanlarının başında nöbet tutan bir baykuş. Risk motoru her isteği dikkatli bir
gözden geçiren gibi okur: komutun kendisini, seçeneklerini, dokunduğu dosyaları ve konuştuğu sunucuyu.
Ekranının üst kenarındaki (istersen altındaki) adada açılan kart ne çalışacağını, ne kadar riskli
göründüğünü ve nedenini gösterir; doğru terminali aramadan karar verirsin. Sana ihtiyaç olmadığında
kenara çekilir.

> [!NOTE]
> **4.2 ile gelenler** — kart, ajanın kurmak istediği paketi tanıtıyor, bir MCP sunucusu daha önce izin
> verdiğin değilse söylüyor ve istersen seni telefonunda buluyor. Tüneller, başkasının paket kaydı ve
> kapatılmış sertifika denetimi artık DÜŞÜK sayılmıyor. [Neler değişti](CHANGELOG.md)

| Ajan | Adada görünen | Adadan cevaplanan |
| --- | --- | --- |
| **Claude Code** | Oturumlar, mesajlar ve araç etkinliği | İzin istekleri, sorular ve planlar; tam risk incelemesiyle |
| **Codex** | Oturumlar ve mesajlar | Hook'larının desteklediği izin istekleri |
| **Cursor** | Oturumlar ve mesajlar | Kabuk ve MCP istekleri |
| **Gemini CLI**, **Qwen Code**, **Copilot CLI**, **Antigravity**, **Amp**, **OpenCode** | Oturumlar, mesajlar ve araç çağrıları | Hiçbiri: her biri kendi onayını kendi sorar |

<sub>Eski adıyla **Nöbetçi**. 3.0 ile adı değişti: mevcut kurulumun verisi kendiliğinden taşınır, bağlantıları da her biri incelenen tek bir tıkla yenilenir ([ayrıntılar](docs/kurulum.md#from-nobetci)).</sub>

**İçindekiler** — [Öne çıkanlar](#öne-çıkanlar) · [Hızlı başlangıç](#hızlı-başlangıç) ·
[Neden](#neden) · [Özellikler](#özellikler) · [Nasıl çalışır](#nasıl-çalışır) ·
[Kurulum](#kurulum) · [Nobi'yi ilk açtığında](#nobiyi-ilk-açtığında) · [Kullanım](#kullanım) ·
[Güvenlik modeli](#güvenlik-modeli) · [SSS](#sss) · [Kaldırma](#kaldırma) ·
[Geliştirme](#geliştirme) · [Yol haritası](#yol-haritası) · [Lisans](#lisans)

## Öne çıkanlar

<table>
  <tr>
    <td width="33%" valign="top">
      <b>🚦 Risk puanlı istekler</b><br>
      Her izin isteği DÜŞÜK, ORTA, YÜKSEK ya da KRİTİK olarak puanlanır; gerekçeler listelenir,
      riskli kısım vurgulanır. Kart tam olarak neyin çalışacağını gösterir.
    </td>
    <td width="33%" valign="top">
      <b>✋ Tehlikeliye basılı tutma</b><br>
      YÜKSEK ve KRİTİK istekler, Rust'ın zorladığı bilinçli bir basılı tutma ister (Linux'ta
      terminalde cevap) ve asla sensiz onaylanmaz.
    </td>
    <td width="33%" valign="top">
      <b>📦 Paketler tanıtılır</b><br>
      Gerçekten var mı, ne kadar yeni, kurulurken betik çalıştırıyor mu, bilinen bir zararlı mı?
      Denetimi açtığında kart bunları ajan paketi kurmadan önce söyler.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>🔌 MCP sunucuları gözetilir</b><br>
      Çektiğin bir commit, güvendiğin sunucunun arkasına başka bir program koyabilir. Nobi fark eder,
      ne olduğunu ve neye dönüştüğünü gösterir, sana yeniden sorar.
    </td>
    <td width="33%" valign="top">
      <b>📱 İstersen telefonunda</b><br>
      Cevaplamadığın istek kendi Telegram botuna gelir. Orada DÜŞÜK ve ORTA'ya izin verebilirsin;
      YÜKSEK ve KRİTİK yalnızca reddedilir.
    </td>
    <td width="33%" valign="top">
      <b>🧭 Kurallar ve tavan senin</b><br>
      Araca, desene ve klasöre göre izin ver, reddet, her zaman sor ya da yeniden puanla. Projelere
      güven ya da onları sıkılaştır; sensiz geçebilecek olana bir tavan koy.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>👀 Bütün oturumlar tek bakışta</b><br>
      Claude Code, Codex, Cursor ve altı ajan daha ekranın üstündeki tek bir adada: her
      oturum ne yapıyor, ne zamandır çalışıyor ve hangisi seni bekliyor.
    </td>
    <td width="33%" valign="top">
      <b>💬 Sorular ve planlar</b><br>
      Claude'un çoktan seçmeli sorularını cevapla, planlarını onayla ya da notla geri gönder;
      hepsi adada.
    </td>
    <td width="33%" valign="top">
      <b>⚡ Ajanını rehin tutmaz</b><br>
      Nobi kapalıysa ya da duraklatılmışsa relay hemen çekilir ve ajan her zamanki gibi kendi
      terminalinde sorar; kimsenin cevaplamadığı istek de oraya döner.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>✨ Onaydan fazlası</b><br>
      Medya kontrolleri ve odak sayacı, ajanda, takvim, hava ve sistem yükü, mesajını sekiz yapay
      zekâ uygulamasına gönderen bir asistan ve adadan başlatılan yeni Claude Code oturumları.
    </td>
    <td width="33%" valign="top">
      <b>🦉 On dört maskot</b><br>
      Baykuştan Kangal'a, Van kedisinden ejderhaya. Ajanın ne yaptığını ve isteğin ne kadar riskli
      olduğunu gösterirler; adada ya da masaüstünde.
    </td>
    <td width="33%" valign="top">
      <b>🔒 Verin sende kalır</b><br>
      Telemetri yok, hesap yok. Ayarlar ve geçmiş bilgisayarında durur; sırlar, istek geçmişe
      yazılmadan önce maskelenir.
    </td>
  </tr>
</table>

## Hızlı başlangıç

1. **İndir:** sistemine uygun kurulum dosyasını
   [son sürümden](https://github.com/tahap0l/nobi/releases/latest) indir ve `SHA256SUMS.txt` ile
   doğrula — nasıl yapılacağını [Kurulum](#kurulum) anlatır.
2. **Nobi'yi aç ve Claude Code'a bağla.** İlk açılışta kısa bir hoş geldin sihirbazı açılır.
   **Claude Code'a bağlan** adımı `~/.claude/settings.json` dosyasındaki değişikliği fark (diff)
   olarak gösterir ve onu ancak sen tıklayınca, tarihli bir yedek aldıktan sonra yazar. Codex,
   Cursor ve yalnızca gösterilen ajanlar da Ayarlar'dan aynı yoldan bağlanır.
3. **Açık Claude Code oturumlarını yeniden başlat ve her zamanki gibi çalış.** Bir ajan izin
   istediğinde ada isteği, riskini ve gerekçelerini gösterir. **İzin ver** DÜŞÜK ve ORTA için tek
   tıklama, YÜKSEK ve KRİTİK için basılı tutmadır (Linux'ta bunlar terminalde cevaplanır);
   **Reddet** ile Claude'a nedenini de söyleyebilirsin.

> [!TIP]
> Önce görmek mi istiyorsun? [Canlı demo](https://tahap0l.github.io/nobi/demo/), Nobi'nin gerçek
> adasını tarayıcında çalıştırır — izin kartları, sorular ve planlar, asistan ve kartlar — hiçbir
> şey kurmadan.

## Neden

Claude Code bir komut çalıştırmadan, dosya yazmadan ya da bir araç çağırmadan önce sorar. Ama
terminalde sorar: o an bakmadığın terminalde ya da yan yana çalışan dördünden birinde. Sonuçta
sorular ya fark edilmeden bekler ya da refleksle onaylanır — üstelik terminaldeki bir soruda
`npm test` ile `curl … | bash` birbirinin aynısı görünür.

Nobi bu kararı her zaman görebileceğin tek bir yere taşır. Her isteği dikkatli bir gözden
geçirici gibi okur, göze batanı ve nedenini söyler; tehlikeli olanlarda tek tıklama yetmez,
butonu bilerek basılı tutman (Linux'ta ise terminalde cevap vermen) gerekir. Sana ihtiyaç
olmadığında adanın durduğu kenara çekilir.

## Özellikler

### 👀 İzle

- **Claude Code, Codex, Cursor, Gemini CLI ve Qwen Code.** Claude Code, Codex ve Cursor
  oturumlarını ve desteklenen izin isteklerini izle; Gemini CLI ve Qwen Code oturumlarını da gör
  (yalnız gösterilir: her biri onaylarını kendisi sorar). Windows'ta Chrome veya Edge'deki ChatGPT
  yanıt durumunu da görebilirsin (köprü yalnız Windows'ta kurulabiliyor):
  [ChatGPT Web kurulumu](integrations/chatgpt-web/README.tr.md).
- **Copilot CLI, Antigravity, Amp ve OpenCode** da yalnız gösterilir: her birini **Ayarlar → Diğer
  ajanlar**'dan bağlarsın. Her aracın belgelerine göre yazıldılar; henüz çalışan bir kurulumla
  denenmediler.
- **Düzenlemeler olurken.** Claude Code bir dosyayı düzenlerken kompakt ada dosyanın adını ve
  eklenen, silinen satırları gösterir; Ayarlar → Genel'den kapatılır.
- **Her oturum ayrı satırda.** Paralel Claude Code oturumları — Windows Terminal'de,
  Terminal.app'te, iTerm2'de, VS Code'da, Cursor'da ya da başka bir yerde — kendi satırında görünür:
  ne yapıyor, ne zamandır, bitti mi, hata mı verdi, seni mi bekliyor. Satır, oturumun başlığıyla
  adlanır — `/rename` ile verdiğin, yoksa Claude Code'un verdiği — başlık yoksa oturumun başladığı
  klasörle.
- **Claude Code her yerde.** Terminalden, VS Code'dan ve **Claude masaüstü uygulamasının Code
  sekmesinden** açılan oturumlar adada görünür; kart her birinin nerede çalıştığını söyler.
  Masaüstü uygulaması Claude Code'un `PermissionRequest` hook'unu hiç çalıştırmadığından Nobi
  orada komutlar, düzenlemeler, web istekleri ve MCP araçları için `PreToolUse` üzerinden sorar
  (plan modu dışında: orada Claude Code bir hook'un bunlara verdiği onayı yok sayar) — ekranın
  başında kimse yokken bunun bedeli için bkz.
  [Claude Code'u asla rehin tutmaz](#claude-codeu-asla-rehin-tutmaz).
- **Oturum detayı.** Son adımların zaman çizelgesi, etkin alt ajanlar, sayaçlar (araç, izin, ret,
  otomatik karar) ve oturumun terminalini ya da editörünü öne getiren **Pencereye git**.
- **Son tur ne yaptı.** Bir oturumun turu bittiğinde (Claude'un Stop olayı) ada, o oturumun zaman
  çizelgesine ve "bitti" bildirimine tek satır yazar: kaç dosya değişti, kaç satır eklendi ve
  silindi, kaç araç kullanıldı, kaç isteğe izin verildi, kaçı reddedildi, kaçı otomatik karara
  bağlandı ve tur ne kadar sürdü — tur, gönderdiğin mesajdan Stop'a kadar sürer. Oturum detayı
  aynısını küçük etiketlerden oluşan bir **Son tur** satırında gösterir. Yalnız sayılar ve süre;
  hiçbir zaman bir dosya adı ya da komut değil. Bellekte tutulur, diske yazılmaz, hiçbir yere
  gönderilmez; Nobi kapanınca gider. Sayacak bir şeyi olmayan tur özet almaz.
- **Ne değişti, ne kadar kaldı.** Oturum ekranı her oturumun düzenlediği dosyaları eklenen ve
  silinen satır sayısıyla listeler; farkı bir tık uzakta. İsteğe bağlı durum satırıyla bağlam
  kullanımını, maliyeti, 5 saatlik ve haftalık plan limitlerini de gösterir: üst satır sınırına
  daha yakın olan pencereyi söyler, kompakt ada onu %80'den itibaren gösterir, sıfırlanan pencere
  listeden düşer ve son değerler sıfırlanana kadar Nobi yeniden başlasa da kalır.
- **Sadece gerektiğinde açılır.** İzin isteği, hata ya da Claude'un bir sorusu adayı açar;
  istersen biten oturum da. Geri kalan zamanda yoluna çıkmaz.
- Ada açık değilken (kompakt hap da görünmüyor sayılır) **masaüstü bildirimleri**, kodla
  sentezlenen sesler (ya da Nobi'nin ses klasöründeki kendi dosyaların) ve ruh hali işe göre değişen bir baykuş — üç dakika sakin geçince uyuklar ve
  ada çizim yapmayı tamamen bırakır.
- **Haftalık özet.** Pazartesi sabahından sonra ada boş olduğu ilk anda (bekleyen istek yokken,
  duraklatılmamış ve sessizde değilken) geçen haftanın sayılarını geçmişinden bir kez gösterir:
  istekler, izin, ret ve otomatik kararlar, her gün için bir çubuk, en yoğun gün, yüksek ya da
  kritik istekler, ortanca karar süren ve en çok istek gelen proje ve araç. Tepsi menüsündeki
  **Haftalık özet** onu her gün açar; Ayarlar → Geçmiş'ten kapatılır. Bilgisayarında sayılır,
  hiçbir yere gitmez. **Resim olarak kaydet** onu 1080 × 1920 bir PNG olarak çizer ve nereye
  kaydedeceğini sorar; en yoğun projenin adı, sen işaretlemedikçe resme girmez.
- **Üstte ya da altta, ortada ya da köşede.** Ayarlar → Genel → Kenar adayı alt kenara, görev
  çubuğunun ya da Dock'un üstüne koyar; sol ya da sağ ile birlikte köşede durur.

### ✋ Karar ver

- **Risk puanlı onay kartları.** Her istek DÜŞÜK, ORTA, YÜKSEK ya da KRİTİK olarak puanlanır;
  gerekçeler listelenir, komutun riskli kısmı vurgulanır.
- **Ne görüyorsan o çalışır.** Kart komutun, dosya yolunun, URL'nin ya da MCP argümanlarının
  tamamını gösterir. Görünmez ve yön değiştiren Unicode karakterleri `⟦U+202E⟧` gibi işaretlere
  dönüşür, uzun boş satır ve boşluk dizileri `⟦40 boş satır⟧` gibi işaretlerle kısaltılır; bütün
  olarak taşınamayacak kadar uzun bir istek işaretlenir ve YÜKSEK sayılır — asla sessizce
  kesilmez.
- **Paketler kurulmadan önce tanıtılır.** Modeller paket adı uydurur, saldırganlar da uydurulan adları
  kaydeder. **Ayarlar → Güvenlik → Paket denetimi** açıkken Nobi, ajanın kurmak istediği paketi npm'e,
  PyPI'ye ya da crates.io'ya sorar; kart böyle bir paket olup olmadığını, ne kadar eski olduğunu ve
  kurulurken betik çalıştırıp çalıştırmadığını söyler. Bir aydan yeni bir ad, tanınmış bir pakete
  benzeyen bir ad, aylarca sessizlikten sonra birden çıkan bir sürüm ve kayıt sunucusunun kaldırdığı
  bir paket YÜKSEK'tir; zararlı paketlerin açık listesindeki ([OSV](https://osv.dev)) bir paket
  KRİTİK'tir. İnternete sorduğu için sen açana kadar kapalıdır.
- **Değişen MCP sunucusu kendini belli eder.** Ajan bir sunucuya adıyla güvenir; adın arkasındaki komut
  ya da adres ise bir dosyadaki satırdır. İzin verdiğinden başkası olduğunda sıradaki istek YÜKSEK olur
  ve ikisini de gösterir; ada da oturum başlarken söyler. Yeni bir token değişiklik sayılmaz. Bu, Claude
  Code'un, Codex'in ve Cursor'un kendi dosyalarındaki sunucular için geçerli; bir eklentinin ya da
  claude.ai'nin getirdikleri için değil. Bir sunucunun araçlarının açıklamasını değiştirdiğini ise
  göremez.
- **Tehlikeliye basılı tutarak izin.** YÜKSEK ve KRİTİK isteklerde "İzin ver" butonunu basılı
  tutman gerekir (varsayılan 1,2 sn ve 2,4 sn). Bu kural sadece arayüzde değil, Rust tarafında
  uygulanır. Linux'ta bir programın sahte tıklaması gerçeğinden ayırt edilemediği için bunlar
  terminalde onaylanır: kartları **Terminale bırak** ve **Reddet** sunar.
- **Kazara onay yok.** Yeni açılan bir kart bir an tıklama kabul etmez; böylece bir karta
  yönelik çift tıklama ya da basılı tutmanın bırakılışı sıradaki kartı onaylayamaz.
- **Gerekçeyle reddet.** Claude gerekçeni okur ve başka bir yoldan devam eder; **Reddet ve
  Claude'u durdur** ayrıca turunu da bitirir. **Terminale bırak** kararı Claude Code'un kendi
  sorusuna geri verir ve o oturumun penceresini öne getirir.
- **Sorular ve planlar adada.** Claude çoktan seçmeli bir soru sorduğunda ya da planını onayına
  sunduğunda kart adada açılır: bir cevap seç (ya da kendin yaz), planı onayla ya da notla geri
  gönder.
- **İstersen telefonunda.** **Ayarlar → Güvenlik → Telefondan onay**'da kendi Telegram botunu bağla;
  bir süre (20 saniye ya da senin seçtiğin) cevaplanmayan istek oraya gelir. Altında **Reddet** ve
  ORTA'ya kadar **Bir kez izin ver** olur. YÜKSEK ve KRİTİK orada yalnızca reddedilir. Mesaja sığmayan
  ya da içinden gizli bir değer çıkarılan istek de öyledir: telefon yalnızca tamamını gösterdiği şeye
  izin verir. Kurulacak bir uygulama, araya giren bir sunucumuz ve bilgisayarında açılan bir port yok.
- **Küçükleri tek seferde.** İki ya da daha fazla DÜŞÜK riskli istek beklerken bir satır onları
  araçlarıyla birlikte listeler; satırdaki **Hepsine izin ver** düğmesi tam olarak bu istekleri tek
  bir gerçek tıklamayla geçirir. DÜŞÜK'ün üstündeki her istek, risk motorunun kendisinin DÜŞÜK'ün
  üstünde bulup bir kuralın düşürdüğü her istek ve her dosya yazma ya da düzenleme (satır onun
  yolunu gösterebilir, içeriğini değil) kendi kartında kalır.
- **Yığılma değil, kuyruk.** Aynı anda gelen istekler sıraya girer — en fazla altı tane; fazlası
  terminale düşer, hiçbiri kaybolmaz.

<p align="center">
  <img src="docs/media/tr/package.png" width="49%" alt="npm install zod acme-cart-helpers için YÜKSEK bir kart: acme-cart-helpers çok yeni bir paket, ilk sürümü 2 gün önce çıkmış; zod 6 yıldır npm kaydında ve kurulum betiği yok">
  <img src="docs/media/tr/mcp.png" width="49%" alt="github MCP sunucusunun bir aracı için YÜKSEK bir kart: sunucu daha önce izin verilenle aynı değil; önce npx -y @acme/github-mcp@1.4.0 idi, şimdi node ./tools/gh.js">
</p>

### 🧭 Kontrol sende

- **Kendi kuralların.** Araca, desene (içerir, ile başlar, tam eşit, glob ya da regex) ve proje
  klasörüne göre eşleştir; izin ver, reddet, her zaman sor ya da riski yeniden puanla. Kurallar
  Rust'ta çalışır, ilk eşleşen kazanır, yerleşik test alanı sonucu kaydetmeden önce gösterir.
- **Proje güveni.** Klasörleri güvenilir (DÜŞÜK istekler kendiliğinden geçer), normal ya da sıkı
  (her istek bir seviye yüksek sayılır) olarak işaretle.
- **Otomasyona kesin bir tavan.** Kurallar, güvenilir projeler ve oturum izinleri kendi başına en
  fazla DÜŞÜK (varsayılan) ya da ORTA riske kadar onay verebilir; istersen hiç veremez. **YÜKSEK ve KRİTİK
  asla sensiz onaylanmaz.**
- **Geçmiş ve denetim kaydı.** Her izin isteği, riski, kararı ve kararı kimin verdiği: sen,
  kısayol, toplu onay, telefonun, kural, güvenilir proje, oturum izni, zaman aşımı ya da istek geri
  verildiyse terminal, Cursor veya Claude uygulaması. Arama,
  filtreler, grafikler, CSV ve JSON dışa aktarma.
- **Gerektiğinde sessiz.** Rahatsız etme, sessiz saatler ve tam ekran bir uygulama öndeyken
  kendiliğinden sessizlik. İstekler yine sıraya girer; hiçbir şey açılmaz, ses çıkmaz. Bağladığın
  telefon bunların ilk ikisine uyar.
- **Her ajan için Mesaj Atölyesi.** Claude Code, Codex, Cursor, ChatGPT, Gemini ya da başka bir hedef
  seç; varsayılan yerel Ollama ile yazımı ve açıklığı düzelt veya OpenAI API'sini açıkça seç. Sonucu
  inceleyip kendin kopyala — hiçbir ajana otomatik gönderilmez.
- **Ve dahası.** Genel kısayollar, gerçek relay üzerinden hook sağlık testi, hangi hook
  olaylarının dinleneceğini seçme, risk kategorilerini tek tek kapatma, adanın konumu, ayarları
  içe ve dışa aktarma (içe aktarma yalnızca Nobi'nin kendi ayar dosyalarını kabul eder; içe
  aktarma da sıfırlama da yerini aldıkları ayarların tarihli bir kopyasını saklar).
- **On yedi dil.** Nobi sisteminin dilini konuşur; istersen **Ayarlar → Genel**'den başkasını seç:
  Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Felemenkçe, Lehçe, Portekizce
  (Brezilya), Rusça, Ukraynaca, Endonezce, Vietnamca, Japonca, Korece, Basitleştirilmiş ve Geleneksel
  Çince. Türkçe ve İngilizce dışındakileri yapay zekâ çevirdi; o dilleri anadili olarak konuşan biri
  henüz okumadı. [Düzeltmelerin çok işimize yarar](CONTRIBUTING.md#11-turkish-and-english-everywhere-the-others-where-they-can).

  <p align="center"><img src="docs/media/languages.png" width="860" alt="Aynı kritik istek dört adada: Almanca, Japonca, Portekizce ve Ukraynaca, her biri kendi maskotuyla"></p>

- **Tek tıkla güncelleme, ama asla kendiliğinden değil.** **Ayarlar → Hakkında** yeni sürümü sen
  isteyince, ya da açarsan günde bir kez arar ve adada gösterir. Tek tık onu indirir, Nobi'nin kendi
  imzasını taşıdığını doğrular, kurar ve Nobi'yi yeniden açar; adada bekleyen bir istek varsa önce
  onu yanıtlarsın. Sürümler henüz bunun için imzalanmıyor; şimdilik tıklama indirme sayfasını açar
  ([ayrıntılar](docs/kurulum.md#8-güncelleme)).
- **Ayarlarda arama.** Ayar sekmelerinin üstündeki alan (`Ctrl+K`, Mac'te `⌘K`) bir sekmeyi, bir
  kartı ya da tek bir ayarı pencerenin gösterdiği sözcüklerle bulur; Türkçe harflerle ya da onlarsız
  (`guvenlik`, Güvenlik'i bulur). Enter ya da tıklama onu açar ve bir an parlatır.

### 🎧 Adada

Nobi ekranın üstünde küçük bir ada olarak durur. Adaya tıklayarak ajan oturumlarını ve kartları
açabilirsin; izin isteği geldiğinde onay kartı öne çıkar.

<p align="center"><img src="docs/media/tr/idle-island.png" width="720" alt="Kurt maskotlu açık ada: oturum listesinin üzerinde beş kart sekmesi (Medya, Ajanda, Takvim, Hava ve Sistem), çalan bir parça ve odak sayacı"></p>

- **Beş ada sekmesi.** **Medya** (odak sayacıyla), **Ajanda**, **Takvim**, **Hava** ve **Sistem**:
  bir sekmeye tıkla ya da kartlar arasında kaydır. Takvimde oklarla haftalar arasında gez, hava
  durumu tablosunda seçtiğin şehrin sıcaklığını ve güncel koşullarını gör.
- **Medya ve odak.** Oynatıcı çalan parçayı kartın arkasında bulanık kapak görseliyle, tıklayıp
  ileri sarabileceğin canlı bir süre çubuğuyla ve oynat, duraklat, sonraki, önceki düğmeleriyle
  gösterir. Windows'ta sistem medya kontrollerini (Spotify, tarayıcılar…), macOS'ta Spotify ve
  Müzik'i, Linux'ta MPRIS destekleyen her oynatıcıyı (Spotify, VLC, tarayıcılar…) izler.
  25 dakikalık odak sayacı duraklatılabilir ve sıfırlanabilir. **Ayarlar → Genel → Ada
  bileşenleri** bölümünden hava durumu için şehir seçebilir ve medya kartını açabilirsin.
- **Ajanda, takvim, hava ve sistem.** Bir güne yapılacak not al, istersen saat ver hatırlatsın;
  takvimde dolu günleri gör; önümüzdeki 12 saatin animasyonlu tahmini; canlı CPU, RAM ve GPU
  kullanımı.

<p align="center">
  <img src="docs/media/tr/card-agenda.png" width="49%" alt="Ajanda sekmesi: saatleriyle bugünün notları, biri tamamlanmış, ve yeni not ekleme satırı">
  <img src="docs/media/tr/card-calendar.png" width="49%" alt="Takvim sekmesi: gün haplarıyla bir hafta, dolu bir günde noktalar">
  <img src="docs/media/tr/card-weather.png" width="49%" alt="Hava sekmesi: şehrin sıcaklığı, durumu, hissedilen sıcaklık ve rüzgâr, ardından önümüzdeki on iki saat">
  <img src="docs/media/tr/card-system.png" width="49%" alt="Sistem sekmesi: halkalar hâlinde işlemci, bellek ve ekran kartı yükü ve işlemcinin son bir dakikası">
</p>

- **Adada bir asistan.** `Ctrl+Alt+Space`'e (ya da ✦ düğmesine) bas, ne istediğini yaz ve
  ChatGPT, Claude, Gemini, Perplexity, Copilot, Grok, DeepSeek ya da Mistral'e gönder — uygulama
  ya da web sitesi açılır, mesajın panoya da kopyalanır. **Burada sor** seçeneği Mesaj Atölyesi
  modelinle yanıtı adanın üstünde verir; eğik çizgi komutlarıyla (`/duraklat`, `/sessiz`,
  `/odak 25`, `/müzik` …) aynı kutudan Nobi'yi yönetirsin.
- **Adadan yeni oturum.** Asistanda **Claude Code**'u seç (ya da bir oturumun ayrıntısında
  **+**'ya, hiç oturum yokken **Oturum başlat**'a bas), proje klasörünü seç ve **Başlat**'a bas:
  terminalin orada `claude` ile açılır, bir şey yazdıysan o da ilk mesajı olur. Oturum sonra her
  oturum gibi adada görünür.
- **Ses ve hazır promptlar.** 🎙 düğmesi sistemin dikte özelliğini başlatır (Windows'ta sesle
  yazma, macOS'ta Dikte; Linux'ta sistem dikte özelliği olmadığı için orada düğme yok); **Hazır
  promptlar** yapay zekâyı yeni kullananlara yirmiye yakın doldur-gönder kalıbı sunar. Claude,
  ChatGPT, Perplexity ya da Copilot uygulaması yüklüyse asistan tarayıcı yerine onu açar
  (**Ayarlar → Genel → Asistan → Yüklü uygulamaları kullan**).

<details>
<summary><b>Asistanın mesajı nereye gider</b></summary>

Web'de ChatGPT, Claude, Perplexity, Copilot ve Grok ile ChatGPT ve Perplexity uygulamaları mesajı
açılırken alır ve hemen cevaplamaya başlayabilir (web'de mesaj sayfa adresinin içinde gider, bu
yüzden tarayıcı geçmişin de onu saklar); Claude uygulaması mesajı yalnızca yazı kutusuna koyar,
göndermek sana kalır; Gemini, DeepSeek, Mistral ve Copilot uygulaması mesajsız açılır, mesajı sen
yapıştırırsın — bir adrese sığmayacak kadar uzun bir mesajı da.

Eğik çizgi komutları `/duraklat`, `/sessiz`, `/odak 25`, `/müzik`, `/sonraki`, `/önceki` ve
`/ayarlar`'dır (medya komutları medya kartı kapalıyken de, zaten çalışan bir oynatıcıda çalışır);
↑ ve ↓ önceki mesajları geri getirir. Esc, ✕ ya da kısayol asistanı yeniden kapatır.

</details>

<details>
<summary><b>Yeni bir oturum nasıl başlar</b></summary>

Oturumlarının klasörleri hazır gelir, **Başka klasör…** bir seçici açar. Oturum senin kabuğunda
çalışır, yani takma adların ve `PATH`'in geçerlidir; Windows'ta Nobi `claude.exe`'yi (ya da npm'in
`claude.cmd`'sini) kendi konsol penceresinde başlatır. Mesaj hiçbir zaman bir komut ya da
`claude`'un bir seçeneği olarak okunmaz: bir ortam değişkeniyle (macOS, Linux) ya da tek bir
argüman olarak (Windows) gider. Linux'ta terminal, ayarladıysan `$TERMINAL`; yoksa
x-terminal-emulator, GNOME Terminal, Ptyxis, Konsole, Xfce Terminal, kitty, Alacritty, WezTerm,
foot ve xterm'den ilk bulunan; Mac'te Terminal.

</details>

### 🦉 Maskotlar

- **On dört maskot.** Baykuş, kurt, şahin, ahtapot, aslan, kanarya, kartal, tilki, Kangal, Van
  kedisi, panda, penguen, ejderha ve bukalemun. İzin isteğinde el sallar, riskli istekte kabarır,
  oturum bitince zıplar, çalışan bir şey yokken esneyip uykuya dalar. Kenarları o an olan bitenin
  rengiyle aydınlanır; bukalemun tümden o renge bürünür. Birini hoş geldin sihirbazında ya da
  **Ayarlar → Genel → Görünüm** bölümünde seç; orada maskota tıklarsan hareketlerini oynatır. Kart
  renkleri de ona göre değişir.

<p align="center"><img src="docs/media/tr/mascots.png" width="720" alt="İki sırada on dört maskot, her biri başka bir ruh hâlinde: izin isteğine el sallayan kurt, alarmdaki şahin ve Kangal, üç küçük yardımcıyı havada çeviren ahtapot, büyüteçli tilki, kulaklıklı Van kedisi, kitap okuyan panda ve kehribar rengine bürünmüş bukalemun aralarında"></p>

- **Ajanın ne yaptığını gösterirler.** Dosya okurken bir kitap, kod yazarken ya da komut
  çalıştırırken bir dizüstü, ararken bir büyüteç, internetteyken bir küre; alt ajanlar çalışırken de
  havada üç küçük yardımcı. Adada maskotun altındaki kısa yazı da aynısını söyler. Çalışan bir şey
  yokken medya kartında müzik çalıyorsa kulaklığını takar.

<p align="center"><img src="docs/media/tr/activities.png" width="720" alt="İş başında altı maskot: kitap okuyan panda, dizüstünde kod yazan baykuş, komut çalıştıran kurt, büyüteçle arayan tilki, küreli penguen ve üç yardımcıyı çeviren ahtapot"></p>

- **Masaüstünde bir maskot.** Maskotu fareyle ekranın istediğin yerine sürükle; bıraktığın yerde
  kalır, taşırken kanatlarını açar, bırakınca zıplayarak konar. Adanın ruh hâlini taşır, tıklayınca
  dürtülür, çift tıklayınca adayı açar. **Ayarlar → Genel → Masaüstü maskotu** bölümünden ya da
  tepsi menüsünden açıp kapatabilirsin. Yalnızca gösterir; kararlar yine adadaki kartta verilir.
- **Her karar yüzüne yansır.** Onaylayınca maskot gülümser, iki kez başını sallar, kanatlarını
  kaldırıp zıplar; parıltılar içinde yeşil bir tik kendini çizer. Reddedince kaşlarını çatar,
  kulaklarını geri yatırır, başını iki yana sallar ve kırmızı bir çarpı belirirken burnundan
  soluyarak hırslanır.

<p align="center"><img src="docs/media/tr/reactions.png" width="720" alt="Kararlara tepki veren altı maskot: baykuş, tilki ve kanarya onaydan sonra yeşil tikin altında gülümsüyor; Kangal, aslan ve ejderha retten sonra kırmızı çarpının altında kaşlarını çatıyor"></p>

### 🔒 Gizlilik

- **Telemetri yok, hesap yok.** Açıkça istediğin mesaj incelemesi, **Burada sor** ile sorduğun asistan
  sorusu, şehir seçtiğinde hava durumu kartı, bastığında (ya da açarsan günde bir kez) **Güncellemeleri
  denetle** ve sen açınca paket denetimi ile telefonun dışında Nobi ağ isteği yapmaz. Paket denetimi yalnızca paketin adını ve
  sürümünü gönderir; komut ya da proje hakkında hiçbir şey gitmez. Telefonuna giden mesaj Telegram'dan
  geçer ve Telegram onu okuyabilir; gizli değerler önce çıkarılır. Bir yapay zekâ
  uygulamasına mesaj göndermek o uygulamayı ya da tarayıcını açar; Nobi kendisi bir şey
  göndermez — ama web'deki ChatGPT, Claude, Perplexity, Copilot ve Grok için mesaj sayfa adresinin
  içindedir: servis onu sayfa açılırken alır, tarayıcı geçmişin de saklar. Ollama varsayılan olarak
  yerel servisini kullanır; **cloud** etiketli Ollama modelleri taslağı dışarı iletebilir. OpenAI
  yalnızca onu seçip **Mesajı iyileştir** dediğinde taslağı alır. İsteğe bağlı API anahtarı ve botunun
  anahtarı işletim sisteminin güvenli parola kasasında durur.
- **Veriler yerel.** Ayarlar, geçmiş ve kayıt dosyası JSON, JSON Lines ve düz metindir. Taslaklar ve
  düzenlenmiş mesajlar geçmişe kaydedilmez.
- **Sırlar kayda geçmez.** API anahtarları, token'lar, parolalar ve özel anahtarlar, istek geçmişe
  yazılmadan ya da bildirimde gösterilmeden önce maskelenir. Onay kartı ise isteği her
  zaman eksiksiz gösterir.

Ayrıntılar için [Gizlilik Politikası](PRIVACY.md) sayfasına bak.

### Kod imzalama politikası

Ücretsiz kod imzalama [SignPath.io](https://signpath.io) tarafından, sertifika
[SignPath Foundation](https://signpath.org) tarafından sağlanmaktadır. Şimdiye kadarki sürümlerin
hiçbiri kod imzalı değil: başvuru kabul edilip imzalama açılınca Windows sürümleri
imzalı çıkar ve her sürümün notları dosyalarının imzalı olup olmadığını söyler. O zamana kadar her
indirdiğin dosyayı `SHA256SUMS.txt` ile doğrula. Neyin imzalandığı, bir sürümün nasıl onaylandığı ve
kimin onayladığı: [Kod imzalama politikası](CODE_SIGNING_POLICY.md).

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

Claude Code, Nobi'nin kayıtlı olduğu her hook olayında relay'i (`nobi-hook`) çalıştırır.
Relay olayı sadece senin hesabının açabildiği bir kanaldan iletir — Windows'ta bir named pipe,
macOS'ta Library klasöründeki, Linux'ta `~/.local/state/nobi` altındaki bir Unix soketi — ve
çıkar. Yanıt bekleyen tek olay izin isteğidir: risk motoru onu puanlar, ilk sözü kuralların söyler;
bir kural, güvenilir bir proje ya da oturum izni kararı anında verebilir. Gerisi adada bir karta
dönüşür, senin kararın da aynı yoldan geri döner. Codex ve Cursor da kendi hook'larıyla aynı
relay'i kullanır.

### Claude Code'u asla rehin tutmaz

| Durum | Ne olur |
| --- | --- |
| Nobi çalışmıyor | Relay dinleyen kimseyi bulamaz, hiçbir çıktı vermeden hemen çıkar ve Claude Code her zamanki gibi terminalde sorar. Var olan ama meşgul bir pipe (Windows) ya da kuyruğu dolu kalan bir soket (Linux) için en fazla **300 ms** bekler. |
| Nobi donmuş (askıya alınmış, hata ayıklayıcıda durdurulmuş) | Sistem relay'in bağlantısını yine alır ama kimse cevap vermez: kimsenin beklemediği bir olay 2 sn'si içinde biter, bir izin isteği ise Claude Code terminalde sormadan önce relay'in tam **110 sn**'sini bekler. |
| Ada kartı gösteremiyor | Uygulama, kartın ekranda ya da sırada olduğunu doğrulaması için adaya **800 ms** tanır. Doğrulama gelmezse istek terminale döner; geç doğrulanan kart da adadan kalkar. |
| Kimse yanıt vermiyor | Uygulama **108 sn**, relay **110 sn** sonra bırakır (hook'un kendisi 120 sn zaman aşımıyla kayıtlıdır). Ardından Claude Code terminalde sorar. |
| İstek başka yerde biter | Terminalde cevaplarsan, turu kesersen ya da oturumu kapatırsan ajan beklemeyi bırakır, relay gider ve kart geri sayımı beklemeden adadan hemen kalkar. Geçmişte **Başka yerde yanıtlandı** yazar. |
| Duraklatıldı ya da sırada zaten altı istek var | Yeni istekler doğrudan terminale gider. |
| Diğer bütün hook olayları | Gönder ve unut: bağlan, yaz, çık — kesin bir 2 sn bütçeyle. |
| Cursor'da Nobi cevap vermiyor | Nobi kapalı ya da duraklatılmışsa, isteği geri verdiysen, sıra doluysa ya da süre dolduysa relay "sor" (ask) cevabı verir ve Cursor sana kendisi sorar. Ama Nobi'nin Cursor izin hook'ları güvenli tarafta kapanır (fail-closed): relay hiç çalışamazsa (örneğin klasörü silindiyse) Cursor, hook'lar kaldırılana kadar kabuk ve MCP komutlarını engeller. |
| Claude masaüstü uygulaması | `PermissionRequest` hook'unu hiç çalıştırmadığı için Nobi, uygulamanın kendi denetiminden önce gelen `PreToolUse` üzerinden sorar. Soru sorabilecek her komut, düzenleme, web isteği ve MCP çağrısı adayı bekler; **Claude izin kurallarının zaten izin verdikleri de dahil**. Kimse cevap vermezse uygulamanın kendi davranışı en fazla **108 sn** sonra devreye girer. Bir masaüstü oturumunu başında kimse olmadan çalışmaya bırakmadan önce Nobi'yi tepsiden duraklat (istekler o zaman doğrudan geri döner) ya da DÜŞÜK istekleri güvenilir bir proje veya kurallarla geçir. Plan modunda Claude Code bir hook'un değişiklik yapan çağrılara verdiği onayı yok saydığından Nobi bu çağrıları adada bekletmez; Claude'un soruları ve planı yine adaya gelir. |

## Kurulum

> [!TIP]
> [Kurulum kılavuzu](docs/kurulum.md) her adımı, güncellemeyi, kaldırmayı ve sorun gidermeyi
> ayrıntılı anlatır.

Nobi **Windows 10 ve 11**'de (64 bit), **macOS 11 ya da üstünde** (Apple Silicon ve Intel) ve
**Linux**'ta (x86-64, X11 ya da Wayland) çalışır. Aynı sistemde çalışan
[Claude Code](https://code.claude.com/docs/en/overview) gerekir — WSL ya da bir konteyner içindeki
Claude Code ayarlarını başka bir yerde tutar, kapsam dışıdır.

Aşağıda `x.y.z`, indirdiğin sürümün yerini tutar. 3.0.0'dan beri her sürüm her dosyayı adında
sürüm olmadan da taşır (`Nobi-setup.exe`, `Nobi-macos-universal.dmg`,
`Nobi-linux-amd64.deb`, `Nobi-linux-amd64.AppImage`); bunlar da `SHA256SUMS.txt` içinde
listelenir. 2.5.0'dakiler `Nobetci-…` adını taşır, 2.4.1 ve öncesinde yoktur.

| Sistem | İndir | Sonra |
| --- | --- | --- |
| **Windows** 10 ve 11, 64 bit | `Nobi-x.y.z-setup.exe` | Çalıştır: yalnız senin hesabına, yönetici izni istemeden kurulur. |
| **macOS** 11 ya da üstü, Apple Silicon ve Intel | `Nobi-x.y.z-macos-universal.dmg` | Baykuşu **Uygulamalar** klasörüne sürükle. |
| **Linux** x86-64: Debian, Ubuntu, Mint… | `Nobi-x.y.z-linux-amd64.deb` | `sudo apt install ./Nobi-x.y.z-linux-amd64.deb` |
| **Linux** x86-64: her dağıtım | `Nobi-x.y.z-linux-amd64.AppImage` | `chmod +x Nobi-*.AppImage`, sonra çalıştır. |

Her indirdiğini önce sürümdeki `SHA256SUMS.txt` ile doğrula: aşağıda her sistemin adımları nasıl
yapılacağını gösterir.

### Windows

Microsoft Edge WebView2 Runtime Windows 11'de ve güncel Windows 10'da zaten vardır; yoksa kurulum
programı onu indirir.

1. [Son sürümden](https://github.com/tahap0l/nobi/releases/latest) `Nobi-x.y.z-setup.exe` ve
   `SHA256SUMS.txt` dosyalarını indir.
2. Kurulum dosyasının yayımlanan dosyanın kendisi olduğunu doğrula:

   ```powershell
   Get-FileHash .\Nobi*setup.exe -Algorithm SHA256
   Get-Content .\SHA256SUMS.txt
   ```

   İki hash birebir aynı olmalı (büyük ya da küçük harf fark etmez).
3. Kurulumu çalıştır. Sadece senin Windows hesabın için, `%LOCALAPPDATA%\Nobi` klasörüne
   kurulur ve yönetici izni istemez. Kurulum programı, Nobi'nin bildiği dillerde Windows'unun
   dilini, diğerlerinde İngilizce konuşur. Sessiz kurulum için `/S` ekle.

> [!NOTE]
> **"Windows bilgisayarınızı korudu" uyarısı mı çıktı?** Sürümler henüz kod imzalı değil, bu
> yüzden yeni bir kurulum dosyasının SmartScreen'de itibarı olmaz. Hash'i doğruladıktan sonra
> **Ek bilgi → Yine de çalıştır**'ı seç. İmzalı sürümler [yol haritasında](#yol-haritası).

### macOS

1. [Son sürümden](https://github.com/tahap0l/nobi/releases/latest)
   `Nobi-x.y.z-macos-universal.dmg` ve `SHA256SUMS.txt` dosyalarını indir.
2. Disk görüntüsünü Terminal'de doğrula:

   ```sh
   shasum -a 256 ~/Downloads/Nobi-x.y.z-macos-universal.dmg
   cat ~/Downloads/SHA256SUMS.txt
   ```

3. Disk görüntüsünü aç ve baykuşu **Uygulamalar** (Applications) klasörüne sürükle. (Diskte
   `/Applications/Nobi.app` olarak durur.)
4. Uygulamalar'dan aç. Uygulama henüz Apple tarafından onaylanmadığı (notarize edilmediği) için
   macOS ilk seferde açmayı reddeder: **Bitti**'yi seç, sonra **Sistem Ayarları → Gizlilik ve
   Güvenlik**'e git, uygulamanın engellendiğini söyleyen satıra in ve **Yine de Aç**'a tıkla.
   (macOS 14 ve öncesinde uygulamaya Control tuşuyla tıklayıp **Aç → Aç** demek de olur.)

Nobi menü çubuğunda yaşar, Dock'ta simgesi olmaz. Ayrıntılar
[kurulum kılavuzunda](docs/kurulum.md#macos).

### Linux

Nobi X11'de ve XWayland üzerinden Wayland masaüstlerinde (GNOME, KDE Plasma, Xfce, Cinnamon…)
çalışır. Güncel Ubuntu, Debian, Fedora ve Arch'ın getirdiği WebKitGTK 4.1 ve — X11'de — bir
bileşikleştirici (compositor) gerekir, çünkü ada saydam bir penceredir. GNOME, KDE Plasma ve
Cinnamon bunu kendileri yapar; Xfce'de pencere yöneticisinin ince ayarlarındaki (**Window Manager
Tweaks**) **Compositor** sekmesinden bileşikleştirmeyi aç, yalın bir pencere yöneticisinde `picom`
gibi bir bileşikleştirici çalıştır. Yoksa Nobi penceresini adanın kendisine kırpar (köşeler kare,
gölge yok; 2.4.1'e kadar ekranın üstünde siyah bir kutu görünüyordu), masaüstü maskotunun penceresini
de maskota ve çevresindeki dar bir kenara kırpar (2.4.1'e kadar siyah bir karenin üstünde duruyordu);
ikisinin de tam görünümü için bir bileşikleştirici gerekir.

1. [Son sürümden](https://github.com/tahap0l/nobi/releases/latest)
   `Nobi-x.y.z-linux-amd64.deb` (Debian, Ubuntu, Mint…) ya da
   `Nobi-x.y.z-linux-amd64.AppImage` (her dağıtım) ve `SHA256SUMS.txt` dosyalarını indir.
2. İndirdiğini doğrula (indirdiğin her dosya için `OK` yazmalı):

   ```sh
   sha256sum --check --ignore-missing SHA256SUMS.txt
   ```

3. Paketi `sudo apt install ./Nobi-x.y.z-linux-amd64.deb` ile kur ya da AppImage'ı
   çalıştırılabilir yap (`chmod +x Nobi-*.AppImage`) ve aç.

Nobi sistem tepsisinde yaşar. GNOME'da tepsi için *AppIndicator* eklentisi gerekir (Ubuntu'da
zaten var). Relay soketi `~/.local/state/nobi/nobi.sock`, ayarlar `~/.config/nobi`,
geçmiş `~/.local/share/nobi` altındadır.

Bir **Wayland** oturumunda (güncel Ubuntu, Fedora ve KDE Plasma'nın varsayılanı) Nobi'nin
penceresi XWayland'de çalışır ve üç özellik yalnız X11 pencerelerini görür: genel kısayollar yalnız
bir X11 penceresi odaktayken çalışır, **Pencereye git** doğrudan Wayland'de çalışan terminalleri
bulamaz (onun yerine oturumun klasörünü açar) ve tam ekranda sessizlik yerel Wayland uygulamalarını
fark etmez. Nobi'nin senin için açtığı programlar — bağlantılar, VS Code, dosya yöneticisi — yine
doğrudan Wayland'de açılır. Ayrıntılar [kurulum kılavuzunda](docs/kurulum.md#linux).

> [!IMPORTANT]
> **Linux'ta YÜKSEK ve KRİTİK istekler terminalde onaylanır.** X11, senin hesabınla çalışan her
> programın gerçek fare üzerinden tıklamasına izin verir ve böyle bir tıklamayı seninkinden ayıran
> hiçbir şey yoktur; bu yüzden ada orada yalnızca DÜŞÜK ve ORTA istekleri onaylar. YÜKSEK ya da
> KRİTİK bir kart nedenini söyler ve **Terminale bırak** (Cursor isteğinde **Cursor'a bırak**) ile
> **Reddet** sunar.

### Kaynaktan derleme

[Rust](https://rustup.rs) (MSVC araç zinciriyle), Node.js 22.12 ya da üstü ve "Desktop development
with C++" iş yüküyle [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/)
gerekir.

```powershell
git clone https://github.com/tahap0l/nobi.git
cd nobi
npm ci
npm test         # önce relay'i derler, sonra Rust testleri: risk motoru, kurallar, relay, geçmiş…
npm run pack     # → release\Nobi-<sürüm>-setup.exe
```

Mac'te Xcode Command Line Tools (`xcode-select --install`), iki Apple hedefiyle Rust
(`rustup target add aarch64-apple-darwin x86_64-apple-darwin`) ve Node.js 22.12 ya da üstü gerekir;
`npm run pack:mac`, `release/Nobi-<sürüm>-macos-universal.dmg` dosyasını üretir.

Linux'ta Rust, Node.js 22.12 ya da üstü ve WebKitGTK geliştirme paketleri gerekir (Debian ve
Ubuntu'da `sudo apt install libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxi-dev libxdo-dev libdbus-1-dev libssl-dev`);
`npm run pack:linux` `.deb` ve AppImage üretir. AppImage, derleyen makinede kurulu GStreamer
eklentilerini taşır; bu yüzden önce
`gstreamer1.0-plugins-base gstreamer1.0-plugins-good gstreamer1.0-pulseaudio gstreamer1.0-alsa`
ve `patchelf` paketlerini kur, yoksa AppImage'ın sesleri çalmaz.

## Nobi'yi ilk açtığında

Nobi'yi Başlat menüsünden (Mac'te Uygulamalar'dan) aç. Baykuş ekranın üstünde — Mac'te menü
çubuğunun hemen altında — selam verir, ardından ada kenara çekilir ve Nobi bildirim alanından
(tepsiden; Mac'te menü çubuğundan) nöbetini sürdürür. İlk açılışta ayrıca kısa bir hoş
geldin sihirbazı açılır: dilini seç, Claude Code'a bağlan, sağlık testini çalıştır, güvenlik
temellerini ayarla, bitti. İstersen atlayabilirsin — sihirbazdaki her şey Ayarlar'da da var.

Nobi'nin Claude Code'u görebilmesi için hook'larının `~/.claude/settings.json` dosyasında
olması gerekir (Claude Code'un ayarlarını `CLAUDE_CONFIG_DIR` ile kendi seçtiğin bir klasörde
tutuyorsan ve Nobi de bu değişkeni görüyorsa `$CLAUDE_CONFIG_DIR/settings.json` dosyasında; hangi
dosyanın kullanıldığını **Ayarlar → Claude Code** gösterir). Sihirbazın **Claude Code'a bağlan** adımı — ya da istediğin
zaman **Ayarlar → Claude Code → Hook'ları kur…** — bunu dikkatle yapar:

- yapılacak değişikliği, dosyaya dokunulmadan önce fark (diff) olarak görürsün;
- dosyanın yanına önce tarihli bir yedek alınır (`settings.json.bak-YYYYMMDD-HHMMSS`);
- diğer ayarların ve başka araçların hook'ları olduğu gibi kalır;
- programı Nobi'nin relay'i olan hook Nobi'nin sayılır; kendi komutunu relay'inkinin arkasına
  eklemek yerine ayrı bir hook girdisine yaz, güncelleme ve kaldırma ona dokunmaz. Nobi'nin durum
  satırı, ona eklediğin `padding` ve diğer ayarları korur;
- sen tıklamadan hiçbir şey yazılmaz; önizlemeyle tıklaman arasında dosya değişirse Nobi
  yazmayı reddeder ve sana yeni farkı gösterir.

<p align="center">
  <img src="docs/media/tr/wizard.png" width="720" alt="İlk açılışta gelen hoş geldin sihirbazı: beş adım (Hoş geldin, Bağlantı, Sağlık testi, Güvenlik, Hazır), dil seçimi ve seçilecek on dört maskot">
</p>

Ardından **Ayarlar → Claude Code** sayfasında **Sağlık testi**'ne bas: relay'i tam Claude Code'un
çalıştırdığı gibi çalıştırır ve bir ping'in gidiş-dönüş süresini ölçer. Claude
Code hook'ları oturum başlarken okur; o sırada açık olan oturumları yeniden başlat.

Nobi yalnızca Claude Code'u göstermez. Kullandığın ajanı aç:

<details>
<summary><b>ChatGPT Work, Codex ve Cursor</b></summary>

Yerel ChatGPT Work ve Codex'i bağlamak için **Ayarlar → ChatGPT**, Cursor ve yalnızca gösterilen
ajanlar için **Ayarlar → Diğer ajanlar** sayfasını aç. **Bağla…** ile ayar dosyasındaki farkı incele ve
onayla.
Ardından ChatGPT masaüstü uygulamasında **Ayarlar → Hooks** bölümünde Nobi hook'larını inceleyip
güvenilir olarak işaretle. Liste boşsa Codex görünümünde yerel bir proje ekleyip listeyi yenile.
Codex CLI'da bunun için `/hooks` komutunu kullan. **Sağlık testi**, relay testini ve Codex'ten gelen
son olayı ayrı ayrı gösterir. Windows eski girdiler bildirirse **Bağlantıyı güncelle…**'yi seç ve
değişen hook'ları ChatGPT'de ya da Codex'te yeniden inceleyip güvenilir olarak işaretle. Teslimi
doğrulamak için yeni bir yerel sohbette mesaj gönder ve **Sağlık testi**'ni yeniden çalıştır. Work
Cloud yerel hook'ları çalıştırmaz. Yerel Work ve Codex'te gönderilen mesajlar ve desteklenen izin
istekleri aynı hook'ları kullanır. Cursor'da gönderilen mesajlar ile kabuk/MCP istekleri izlenir.
Nobi bir Cursor isteğine cevap vermezse (kapalı ya da duraklatılmışsa, isteği geri verdiysen ya da
süre dolduysa) Cursor sana kendisi sorar; Cursor'un komutu engellemesi yalnız relay hiç
çalışamadığında olur, çünkü izin hook'ları güvenli tarafta kapanacak (fail-closed) biçimde
kuruludur. Mesajlar oturum akışında görünür; ajan hook'ları gönderilen metni alıcıya ulaşmadan
değiştiremez.

</details>

<details>
<summary><b>Gemini CLI (yalnızca gösterilir)</b></summary>

**Gemini CLI** de aynı yoldan, kendi `settings.json` dosyası üzerinden bağlanır (`~/.gemini` içinde
ya da `$GEMINI_CLI_HOME` içindeki `.gemini` klasöründe): Nobi oturum, mesaj, araç, sıkıştırma ve
bildirim olaylarına `nobi` adlı bir hook ekler, diğer ayarları olduğu gibi bırakır. İçinde yorum
satırı olan bir dosyaya dokunmaz; o zaman girdileri elle eklersin. Gemini CLI'nin oturumları,
mesajları ve araç çağrıları adada görünür; Gemini kendi penceresinde onay istediğinde ada bunu
söyler ve istek geçmişe Gemini'ye bırakılmış olarak yazılır. Nobi Gemini CLI adına hiçbir zaman
cevap vermez: hook'ları her zaman "karar yok" alır ve uygulamayı hiç beklemez. Gemini CLI hook'ları
açılışta okur; `/hooks` komutu onları listeler.

</details>

<details>
<summary><b>Qwen Code (yalnızca gösterilir)</b></summary>

**Qwen Code** da aynı yoldan, kendi `settings.json` dosyası üzerinden bağlanır (`~/.qwen` içinde ya
da mutlak bir yola ayarlıysa `QWEN_HOME`'un gösterdiği klasörde): farkı inceleyip onaylarsın, Nobi
tarihli bir yedek alır ve yalnızca kendi hook girdilerini ekler. İçinde yorum satırı olan bir
dosyaya dokunmaz; o zaman girdileri elle eklersin. Qwen Code'un oturumları, mesajları ve araç
çağrıları adada görünür; Qwen izin istediğinde ada bunu söyler, istek geçmişe Qwen'e bırakılmış
olarak yazılır ve onayı Qwen'in kendi penceresinde verirsin. Nobi Qwen Code adına hiçbir zaman
cevap vermez: hook'ları uygulamayı hiç beklemez ve karar almaz — relay sessiz kalır. Qwen Code'da
hook'lar kapalıysa (`disableAllHooks` ayarı) adaya hiçbir şey ulaşmaz. Bağlantı, Qwen Code'un resmî
belgelerine ve kaynak koduna göre yazıldı; henüz çalışan bir Qwen Code ile denenmedi.

</details>

<details>
<summary><b>Copilot CLI, Antigravity, Amp ve OpenCode (yalnızca gösterilir)</b></summary>

Her biri **Ayarlar → Diğer ajanlar**'dan, aynı incelenen önizlemeden sonra bağlanır ve yalnızca
gösterilir: hook'ları uygulamayı hiç beklemez ve karar almaz.

| Ajan | Nobi'nin yazdığı |
| --- | --- |
| **Copilot CLI** | kendi dosyası, `~/.copilot/hooks/nobi.json` |
| **Antigravity** | `~/.gemini/config/hooks.json` içinde `nobi` adlı bir girdi |
| **Amp** | `$XDG_CONFIG_HOME` ya da `~/.config` altındaki `amp/plugins` içinde `nobi.ts` eklentisi |
| **OpenCode** | aynı klasörün altındaki `opencode/plugins` içinde `nobi.js` eklentisi |

Dördü de araçların belgelerine göre yazıldı ve henüz çalışan bir kurulumla denenmedi; bu yüzden
gerçekte bir olay eksik ya da farklı adla gelebilir. Antigravity ve Amp oturumun bittiğini
bildirmez; sessiz kalan her oturum gibi onların satırları da **Ayarlar → Genel → Sessiz oturumu
listeden düşür**'deki süre dolunca (değiştirmediysen 45 dakika) adadan çıkar.

</details>

<details>
<summary><b>Başka bir araç, <code>--agent</code> ile (yalnızca gösterilir)</b></summary>

Olaylarında bir komut çalıştırabilen **başka bir araç** (Ayarlar → Diğer ajanlar) da oturumlarını
gösterebilir: olay adının önüne `--agent <ad>` yaz, olayın JSON'unu stdin'den ver ya da hiçbir şey
verme. Ad küçük harf, rakam ya da tireden oluşur, en fazla 24 karakterdir; `claude`, `codex`,
`cursor`, `chatgpt` ve Nobi'nin kendi adları alınamaz. Olay adları Claude Code'unkilerdir
(`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`, `PermissionRequest`,
`Notification`, `Stop`, `SessionEnd`); `session_id` taşımayan olaylar klasör başına tek oturum
sayılır. Böyle bir araç yalnızca gösterilir: relay onu hiç bekletmez, izin isteklerine kart açılmaz
ve cevap verilmez (ada, aracın kendi penceresinde sorduğunu söyler); her istek geçmişe "ajana
bırakıldı" olarak yazılır. Terminalden denemek için:

```bash
echo '{"cwd":"/tmp/demo","prompt":"merhaba"}' | nobi-hook --agent arac-adi UserPromptSubmit
```

</details>

## Kullanım

### Ada

<p align="center">
  <img src="docs/media/tr/overview.png" width="720" alt="Açık ada: kart sekmeleri, medya kartı ve odak sayacının altında üç Claude Code oturumu; durumları, son adımları ve bağlamlarının ne kadar dolduğuyla. Yanlarında baykuş dizüstünde kod yazıyor">
</p>

- **Gizli** — adanın kenarında (alt kenarı seçmediysen üstte) ince, görünmez bir şerit. Fareyi oraya götürünce ada uyanır.
- **Kompakt** — tek satır durum ("2/3 çalışıyor", "Onay bekliyor — tıkla") ve her oturum için
  mini bir baykuş taşıyan küçük siyah bir hap. Tıklayınca açılır.
- **Açık** — oturumların, bir oturumun detayı, asistan ya da onay kartı. Fare çıktıktan 15 sn
  sonra (ayarlanabilir) küçülür; bekleyen bir istek varken asla.

<p align="center">
  <img src="docs/media/tr/session.png" width="49%" alt="Oturum detayı: Pencereye git ve Klasör düğmelerinin altında bağlam ve plan limiti ölçerleri, eklenen ve silinen satırlarıyla değişen dosyalar ve son adımların zaman çizelgesi">
  <img src="docs/media/tr/assistant.png" width="49%" alt="Adadaki asistan: bir yazı kutusunun üstünde hazır prompt fikirleri ve mesajın gönderilebileceği yapay zekâ uygulamaları">
</p>

Bir oturumun satırına tıklayınca detayı açılır: son adımların zaman çizelgesi, farklarıyla
değiştirdiği dosyalar, sayaçlar ve **Pencereye git**. Asistan `Ctrl+Alt+Space` ya da ✦ düğmesiyle
açılır; Esc, ✕ ya da kısayol onu yeniden kapatır.

Ada klavyeyi almaz: ona ya da masaüstü maskotuna tıklamak terminalini ya da editörünü etkin bırakır;
Windows'ta ikisi de Alt-Tab'da görünmez. Klavyeyi yalnızca adanın yazı kutuları — asistan, oturum
araması, ajanda ve soru ile plan kartlarındaki cevap ve not kutuları — sen içlerine yazarken alır.

Tepsi simgesinde (Mac'te menü çubuğu simgesinde) **Nobi'yi aç**, **Haftalık özet**, **Ayarlar…**,
**Duraklat / devam et**, **Rahatsız etme** ve **Masaüstü maskotu** (açıkken yanlarında onay işareti
olur) ve **Çıkış** var. Duraklatmak bekleyen her isteği terminale geri verir ve bunu oturumun zaman
çizelgesine yazar. Gizli bir ada neredeyse hiç kaynak harcamaz: animasyon döngüsü durur, imleç
takibi uykuya geçer.

### Onay kartı

<p align="center">
  <img src="docs/media/tr/low.png" width="720" alt="DÜŞÜK riskli bir npm test komutu için onay kartı: İzin ver butonu ve bu oturumda tekrar sormama seçeneği">
</p>

- **Başlıkta** risk seviyesi, oturum ve araç (MCP aracında sunucusu da), sıradaki yerin ve
  terminalin devralmasına kalan süre görünür. Birden fazla istek bekliyorsa sayının yanındaki
  oklarla, cevap vermeden diğerlerine bakabilirsin.
- **Arkada bekleyen daha riskli istek** öndekinin arkasında kaybolmaz. Küçük ada kaç isteğin
  beklediğini ve bunların kaçının KRİTİK olduğunu söyler (hiç yoksa YÜKSEK): *3 bekliyor · 1
  kritik*. Daha düşük seviyeli bir kartta bir satır aynı şeyi söyler ve **Kritik isteğe git**
  (ya da **Yüksek riskli isteğe git**) butonunu sunar: tek tıklama, en yüksek seviyedeki en eski
  isteği açar. Yalnızca kartı açar — hiçbir şey cevaplanmaz, sıra değişmez; o kartın basılı tutma
  ve tıklama denetimleri her zamanki gibi geçerlidir. Sorular ve planlar toplamda sayılır, risk
  sayımına girmez.
- **"Başka bir oturum bu dosyayı değiştirdi."** Dosya yazacak bir kart, başka bir oturum aynı
  dosyada son beş dakika içinde bir değişikliği bitirdiyse bunu söyler: oturum, ne kadar önce,
  dosya yolu ve kaç oturumun daha değiştirdiği. **Son değişikliği göster**, o oturumun son
  diff'ini salt okunur olarak, şimdi istenenin üstünde açar. Bu bir bilgi notudur, çakışma
  denetimi değildir ve risk seviyesini değiştirmez: Nobi yalnızca kendisine ulaşan olayları
  karşılaştırır (Edit, MultiEdit, Write, NotebookEdit; her olayın kendi klasörüne göre çözülen
  mutlak yollar) ve hiçbir dosyayı okumaz; bu oturumların dışında yapılan bir değişikliği görmez,
  otomatik izin verilen bir istek de notu taşıyacak bir kart açmaz. İki yol güvenilir biçimde
  karşılaştırılamıyorsa hiçbir iddiada bulunulmaz. Böyle bir kartta Reddet'in altındaki gerekçeler arasında **Dosyayı
  yeniden oku ve değişikliği güncel sürüme göre hazırla.** da çıkar — ajana yalnızca bu sözler
  gider, o da sen seçersen.
- **İstek** eksiksiz gösterilir — komut, yazılacak içerikle birlikte dosya yolu (çoklu
  düzenlemenin her düzenlemesi), URL ya da MCP argümanları — ve her bulgunun dayandığı kısım
  vurgulanır. Kutu kaydırılacak kadar uzunsa bunu söyler. Bütün olarak taşınamayacak kadar uzun bir
  istek kesildi diye işaretlenir ve YÜKSEK sayılır.
- **Bulgular** her gerekçeyi seviyesiyle listeler; varsa kural ya da proje notu da çıkar ("Sıkı
  proje" ya da izin vermek isteyip tavana takılan bir kural gibi).
- **İzin ver**, DÜŞÜK ve ORTA için tek tıklamadır. YÜKSEK ve KRİTİK'te buton **Basılı tut · İzin
  ver** olur: çubuk dolana kadar basılı tut. Onay gerçek bir fare tıklaması ister; Enter ya da
  Boşluk tuşu yetmez. Linux'ta YÜKSEK ya da KRİTİK bir kartta İzin ver yoktur: kart nedenini
  söyler; önce **Terminale bırak** (Cursor'da **Cursor'a bırak**), sonra Reddet gelir.
- **Reddet** isteği geri çevirir ve Claude'a söyler; Claude başka bir yoldan devam eder. Yanındaki
  ok, Claude'a iletilen hazır gerekçeleri (Ayarlar → Kurallar'dan düzenlenir) ve **Reddet ve
  Claude'u durdur**'u açar; bu ikincisi Claude'un turunu da bitirir, Claude seni bekler. Codex ve
  Cursor bir hook'tan durdurulamaz; bu yüzden onların kartları yalnızca gerekçeleri sunar, bütün
  gerekçeler silinmişse ok hiç çıkmaz.
- **Bu oturumda … için tekrar sorma** yalnızca otomatik izin tavanının izin verdiği yerde çıkar:
  varsayılan tavanda DÜŞÜK için, *DÜŞÜK + ORTA* tavanında DÜŞÜK ve ORTA için; tavan kapalıyken hiç
  çıkmaz. Kutu neyi kapsadığını söyler — tam olarak bu komut, bu dosyadaki değişiklikler, bu adres
  ya da aynı argümanlarla bu araç — ve o oturumda, Nobi yeniden başlayana kadar geçerlidir. Bir
  komut ya da MCP çağrısı yalnızca izin verildiği klasörde kapsanır: `./build.sh` ya da
  `make install` bir sonraki depoda başka kod çalıştırır. Sonraki her istek yine puanlanır;
  tavanın üstündeki her şey sana geri gelir.
- **Terminale bırak**, soruyu Claude Code'un terminaline geri verir. Bir isteği geri vermek —
  terminale, Cursor'a ya da uygulamaya — o oturumun penceresini de öne getirir (Mac'te belirli bir
  sekmeyi ya da pencereyi değil, uygulamayı); böylece sorunun sorulduğu yere varırsın. Pencere
  bulunamazsa istek yine geri verilir, başka bir şey olmaz.
- **Sonra** (istek beklerken adanın köşesindeki ✕ bir katlama okuna döner), Esc ya da adayı açma /
  kapatma kısayolu kartı kenara koyar: ada küçülür, küçük ada bir isteğin beklediğini söylemeyi
  sürdürür ve istek beklemeye devam eder — süresi işler, dolunca Claude Code her zamanki gibi
  terminalde sorar. Küçük adaya tıklamak kartı geri getirir; kart, ilk geldiği zamanki gibi bir an
  tıklama almaz. Yeni bir istek adayı yeniden açar.

### Sorular, planlar ve toplu onay

<p align="center">
  <img src="docs/media/tr/question.png" width="49%" alt="Soru kartı: Claude'un iki sorusu, seçenekleri, her birinin altında kendi cevabın için bir kutu ve Cevabı gönder">
  <img src="docs/media/tr/plan.png" width="49%" alt="Plan kartı: biçimlendirilmiş metin olarak Claude'un planı, bir not kutusu, Notla geri gönder ve Planı onayla">
</p>

- **Sorular.** Claude çoktan seçmeli bir soru sorduğunda bir ya da birkaç seçenek seç veya kendi
  cevabını yaz ve gönder. Bunları yalnız sen cevaplarsın; hiçbir kural cevaplamaz.
- **Planlar.** Claude bir planı bitirdiğinde onu kartta oku ve **Planı onayla**'ya bas ya da neyin
  değişmesi gerektiğini yazıp **Notla geri gönder**: Claude notu okur ve planlamaya devam eder.
  İkisini de **Ayarlar → Claude Code → Sorular ve planlar**'dan kapatabilirsin.
- **Toplu onay.** İki ya da daha fazla DÜŞÜK istek beklerken bir satır onları listeler ve
  **Hepsine izin ver** seçeneğini sunar: tek bir gerçek tıklama tam olarak listelenen isteklere
  izin verir. Sorular, planlar, dosya yazma ve düzenlemeleri (içerikleri kendi kartlarında) ve
  DÜŞÜK'ün üstündeki hiçbir şey buna dahil olmaz. Geçmiş, bu yolla izin verilen istekleri
  **Toplu izin (düşük risk)** diye işaretler.

<p align="center">
  <img src="docs/media/tr/batch.png" width="49%" alt="DÜŞÜK riskli bir onay kartı ve altında, bekleyen üç düşük riskli isteği listeleyen ve hepsine tek tıkla izin veren satır">
</p>

### Risk seviyeleri

| Seviye | Anlamı | Örnekler |
| --- | --- | --- |
| 🟢 **DÜŞÜK** | Belirgin bir şey yok — bu "güvenli" demek *değildir*. | `npm test`, `git status`, `cargo build --release`, `src/main.ts`'yi düzenlemek, `rm old.log` |
| 🟡 **ORTA** | Bir göz atmaya değer. | `git push origin feature`, `npm i -D left-pad`, `pip install requests`, `gh pr create`, `ngrok http 3000`, `npm config set registry https://…`, `curl -k https://…`, proje klasörü dışına yazmak, `.github/workflows/ci.yml`'yi düzenlemek, `mcp__gmail__send_email` |
| 🟠 **YÜKSEK** | Bilinçli, görünür ya da geri alması zor. Basılı tutarak izin. | `rm -rf node_modules`, `git push --force`, `git reset --hard`, `npm publish`, `schtasks /create …`, `certutil -urlcache …`, `~/.ssh/id_rsa` ya da `.env` okumak, `gh auth token`, `docker compose down -v`, `curl -X DELETE https://…`, `.git/hooks/pre-commit` ya da `.mcp.json` yazmak, izin verdiğinden başkası olmuş bir MCP sunucusu, görünmez Unicode karakterleri |
| 🔴 **KRİTİK** | Geri dönüşü yok ya da klasik bir saldırı kalıbı. Daha uzun basılı tutma. | `curl … \| bash`, `irm … \| iex`, `bash -i >& /dev/tcp/…`, `powershell -enc …`, `Set-MpPreference -DisableRealtimeMonitoring $true`, `vssadmin delete shadows`, `rm -rf ~`, `gh repo delete`, `~/.claude/settings.json` yazmak, aynı istekte bir sırrı okuyup dışarı göndermek |

Linux'ta YÜKSEK ve KRİTİK istekler basılı tutmayla değil, terminalde onaylanır (bkz.
[Linux](#linux)). Seviyelerin adı Nobi'nin konuştuğu dildedir: İngilizcede LOW, MEDIUM, HIGH ve
CRITICAL.

<details>
<summary><b>Risk motoru neye bakar</b></summary>

**Komutlar** (Bash ve PowerShell)

- **KRİTİK** — internetten inen kodu doğrudan çalıştırmak (`curl … | sh`, `bash -c "$(curl …)"`,
  `bash <(curl …)`, `iex (irm …)`, `powershell -c "…"` içinde de) ve web sayfası dışında bir yoldan
  gelen kodu çalıştırmak: bir DNS kaydı (`dig +short TXT … | sh`, `nslookup … | iex`), `finger`, bir
  gist, cmd'nin `for /f` döngüsü; ters kabuk, yani kabuğunu uzaktaki birine açmak
  (`bash -i >& /dev/tcp/…`, `nc -e /bin/sh …`, onu bir sokete bağlayan tek satırlık bir betik);
  kodlanmış ya da base64 ile gizlenmiş komutlar; Defender'ı ya da güvenlik duvarını kapatmak, gölge
  kopyaları ya da olay günlüklerini silmek, `bcdedit`; macOS'ta Gatekeeper'ı
  (`spctl --master-disable`), SIP'i, uygulama güvenlik duvarını ya da karantinayı kapatmak, gizlilik
  izinlerini sıfırlamak (`tccutil reset`) ya da birleşik günlüğü silmek; diski biçimlendirmek ya da
  üzerine yazmak (`diskutil erase…` dahil); bir WSL dağıtımını silmek (`wsl --unregister`); ev
  dizinini, bir sürücüyü ya da kökü silmek; bir GitHub deposunu silmek ya da herkese açmak; Claude
  Code'un izin ya da hook ayarlarını, Codex'in ya da Cursor'un hook ayarlarını Gemini CLI'nin ya da
  Qwen Code'un ayarlarını, Copilot CLI'nin hook klasörünü, Antigravity'nin `hooks.json` dosyasını ya
  da Amp'in ya da OpenCode'un eklenti klasörünü değiştirmek; Nobi'nin kendi dosyalarını,
  programlarını ya da relay'ini değiştirmek — Windows'ta, macOS'ta ve Linux'ta, yazma işini hangi
  komut yaparsa yapsın; Nobi'nin hook'larını kaldırmak (`nobi --remove-hooks`); SSH
  `authorized_keys`'e dokunmak.
- **YÜKSEK** — Nobi'yi kapatmaya ya da kaldırmaya çalışmak; özyinelemeli silme; zorla push, uzak
  depodaki ortak bir dalı silen push (`git push origin --delete main`, `--mirror`), işlenmemiş
  değişiklikleri atan git komutları (`git restore .`, `git checkout -f`, `git clean --force`) ve
  geri alınamaz diğer git işlemleri; paket ya da sürüm yayınlamak ya da yayınlananı geri çekmek
  (`npm unpublish`, `cargo yank`, `gh release delete`); `sudo`, `doas`, `pkexec`, `su`, `runas`,
  `gsudo` ve AppleScript'in `with administrator privileges`'ı; kalıcılık (zamanlanmış görevler, Run
  anahtarları, servisler, başlangıç klasörleri, cron ve `crontab`, kullanıcı birimleri dahil
  systemd, LaunchAgents ve LaunchDaemons, oturum açma öğeleri) ve kalıcı erişim vermek
  (`net user … /add`, `useradd` ya da `usermod -aG sudo` ile yeni kullanıcı ya da yönetici,
  `gh ssh-key add` ile anahtar, `npm owner add` ile paket sahibi); macOS karantina işaretini
  kaldırmak (`xattr -d`); macOS anahtar zincirini okumak (`security find-generic-password`,
  `dump-keychain`); başka pencerelere sahte tıklama ya da tuş gönderen programlar (`xdotool`,
  `ydotool`, `xte`, `xinput create-master`, XTest ya da uinput yükleyen bir betik); bir ajanı
  onayları ya da hook'ları kapalı başlatmak (`claude --dangerously-skip-permissions`,
  `codex --yolo`, `gemini -y`, `qwen -y`, `copilot --allow-all-tools`, `cursor-agent --force`,
  `opencode --auto`, `amp --dangerously-allow-all`, `agy --dangerously-skip-permissions`) ve bir
  ajanın komut satırıyla MCP sunucusu eklemek (`claude mcp add`); git'e komutun seçtiği bir programı
  çalıştırtmak (`git -c diff.external=…`, `git config core.pager …`, `ext::` aktarımı); sahip
  olduğun tüm süreçlere sinyal göndermek (`kill -1`); `mshta`, `regsvr32 /i:`, `certutil -urlcache`
  ya da `bitsadmin /transfer` gibi şüpheli yerleşik Windows araçları ve internetteki bir klasörü ağ
  sürücüsü gibi açmak (`\\host@SSL\…`); PowerShell betik politikasını devre dışı bırakmak; kimlik ve
  sır dosyaları — bir programa `--env-file` ile yüklenen `.env` dahil (program yüklediğini ekrana
  yazdırabilir) — ve bir araca yazdırılan anahtar ya da şifreler (`gh auth token`, `vault kv get`,
  `kubectl get secret … -o yaml`), yalnızca o aracın kendi servisine gitmiyorsa; bilinen veri
  sızdırma servisleri (paste siteleri, istek yakalayıcılar, tüneller, sohbet webhook'ları); aşırı
  geniş izinler (`chmod 777`, `icacls … Everyone:F`, `takeown`); bilgisayarı kapatmak ya da yeniden
  başlatmak; bir veritabanını boşaltmak: SQL ile (`DROP`, `TRUNCATE`, `WHERE`'siz `DELETE` ya da
  `UPDATE`), bir çatının komutuyla (`rails db:drop`, `artisan migrate:fresh`, `supabase db reset`)
  ya da `dropDatabase()` ile; ana makineye uzanan konteynerler (`--privileged`, kökün, bir sistem
  klasörünün ya da ev dizininin bağlanması, motorun soketi, eklenen yetkiler ya da ham disklerle
  Docker, Podman ya da nerdctl), Docker temizlikleri ve `docker compose down -v`; bulutta kaynak
  silmek (`terraform destroy`, `kubectl delete`, `aws … delete-…` ve platformların kendi araçları:
  `railway volume delete`, `fly apps destroy`, `wrangler d1 delete` ve benzerleri); başka bir
  makinedeki web servisinden (`curl -X DELETE`, silen bir GraphQL mutation'ı) ya da GitHub
  API'sinden silme istemek; bir terminali bağlantıyı bilen herkese açmak (`tmate`, `sshx`,
  `ttyd bash`); görünmez ya da yön değiştiren karakterler; uzun boş satır ya da boşluk
  dizileriyle gözden kaçırılan içerik.
- **ORTA** — dışarı veri göndermek (`curl -d`, `nc`, `scp`, uzak bir hedefe `rsync`, FTP,
  `Send-MailMessage`); ortam değişkenlerini dökmek; bir ajanın MCP sunucularının anahtarlarını
  taşıyabilen ayar dosyası (`~/.claude.json`); adına göre veritabanını sıfırlayan bir betik
  (`npm run db:reset`); hedefte dosya silen eşitlemeler (`aws s3 sync --delete`); kayıt defteri
  değişiklikleri ve `setx`; süreçleri zorla ya da adıyla sonlandırmak (`kill -9`, `pkill`,
  `killall`, `taskkill /f`, `Stop-Process`); paket kurmak ya da paket deposundan indirip doğrudan
  çalıştırmak (`npm i`, `npx -y`, `pip install`, `cargo add`, `winget install`, `brew install` …);
  bilgisayarı internete açmak (`ngrok`, `cloudflared tunnel run`, `code tunnel`, `tailscale funnel`,
  `ssh -R`); kurulumları, bir modelin isteklerini ya da bütün trafiği başka bir sunucudan geçirmek
  (`npm config set registry …`, `pip install --index-url …`, `ANTHROPIC_BASE_URL=…`, bir proxy);
  sunucunun sertifikasını denetlememek (`curl -k`, `NODE_TLS_REJECT_UNAUTHORIZED=0`,
  `git config http.sslVerify false`); dinamik kod
  (`iex`, `eval`, `python -c`, `node -e`, `osascript -e`); `git push`; PR ya da issue açmak, yorum
  yazmak, gist oluşturmak gibi GitHub'da herkesin göreceği işlemler; Claude Code ayarlarına
  dokunmak; çok uzun komutlar.
- **DÜŞÜK**, bağlam için — ağ erişimi, tek tek dosya silmek ya da taşımak, git geçmişini yeniden
  yazmak.

Komut, içinde kelime aranarak değil komut olarak okunur: `git commit -m "graceful shutdown"`,
`npm publish --dry-run`, `cat .env.example` ve `curl … | python3 -m json.tool` (indirileni
çalıştırmıyor, veri olarak okuyor) DÜŞÜK kalır; kendi API'ni denediğin
`curl -X DELETE http://localhost:3000/…` ve kendi kaydını gösterdiğin
`npm config set registry http://localhost:4873` da öyle. Dosya yazan bir komut — yönlendirme, `tee`, `cp`,
`curl -o`, `sed -i`, tek satırlık bir betik — o yola yapılan dosya yazımı gibi değerlendirilir.

**Dosya yazma** — yollar önce oturumun klasörüne göre çözülür; böylece `.claude//settings.json`,
`./.git/hooks/pre-commit` ya da `../../usr/local/bin/git` düz yazılışlarıyla aynı kurallara takılır,
`~/../../etc/cron.d/x` ya da `$HOME/../..` da gerçekte vardığı yere sayılır. Claude Code ayar
dosyaları (`~/.claude` içinde ya da `CLAUDE_CONFIG_DIR`'in gösterdiği klasörde), Codex'in ve
Cursor'un hook dosyaları, Gemini CLI'nin ve Qwen Code'un `settings.json` dosyaları, Copilot CLI'nin
hook klasöründeki dosyalar, Antigravity'nin `hooks.json` dosyası, Amp'in ve OpenCode'un eklenti
klasörleri, Nobi'nin kendi dosyaları ve `~/.ssh` altındaki her şey için KRİTİK; Claude Code hook,
agent, komut, skill ve eklentileri (Gemini CLI'nin ve Qwen Code'un komut ve eklentileri, bir
projenin `.opencode` ya da `.amp` eklentileri ve `.github/hooks` da), `.mcp.json`, git hook'ları ve
git ayarı, kabuk profilleri, başlangıç klasörleri ve LaunchAgents, sistem dosyaları, sır dosyaları
(macOS anahtar zinciri dahil) ve özel anahtar, ters kabuk ya da görünmez karakter içeren içerik için
YÜKSEK; CI iş akışları, `CLAUDE.md` (ve `AGENTS.md`, `GEMINI.md`), kurulum betikleri (`postinstall`
ve bir `package.json`'daki `prepare`), koda gömülmüş görünen sırlar ve proje klasörü dışındaki her
şey için ORTA; `package.json`, `Cargo.toml` ya da `Dockerfile` gibi build dosyaları için DÜŞÜK.
`.env.example` gibi şablonlar yol kurallarını tetiklemez.

**Dosya okuma** — sırlar için YÜKSEK (SSH anahtarları, `.env`, kimlik dosyaları, bulut ve Kubernetes
ayarları, tarayıcı çerezleri ve kayıtlı girişler), MCP sunucularının anahtarlarını taşıyabilen ajan
ayarları için ORTA (`~/.claude.json`, `.cursor/mcp.json`).

**Web** — bilinen veri sızdırma servisleri için YÜKSEK, çıplak IP adresleri ve çok uzun sorgu
dizgileri için ORTA, şifresiz `http://` için DÜŞÜK.

**MCP araçları** — araç adının (sunucu adından sonraki) kelimelerine bakılır: silme, kaldırma, çöpe
atma, yok etme, düşürme, temizleme, sıfırlama, sonlandırma, iptal gibi bir şey söylüyorsa (delete,
remove, trash, destroy, drop, purge, wipe, terminate, revoke…) YÜKSEK; bir şey gönderiyor,
yayınlıyor, itiyor, oluşturuyor, güncelliyor, yüklüyor, ödüyor, dağıtıyor, taşıyor ya da
çalıştırıyorsa ORTA; gerisi DÜŞÜK. Argümanları da denetlenir: bir komut, bir URL, bir dosya yolu ya
da SQL (`execute_sql` çağrısındaki `DROP TABLE`, `TRUNCATE users` ya da `WHERE`'siz bir `UPDATE`
YÜKSEK). Nobi'nin tanımadığı bir araç bütün argümanlarıyla gösterilir ve eşleştirilir.

**Görünmez karakterler** — görünmez ya da yön değiştiren bir karakter nerede olursa olsun YÜKSEK:
bir komutta, yazılan içerikte, bir dosya yolunda ya da glob'da, bir web adresinde ya da aramada,
ya da bir aracın argümanlarında. İşi olan birkaçı (bir emojinin ya da Farsça bir kelimenin içindeki
birleştirici, bir emojinin seçicisi, İngiltere, İskoçya ve Galler bayrakları) sıradan metindir.

**Birleşimler** — aynı istekte bir sır ve dışarı giden bir yol varsa KRİTİK; sır gövdede de olsa
adreste de olsa (`curl "https://…/?k=$(cat ~/.ssh/id_rsa)"`). Sığması için kesilmek zorunda kalınan
bir istek YÜKSEK; motorun tamamını okuyamayacağı kadar karışık bir komut da YÜKSEK (hepsini kendin
kontrol et). Bu üçü kapatılamaz, onları oluşturan kategoriler kapatılsa bile; diğer bütün
kategoriler **Ayarlar → Güvenlik → Risk kategorileri**'nden tek tek kapatılabilir. Aynı sayfada, her
araç için bir isteği motorun yapacağı gibi puanlayan bir test alanı da var.

</details>

### Kurallar, proje güveni ve tavan

<p align="center">
  <img src="docs/media/tr/settings-rules.png" width="720" alt="Ayarlar'daki Kurallar sayfası: her biri aracı, deseni ve eylemiyle numaralı kurallar ve altında proje güveni bölümünün başı">
</p>

Kurallar, kart gösterilmeden önce yukarıdan aşağı denenir; ilk eşleşen kazanır — bir yolun
çözülmesi reddetme kuralını hiçbir zaman bir soruya çevirmesin diye tek bir istisnayla: eşleşen ilk
kural bir dosya yolunu yalnızca vardığı yerle (yazıldığı hâliyle değil) ya da bir MCP aracının
argümanlarındaki bir yolu yalnızca tek başına yakalamışsa ve reddetmiyorsa, aşağıda isteği kapsayan
bir reddetme kuralı karar verir (kural test alanındaki not ikisinin de adını verir).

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

- **İle başlar** bir kelime sınırında biter: `npm test`, `npm test -- --watch` ile eşleşir,
  `npm testing` ile eşleşmez.
- **Glob** (`*` ve `?`) satır sonlarının da üstünden geçer; böylece komuta eklenen bir satır sonu
  bir yasak kuralını atlatamaz. Düzenleyici glob ve regex desenlerini kuralların kullandığı motorla
  denetler ve hatalı yeri gösterir.
- **İzin veren ya da seviyeyi düşüren bir kural tek bir komutu kapsar.** *İle başlar*, *içerir*,
  glob ya da boş desenle kurulan bir izin kuralı (ya da seviyeyi düşüren bir kural), komut desenin
  kendisinin içerdiğinden fazla komut çalıştırıyorsa eşleşmez: satır sonu, `;`, `&&`, `||`, `|`,
  `&`, ters tırnak, `$(`, `<(` ve `>(` ya da PowerShell, fish ve zsh'in içinde komut çalıştırdığı
  ayraçlar — `( )`, `@( )`, `{ }`, `=( )` ve glob niteleyicileri; böylece `npm test` yanında
  `(iwr …)` taşıyamaz. Regex ile kurulan bir izin kuralı yalnızca eşleştiği kısmı kapsar, komutun
  onun ötesinde çalıştırdığı hiçbir şeyi kapsamaz: `^git status`, `git status; rm -rf ~`'a izin
  vermez. *Tam eşit* desenler tam olarak yazdıklarını söyler; yasaklayan, her zaman sorduran ve
  seviyeyi yükselten kurallar her yerde eşleşir.
- **Boş desen** o aracın her isteğiyle eşleşir ("MCP araçları için her seferinde sor" şablonu buna
  dayanır); her araç için boş desenli bir kuralı kaydetmeden önce düzenleyici seni uyarır.
- **Bir yol, vardığı yer sayılır.** Nobi bir yolun gerçekte nereye vardığını çıkarır: `..`, `.`,
  `~` ve `$HOME` (`%USERPROFILE%`) çözülür, göreli yollar oturumun klasöründen başlar. Bir dosya
  için izin veren ya da seviyeyi düşüren bir kural (ve bir "tekrar sorma" izni) yolla hem yazıldığı
  hâliyle hem de vardığı yerle eşleşmek zorundadır; böylece `..` bir kuralın gösterdiği klasörden
  dışarı tırmanamaz: `Write /work/app/*`, `/work/app/../../etc/hosts`'u kapsamaz; `Write ~/*` da
  aslında `/etc/x` olan `~/../../etc/x`'i kapsamaz. Nobi'nin yerini bilemediği bir klasörün
  (başka bir kullanıcının `~bob`'u, `%APPDATA%`) üstüne tırmanan bir yol böyle bir kuralla asla
  geçmez. Yasaklayan, her zaman sorduran ve seviyeyi yükselten kuralların ise yolla yazıldığı ya da
  vardığı hâliyle eşleşmesi yeter; böylece klasörlerine tırmanarak giren bir yolu da yakalarlar ve
  projeye göre yazılmış böyle bir kural (`src/secrets/*`) aynı dosyayı tam yoluyla yazıldığında da
  yakalar. Bu kurallar yolun şu başka yazılışlarıyla da eşleşir: baştaki fazladan eğik çizgiler
  (`//etc/x`), Linux'ta bir sürecin kök klasörü (`/proc/self/root/etc/x`), macOS'ta `/private/etc/x`,
  Windows aygıt ve nesne yöneticisi yolları (`\\?\C:\x`, `\\.\C:\x`, `\??\C:\x`,
  `\\?\UNC\sunucu\paylasim\x`), bu bilgisayarın yönetim paylaşımları (`\\localhost\C$\x`,
  `\\127.0.0.1\C$\x`), Windows adlarının sonundaki nokta, boşluk ve `::$DATA` (`C:\Windows.\x`) ve
  kuralın adını verdiği bir klasörün ya da dosyanın 8.3 kısa adı (`C:\Program Files\*` için
  `C:\PROGRA~1\x`). Başkası değil: bağlantılar (symlink), junction'lar, bağlama noktaları, subst
  sürücüleri, bilgisayarın kendi adıyla ulaşılan paylaşımlar ve kuralın adını vermediği klasörlerin
  kısa adları izlenmez; bir komut kuralı da komutun metniyle yazıldığı gibi eşleşir. Göreli bir yol
  için "tekrar sorma" izni yalnızca o dosyayı kapsar, başka bir klasördeki aynı adı değil; bir Glob
  isteği de klasörünün altına yazılmış deseniyle (`/work/app/src/**/*.rs`) gösterilir ve
  eşleştirilir.
- **Bir MCP aracının yolları da sayılır.** Bir MCP aracına (ya da Nobi'nin tanımadığı bir araca)
  yazılmış kural, argümanlarla yazıldıkları gibi, bütün olarak eşleşir. Deseni olan, izin veren ya
  da seviyeyi düşüren bir kural, argümanlardaki bir yol `..` ile yukarı çıkıyorsa geri çekilir
  (`file://` adresi gösterdiği yol olarak okunur, `%2e%2e` dahil): `mcp__filesystem__*` için
  `/work/app/` içeren kuralı `{"path": "/work/app/../other/x"}` isteğini kapsamaz, o istek sana
  gelir. Yasaklayan, her zaman sorduran ve seviyeyi yükselten kurallar argümanlardaki her yolla tek
  başına da eşleşir — yazıldığı gibi, vardığı yerde ve yukarıdaki başka yazılışlarıyla — böylece
  `/etc/*`, `{"path": "/work/app/../../etc/hosts"}` isteğini yakalar. Boş desenli bir kural,
  eskisi gibi aracın her isteğini kapsar.

</details>

Şablonlar iyi bir başlangıç: `npm test`'e ve salt okuyan git komutlarına izin ver, force push'u
ve paket yayınlamayı yasakla, Claude'un `.env` dosyalarını Read ile okumasını engelle (başka
yollar yine karta gelir: motor onları YÜKSEK sayar), `rm -rf`'yi her zaman KRİTİK say, MCP
araçları için her seferinde sor.

**Proje güveni** (Ayarlar → Kurallar) — *güvenilir*: DÜŞÜK istekler tavan izin veriyorsa
kendiliğinden geçer; *normal*: varsayılan; *sıkı*: her istek bir seviye yüksek sayılır (ORTA
YÜKSEK'e, YÜKSEK KRİTİK'e çıkar). İç içe klasörlerde en özel olan geçerlidir; aynı klasör için
iki kayıt (`/w/app` ve `/w/app/`) sıraları ne olursa olsun daha sıkı olan sayılır. Tırnak ya da
boşluklarla yapıştırılan veya içe aktarılan bir klasör (`"C:\src\app"`) önce temizlenir.
`/srv/App` ile `/srv/app`'in iki ayrı klasör olduğu Linux'ta güven — ve bir klasörde izin veren ya
da riski düşüren bir kural — yalnızca tam yazıldığı gibi büyük/küçük harfli klasör için geçerlidir;
sıkılık ve reddeden, soran ya da riski yükselten bir kural her yazılışı kapsar.

**Otomatik izin tavanı** (Ayarlar → Güvenlik) — *Kapalı*, *Sadece DÜŞÜK* (varsayılan) ya da
*DÜŞÜK + ORTA*. Kuralların, güvenilir projelerin ve oturum izinlerinin sensiz onaylayabileceği en yüksek riski
belirler. YÜKSEK ve KRİTİK asla otomatik onaylanmaz: sınır Rust'ta durur ve elle düzenlenmiş bir
ayar dosyası onu kaldıramaz.

### Geçmiş

<p align="center">
  <img src="docs/media/tr/settings-history.png" width="720" alt="Ayarlar'daki Geçmiş sayfası: kayıt anahtarı ve dosya boyutu, son 30 günün toplamları ve günlük kararlar grafiğinin başı">
</p>

Her izin isteği kayda geçer: ne zaman, hangi proje ve araç, hedef (en fazla 4.000 karakter, sırlar
maskeli), risk ve bulgular, karar, kararı kimin verdiği ve ne kadar sürdüğü — süresi dolan,
terminale giden ya da cevabı Claude Code'a hiç ulaşmayan istekler dahil. Arayabilir (`İ`, `I`, `ı`
ve `i` aynı harf sayılır; `İNFRA` yazınca `infra-scripts` de bulunur), filtreleyebilir, günlük
grafiklere — gün, yaz saati geçişleri dahil senin yerel takvim günündür — ve en sık görülen
projelere, bulgulara ve araçlara bakabilirsin; eşleşen her şeyi CSV ya da JSON olarak dışa
aktarabilirsin. CSV virgülle ya da — noktalı virgül bekleyen dillerdeki tablo programları için
(örneğin Türkçe Excel) — noktalı virgülle ayrılır ve açması güvenlidir: formül gibi okunacak
hücreler etkisiz hâle getirilir.

Geçmiş, Nobi'nin veri klasöründeki `audit.jsonl` dosyasında durur (bkz.
[Geliştirme](#geliştirme)); dosya 10 MB'a ulaşınca (ayarlanabilir) eski kayıtlar `audit.1.jsonl`'e
taşınır. **Ayarlar → Geçmiş**'ten kapatılabilir ya da temizlenebilir. Bozuk bir satır dosyanın
tamamını değil yalnız kendini kaybettirir; macOS ve Linux'ta dosyayı yalnız senin hesabın okuyabilir.
Unix izinleri olmayan bir dosya sistemi (FAT, exFAT, bazı ağ paylaşımları) bunun dışındadır: orada
Nobi klasörü olduğu gibi kullanır ve bunu kayıt dosyasına yazar.

### Kısayollar

| Eylem | Varsayılan |
| --- | --- |
| Adayı aç ya da kapat | `Ctrl+Alt+N` |
| Karttaki isteği reddet | `Ctrl+Alt+D` |
| Karttaki isteğe izin ver | Atanmamış — sadece DÜŞÜK riskli istekler |
| Rahatsız etmeyi aç / kapat | Atanmamış |
| Asistanı aç | `Ctrl+Alt+Space` |

Mac'te Ctrl, ⌃ Control; Alt, ⌥ Option tuşudur. Kısayollar her pencerede çalışır (Linux'ta bir
Wayland oturumunda yalnız bir X11 penceresi odaktayken). Her program klavye vuruşu taklit edebilir;
bu yüzden izin kısayolu varsayılan olarak kapalıdır ve — Rust tarafından zorlanarak — risk motorunun
kendisinin DÜŞÜK'ün üstünde bulduğu hiçbir şeyi, bir kural onu ne yapmış olursa olsun, ve önünde
olmayan bir kartı onaylamaz: ada küçükken, sessizken ya da başka bir görünümdeyken ilk basış kartı
açar, ikincisi izin verir. **Ayarlar → Bildirimler**'den değiştirebilirsin. Windows'ta ve Linux'ta
bir harf, klavye düzeninin tuşun üstüne yazdığı harftir; macOS ise kısayolu tuşun yerine bağlar, bu
yüzden orada harfler ABD klavyesindeki adlarıyla görünür.

### Sessizlik

**Rahatsız etme** (adadaki ay butonu, tepsi menüsü ya da kısayol), **sessiz saatler** (örneğin
23:00–08:00) ve **tam ekranda sessiz** (varsayılan olarak açık; oyun, sunum ve tam ekran video
için). Sessizken ses çalmaz, bildirim gelmez, ada kendiliğinden açılmaz — ama istekler yine sıraya
girer ve kompakt ada bekleyen bir istek olduğunu söyler. Başlangıcı ve bitişi aynı olan sessiz
saatler hiç sessizlik demektir; bütün gün sessizlik için Rahatsız etme'yi kullan.

## Güvenlik modeli

> [!IMPORTANT]
> Nobi ikinci bir göz, bir sandbox değil. Risk motoru sezgisel kurallardan oluşur: bariz olanı ve
> klasik olanı yakalar, kararlı bir saldırgan onu atlatabilir; DÜŞÜK "belirgin bir şey yok"
> demektir, asla "güvenli" değil.

Kattığı şey görünürlük, tehlikeli işlerde bilinçli bir yavaşlama ve okuyabileceğin gerekçelerdir.

<p align="center">
  <img src="docs/media/tr/settings-security.png" width="720" alt="Ayarlar'daki Güvenlik sayfası: her risk seviyesinin ne istediğiyle otomatik izin tavanı (YÜKSEK ve KRİTİK her zaman seni ve basılı tutmayı ister) ve risk motoru test alanı">
</p>

Özen gösterdiği şeyler: kart tam olarak neyin çalışacağını gösterir; YÜKSEK ve KRİTİK onaylar
Rust'ın zorladığı bir basılı tutma ister; onaylar "İzin ver" butonunun üzerinde yapılmış fiziksel
bir fare tıklamasından gelmelidir — bir tıklama, bir onay, az önce açılmış bir kartta asla — yani
bir betik ajan adına "İzin ver"e basamaz (Linux'ta X11 bir programın gerçek fare üzerinden
tıklamasına izin verdiği için bu denetim orada yalnızca bir yavaşlatıcıdır; YÜKSEK ve KRİTİK
istekler orada terminalde onaylanır); bağladığın telefon yalnızca DÜŞÜK ve ORTA'ya, o da yalnızca onu
eşleştiren kişi basarsa izin verebilir; relay ile uygulama sadece senin hesabının açabildiği bir
named pipe (Windows) ya da Unix soketi (macOS, Linux) üzerinden konuşur ve relay karşı uçtaki
uygulamanın senin hesabınla çalıştığını denetler; Nobi'nin kendi dosyalarını değiştirmek,
relay'ini değiştirmek ya da hook'larını kaldırmak her sistemde KRİTİK sayılır; geçmiş sırları
maskeler, CSV dışa aktarımı formül enjeksiyonuna karşı korumalıdır.

Yapamadıkları: zaten senin hesabınla çalışan bir zararlıyı durdurmak, terminalde verdiğin onayları
görmek ya da her sahte girdiyi gerçeğinden ayırmak. Tehdit modelinin tamamı ve bir güvenlik
açığını nasıl bildireceğin için [SECURITY.md](SECURITY.md)'ye bak.

## SSS

<details>
<summary><b>Claude Code'u yavaşlatır ya da bloklar mı?</b></summary>

Hayır. Relay küçük, yerel bir program: bağlanır, olayı teslim eder ve çıkar; kesin 2 saniyelik
bir bütçesi vardır, pratikte çok daha azını kullanır (**Sağlık testi** senin makinendeki
gidiş-dönüş süresini gösterir). Nobi çalışmıyorsa relay hemen çıkar. Sadece izin istekleri
bekler; o da sadece kart gerçekten ekranındayken ve terminal devralmadan önce en fazla 110 saniye.
Paket denetimi açıkken bir şey kuran istek, kartı açılmadan önce bu sürenin en çok 3 saniyesini kayıt
sunucularını bekleyerek geçirir.

</details>

<details>
<summary><b>Bir yere veri gönderiyor mu?</b></summary>

Nobi telemetri, hata raporu ya da hesap kullanmaz. **Ayarlar → Mesaj Atölyesi**'nde Ollama varsayılan olarak yerel servise bağlanır; **cloud** etiketli Ollama modelleri
taslağı dışarı iletebilir. OpenAI'yi seçip **Mesajı iyileştir** dediğinde yalnızca o anki taslak
OpenAI API'sine gönderilir. Nobi mesajı ajana iletmez ve geçmişe kaydetmez. Asistanın
**Burada sor** seçeneği aynı sağlayıcıyı kullanır; hava durumu kartı da seçtiğin şehri Open-Meteo'ya
sorar; **Ayarlar → Hakkında**'daki **Güncellemeleri denetle** de bastığında, ya da açarsan günde bir
kez, GitHub'a son sürümü sorar; yeni sürüm yalnızca **Şimdi güncelle** dediğinde iner. Paket denetimini açarsan paketler adlarıyla paket kayıtlarına ve OSV'ye sorulur. Bir telefon
bağlarsan cevaplanmayan istekler, gizli değerler çıkarılarak, Telegram üzerinden ona gider. Hepsini
[gizlilik politikası](PRIVACY.md) sayar.

</details>

<details>
<summary><b>Nobi kapalıysa, duraklatılmışsa ya da çökerse ne olur?</b></summary>

Claude Code ve Codex, Nobi hiç kurulmamış gibi devam eder: dinleyen kimse yoksa (ya da ada
duraklatılmışsa) relay çıktı vermeden çıkar ve terminalde sorarlar. Cursor sana kendisi sorar,
yalnızca gösterilen ajanlar ise Nobi'yi hiç beklemez. Engelleyen tek durum, relay'i hiç çalışamayan
bir Cursor hook'udur — bkz. [Kaldırma](#kaldırma).

</details>

<details>
<summary><b>Kaldırınca ne olur?</b></summary>

Windows'ta kaldırma programı `nobi.exe --remove-hooks` komutunu çalıştırır; bu da
`~/.claude/settings.json`'dan, Codex'in ve Cursor'un `hooks.json` dosyalarından, Gemini CLI'nin ve
Qwen Code'un `settings.json` dosyalarından ve Antigravity'nin `hooks.json` dosyasından sadece
Nobi'nin girdilerini siler, yalnızca Nobi'nin olan dosyaları (Copilot CLI'deki `nobi.json`, Amp ve
OpenCode eklentileri) da kaldırır — her dosyanın yanına tarihli bir yedek bırakarak — ve başka
hiçbir şeye dokunmaz. Mac'te ve Linux'ta bunu senin yerine yapacak bir kaldırma programı yok;
uygulamayı silmeden önce aynı komutu çalıştır (ya da bağlantıları Ayarlar'dan kaldır). Bkz.
[Kaldırma](#kaldırma).

</details>

<details>
<summary><b>macOS'ta çalışır mı? Linux'ta?</b></summary>

İkisinde de evet. macOS 11 ve üstünde ada menü çubuğunun altında, hiç odak çalmayan bir panel
olarak durur; tam ekranda sessizlik çalışır; **Pencereye git** belirli bir pencereyi değil oturumun
uygulamasını öne getirir. Linux'ta ada X11'de (bir bileşikleştiriciyle) ya da XWayland üzerinden
Wayland'de çalışır; Wayland'de genel kısayollar, **Pencereye git** ve tam ekranda sessizlik yalnız
X11 pencerelerini görür. Medya kartı MPRIS destekleyen her oynatıcıyla çalışır. Linux'ta YÜKSEK ve
KRİTİK istekler adada değil, terminalde onaylanır.

</details>

<details>
<summary><b>macOS neden açmayı reddediyor?</b></summary>

Sürümler henüz Apple tarafından onaylanmıyor (notarize edilmiyor). SHA-256'yı doğrula, sonra bir
kereliğine **Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç** ile aç.
[Kurulum kılavuzu](docs/kurulum.md#macos) adım adım anlatıyor.

</details>

<details>
<summary><b>SmartScreen ya da Defender neden uyarıyor?</b></summary>

Kurulum dosyası henüz kod imzalı değil, bu yüzden SmartScreen'de itibarı yok. SHA-256'yı sürümle
karşılaştır, ardından **Ek bilgi → Yine de çalıştır**'ı seç. Microsoft Defender bir sürümü
işaretlerse lütfen [bir issue aç](https://github.com/tahap0l/nobi/issues); dosyayı Microsoft'a
yanlış pozitif olarak bildirmek de işe yarar.

</details>

<details>
<summary><b>VS Code, Cursor, Windows Terminal, Terminal.app ya da iTerm2 ile çalışır mı?</b></summary>

Evet. Nobi doğrudan Claude Code'a bağlandığı için oturumun nerede çalıştığı fark etmez.
**Pencereye git**, oturumun süreç zincirini izleyerek yaşadığı pencereyi (Mac'te uygulamayı)
bulur; bulamazsa proje klasörünü açar.

</details>

<details>
<summary><b>Claude kendi isteklerini Nobi üzerinden onaylayabilir mi?</b></summary>

Ada üzerinden hayır: onaylar fiziksel bir tıklamadan gelmeli, izin kısayolu varsayılan olarak
kapalı ve sadece DÜŞÜK risk için, YÜKSEK ve KRİTİK ise basılı tutma istiyor — Linux'ta, bir program
gerçek fare üzerinden tıklayabildiği için, bunlar adada hiç onaylanamıyor. Ama onaylanmış bir
komutun başlattığı her şey senin yetkilerinle çalışır ve örneğin Claude Code'un ayarlarını,
Nobi'nin kendi ayarlarını değiştirebilir ya da hook'larını kaldırabilir — tam da bu yüzden böyle
istekler KRİTİK sayılır. Ayrıntılar [tehdit modelinde](SECURITY.md).

</details>

<details>
<summary><b>Claude masaüstü uygulamasında zaten izin verdiğim komutlar neden adayı bekliyor?</b></summary>

Masaüstü uygulaması Claude Code'un `PermissionRequest` hook'unu hiç çalıştırmaz; bu yüzden Nobi,
uygulamanın kendi izin denetiminden önce gelen ve Claude'daki izin listeni göremeyen `PreToolUse`
üzerinden sorar. Kimsenin cevaplamadığı bir istek en fazla 108 sn bekler, sonra uygulama normalde
nasıl karar verecekse öyle karar verir. Böyle bir oturumu başında kimse olmadan bırakmadan önce
Nobi'yi duraklat ya da DÜŞÜK istekleri güvenilir bir proje veya kurallarla geçir. Plan modunda
Claude Code bir hook'un komutlara ve düzenlemelere verdiği onayı yok saydığından Nobi onları
uygulamaya bırakır; Claude'un soruları ve planı yine adaya gelir.

</details>

## Kaldırma

Nobi'nin hook'ları başka programların ayar dosyalarında durur: Claude Code için
`~/.claude/settings.json`, bağladıysan Codex'in `hooks.json` dosyası (`$CODEX_HOME` içinde ya da
`~/.codex` altında), `~/.cursor/hooks.json`, Gemini CLI'nin `settings.json` dosyası
(`$GEMINI_CLI_HOME/.gemini` içinde ya da `~/.gemini` altında) , Qwen Code'un `settings.json`
dosyası (`$QWEN_HOME` içinde ya da `~/.qwen` altında) ve Antigravity'nin
`~/.gemini/config/hooks.json` dosyası. Copilot CLI, Amp ve OpenCode'da ise aracın klasöründe
Nobi'nin kendi dosyası durur: `~/.copilot/hooks/nobi.json` (tanımlıysa `$COPILOT_HOME` içinde),
`amp/plugins/nobi.ts` ve `opencode/plugins/nobi.js` (ikisi de `$XDG_CONFIG_HOME` içinde ya da
`~/.config` altında).

> [!WARNING]
> Uygulamayı silmeden önce bu hook'ları çıkar. Relay yerinde durduğu sürece unutulan bir hook zarar
> vermez: Claude Code ve Codex her zamanki gibi sorar, Cursor sana kendisi sorar, Gemini CLI ve
> Qwen Code da devam eder. Ama relay silinince Claude Code her adımda bir hook hatası bildirir
> (Gemini CLI bir uyarı); Cursor ise — Nobi izin hook'larını güvenli tarafta kapanacak
> (fail-closed) biçimde kurduğu için — girdiler kaldırılana kadar her kabuk ve MCP komutunu
> engeller.

`nobi --remove-hooks` bu dosyalardan yalnızca Nobi'nin kendi girdilerini kaldırır, yalnızca
Nobi'nin olan üç dosyayı da siler; diğer ayarlara ve başka araçların hook'larına dokunmaz, her
dosyanın yanına tarihli bir yedek bırakır (`settings.json.bak-…`, `hooks.json.bak-…`,
`nobi.json.bak-…`). Nobi'nin adlarından birini taşıyan ama Nobi'nin yazmadığı bir dosya yerinde
kalır. Fark göstermez — kaldırma programının komutudur — ama
macOS'ta ve Linux'ta terminalde her dosya için bir satır yazar; temizleyemediği bir dosya olursa da
1 koduyla çıkar. Windows'ta konsolu yoktur: neyi kaldırdığı ya da kaldıramadığı
`%LOCALAPPDATA%\Nobi\nobi.log` dosyasına yazılır, çıkış kodunu da kaldırma programı okur. (Bir
ajan onu çalıştırmak isterse Nobi bunu KRİTİK sayar: onu yalnız sen çalıştırmalısın.) Her
değişikliği incelemek istersen **Ayarlar → Claude Code → Kaldır…**, **Ayarlar → ChatGPT →
Bağlantıyı kaldır…** ve **Ayarlar → Diğer ajanlar → Bağlantıyı kaldır…** düğmelerini kullan.

### Windows

**Ayarlar → Uygulamalar → Yüklü uygulamalar**'ı (Windows 10'da **Uygulamalar ve özellikler**)
aç, **Nobi**'yi bul ve **Kaldır**'ı seç. Kaldırma programı:

1. Nobi açıksa kapatmanı ister — orada **İptal** her şeyi olduğu gibi bırakır;
2. bağladığın her ajanın dosyalarında `nobi.exe --remove-hooks` (yukarıda) çalıştırır;
3. uygulamayı, relay'i (`%LOCALAPPDATA%\Nobi\bin`), kayıt dosyasını, **Windows açılınca
   başlat**'ı ve [ChatGPT Web köprüsünü](integrations/chatgpt-web/README.tr.md) kurduysan onun
   Chrome ve Edge'deki kaydını kaldırır (eklentinin kendisini tarayıcıdan sen kaldırırsın).

Hook'lar kaldırılamazsa relay ve kayıt dosyası yerinde kalır; böylece bağladığın ajanlar
çalışmaya devam eder ve bir mesaj hangi girdileri elle sileceğini söyler.

Tercihlerin ve ajandan (`%APPDATA%\Nobi`) ve geçmişin (`%LOCALAPPDATA%\Nobi\audit.jsonl`) yerinde
kalır; yeniden kurarsan kaldığın yerden devam edersin. Bunları da silmek için kaldırma programında
**Uygulama verilerini sil** kutusunu işaretle — Nöbetçi'den geçtiysen bu, Nobi'nin başladığı Nöbetçi
verisi kopyasını da (`%APPDATA%\Nobetci`, `%LOCALAPPDATA%\Nobetci`) siler; yeter ki hâlâ kurulu bir
Nöbetçi olmasın. Kurulu sürümün üstüne Nobi'nin daha yeni bir sürümünü (3.0 ve sonrası) — ya da
2.4.1'den yeni bir kurulum programıyla daha eski bir sürümü — kurmak kaldırma değil güncellemedir:
hook'lar, **Windows açılınca başlat** ve veriler kalır. 2.4.1'e ya da daha eskisine dönüp bunları
korumak için onun kurulum programının gösterdiği sayfada **Kaldırma işlemini gerçekleştirme**'yi seç
([ayrıntılar](docs/kurulum.md#8-güncelleme)).

### macOS

1. Terminal'de `/Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks` çalıştır — ya da
   yukarıdaki gibi her bağlantıyı Ayarlar'dan kaldır.
2. **Oturum açınca başlat** açıksa **Ayarlar → Genel**'den kapat.
3. Nobi'den menü çubuğundan çık ve onu Uygulamalar'dan Çöp Sepeti'ne taşı.

Tercihlerin, ajandan, geçmişin ve relay `~/Library/Application Support/Nobi` klasöründe kalır;
bunların da gitmesini istiyorsan o klasörü de sil. Nöbetçi'den geçtiysen onun verisi
`~/Library/Application Support/Nobetci` klasöründe kalır: 1. adımdan sonra (o adım Nöbetçi'nin eski
hook girdilerini de çıkarır) onu da sil.

### Linux

1. `nobi --remove-hooks` (`.deb`) ya da `./Nobi-x.y.z-linux-amd64.AppImage --remove-hooks`
   çalıştır — ya da yukarıdaki gibi her bağlantıyı Ayarlar'dan kaldır.
2. **Oturum açınca başlat** açıksa **Ayarlar → Genel**'den kapat
   (`~/.config/autostart/Nobi.desktop` dosyasıdır).
3. Nobi'den tepsiden çık, sonra `sudo apt remove nobi` çalıştır ya da AppImage'ı sil. Paket
   yöneticisi root olarak çalışır ve hook'ları senin ev klasöründen çıkaramaz; 1. adımın önce
   gelmesi bu yüzden.

Ayarlar ve ajanda `~/.config/nobi`, geçmiş, kayıt dosyası ve relay `~/.local/share/nobi`,
soketin klasörü `~/.local/state/nobi`, pencerenin WebView verisi
`~/.local/share/io.github.tahap0l.nobi` altında kalır; hiç iz kalmasın istiyorsan dördünü de sil.
Nöbetçi'den geçtiysen 1. adımdan sonra onun aynı yerlerdeki `nobetci` klasörlerini (ve
`~/.local/share/io.github.tahap0l.nobetci` klasörünü) de sil.

## Geliştirme

```powershell
npm run dev          # önce relay'i derler (Rust gerekir), sonra sadece arayüz, tarayıcıda, demo verilerle
npx vite             # relay'i derlemeden aynı tarayıcı önizlemesi: Rust gerekmez
npm run tauri dev    # gerçek uygulama, canlı yenilemeyle
npm test             # Rust testleri
npm run lint         # clippy (uyarılar hata sayılır) ve TypeScript tip denetimi
npm run pack         # Windows kurulum dosyası, release\ klasörüne
npm run pack:store:offline # Store uyumlu çevrimdışı Windows paketi, release/store\ klasörüne (imzasız)
npm run pack:mac     # macOS disk görüntüsü (universal), release/ klasörüne
npm run pack:linux   # .deb ve AppImage, release/ klasörüne
```

<details>
<summary><b>Geliştirme sunucusundaki demo sayfaları</b></summary>

- `http://127.0.0.1:1420/?demo=critical` adayı sahte oturumlar ve isteklerle gösterir. Diğer
  demolar: `low`, `medium`, `package`, `mcp`, `phone`, `write`, `hidden`, `deny-menu`, `batch`, `review`, `question`, `plan`,
  `overview`, `session`, `assistant`, `launch`, `compact`, `empty`, `tour`, `mascots`, `activities`,
  `reactions`, `installer-art`. Adada başka bir maskotu görmek için `&theme=wolf` (ya da başka bir
  maskot) ekle.
- `http://127.0.0.1:1420/?demo=review&lang=tr` elle denemek için olanı: üç oturum, önde DÜŞÜK bir
  istek ve sırada üçüncü bekleyen KRİTİK bir istek, bir de başka bir oturumun 42 saniye önce
  değiştirdiği dosyaya yapılan bir düzenleme. İçindeki hiçbir şey gerçek değil: dosya, komut,
  anahtar ya da ajan yok.
- `http://127.0.0.1:1420/?demo=session&turn` oturum detayını turu bitmiş olarak açar; **Son tur**
  satırı turun özetini gösterir.
- `http://127.0.0.1:1420/settings.html?tab=kurallar` Ayarlar'ı sahte verilerle açar. Sekmeler:
  `genel`, `claude`, `chatgpt`, `ajanlar`, `prompts`, `guvenlik`, `kurallar`, `bildirimler`,
  `gecmis`, `hakkinda`; hoş geldin sihirbazı için `hosgeldin`. `tab=guvenlik&phone=on` bağlı bir
  telefonu, `&phone=pairing` kodunu bekleyen birini gösterir.
- Dili seçmek için `&lang=tr` ya da `&lang=en` ekle. Ayarlar'da `&platform=macos` ya da
  `&platform=linux` Mac ya da Linux metinlerini gösterir.
- Tarayıcı konsolunda `nobi.inject({ … })` adaya sahte bir hook olayı gönderir.

</details>

<details>
<summary><b>Proje yapısı</b></summary>

```text
hook/                  nobi-hook — bağlı her ajanın her hook olayında çalıştırdığı relay
  src/win.rs · mac.rs · linux.rs   named pipe (Windows) / Unix soketi (macOS, Linux), üst süreç zinciri
  src/browser.rs       ChatGPT Web köprüsünün native-messaging sunucusu
src-tauri/src/
  risk.rs · risk/      risk motoru, kategoriler ve kabuk komutlarının okunması (+ testler)
  rules.rs             kullanıcı kuralları, proje güveni, oturum izinleri (+ testler)
  packages.rs          paket denetimi: açılınca npm, PyPI, crates.io ve OSV
  mcp.rs               bir MCP sunucusu hâlâ izin verilen sunucu mu
  phone.rs             kullanıcının kendi Telegram botuyla telefondan onay
  pipe.rs              relay sunucusu ve onay kararları
  pipe/                named_pipe.rs (Windows) · unix_socket.rs (macOS, Linux)
  audit.rs             geçmiş, istatistik, CSV/JSON dışa aktarma (+ testler)
  redact.rs            geçmiş ve bildirimler için sır maskeleme
  inputguard.rs        fiziksel tıklama koruması
  inputguard/          raw_input.rs (Windows Raw Input) · appkit.rs (macOS olay kaynağı) · x11.rs (XInput2)
  hooks.rs             ~/.claude/settings.json kurulumu ve kaldırılması (fark + yedek)
  agent_hooks.rs       Codex, Cursor, Gemini CLI, Qwen Code, Copilot CLI, Antigravity, Amp ve OpenCode için aynısı
  sounds.rs            kullanıcının kendi ses dosyaları
  update.rs            yeni sürümü sormak ve kurmak, yalnızca istenince
  settings.rs          tercihler ve sınırları
  island.rs            şeffaf, tıklama geçirgen ada penceresi
  sys.rs               işletim sistemine göre küçük yardımcılar: saat, dil, tam ekran, ev klasörü
  widgets.rs · widgets/  adanın kartları için medya, sistem yükü ve hava durumu
  launch.rs            kullanıcının terminalinde yeni bir Claude Code oturumu
  agenda.rs · assistant.rs · buddy.rs · prompts.rs
  quiet.rs · focus.rs · hotkeys.rs · tray.rs · i18n.rs · x11.rs · mac_panel.rs
src/
  baykus/              maskotlar, selamlamaları ve mini kafalar (Canvas 2D)
  island/              durum makinesi, hook olayları, geometri
  ui/                  ada görünümleri, onay kartı dahil
  core/                durum, Rust köprüsü, sesler
  buddy/               masaüstü maskotu
  settings/            ayarlar penceresi
  i18n/                Türkçe ve İngilizce metinler, öteki dillerin her biri için bir dosya
scripts/               kurulum paketleme, ikon üretici, ekran görüntüleri, denetimler
```

</details>

| Ne | Windows | macOS | Linux |
| --- | --- | --- | --- |
| Tercihler, ajanda | `%APPDATA%\Nobi\` | `~/Library/Application Support/Nobi/` | `~/.config/nobi/` |
| Geçmiş | `%LOCALAPPDATA%\Nobi\audit.jsonl` (+ `audit.1.jsonl`) | `~/Library/Application Support/Nobi/audit.jsonl` | `~/.local/share/nobi/audit.jsonl` |
| İzin verdiğin hâliyle MCP sunucuları | `%LOCALAPPDATA%\Nobi\mcp-servers.json` | `~/Library/Application Support/Nobi/mcp-servers.json` | `~/.local/share/nobi/mcp-servers.json` |
| Kayıt dosyası | `%LOCALAPPDATA%\Nobi\nobi.log` | `~/Library/Application Support/Nobi/nobi.log` | `~/.local/share/nobi/nobi.log` |
| Relay | `%LOCALAPPDATA%\Nobi\bin\nobi-hook.exe` | `~/Library/Application Support/Nobi/bin/nobi-hook` | `~/.local/share/nobi/bin/nobi-hook` |
| Claude Code hook'ları | `%USERPROFILE%\.claude\settings.json` | `~/.claude/settings.json` | `~/.claude/settings.json` |

Claude Code ayarlarının yedekleri yanlarında `settings.json.bak-*`, Codex'in ve Cursor'unkiler
`hooks.json.bak-*`, Gemini CLI'ninkiler `.gemini` klasöründe, Qwen Code'unkiler kendi
`settings.json` dosyasının yanında `settings.json.bak-*` adıyla durur; Copilot CLI'deki `nobi.json`,
Antigravity'nin `hooks.json` dosyası ve Amp ile OpenCode eklentileri de aynı biçimde yedeklenir.
Linux'ta `$XDG_CONFIG_HOME` ve `$XDG_DATA_HOME` tanımlıysa ilk iki klasör onlara göre yer
değiştirir.

Katkılara açığız — kurulum, temel kurallar ve yanlış pozitif bildirimi için
[CONTRIBUTING.md](CONTRIBUTING.md)'ye bak (İngilizce).

## Yol haritası

Söz değil, fikir:

- **İmzalı Windows sürümleri**, SignPath Foundation üzerinden — sürüm iş akışı hazır; bkz.
  [kod imzalama politikası](CODE_SIGNING_POLICY.md).
- **Apple onaylı (notarize) macOS sürümleri**, Gatekeeper dolambaçsız açsın diye. Proje bir Apple
  Developer ID aldığında sürüm iş akışı imzalayıp onaya göndermeye hazır.
- **Daha çok ajan** — hook ya da izin API'si sunan başka kodlama ajanları ve Codex'in ve Cursor'un
  yaptıklarının daha fazlası için izin istekleri.
- **Yerel bir Wayland adası**; kısayollar, **Pencereye git** ve tam ekranda sessizlik her pencereyi
  görsün diye.
- **Daha yetenekli bir asistan**: daha çok uygulama, Linux'ta sesle yazma, ekranda kalan yanıtlar.
- **Daha keskin kurallar** — daha geniş kapsam, daha az yanlış pozitif. Bildirimlerin çok değerli.

## Lisans

[MIT](LICENSE). Üçüncü taraf bildirimleri için [NOTICE.md](NOTICE.md)'ye bak; Nobi'nin derlendiği
paketlerin lisansları uygulamayla birlikte gelir (**Ayarlar → Hakkında → Üçüncü taraf lisansları**).
