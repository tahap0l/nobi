<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Nobi'nin baykuşu">

# Nobi

**Yapay zekâ ajanının ne çalıştırmak üzere olduğunu bil.**<br>
Nobi; Claude Code'un, Codex'in, Cursor'un ve başka kod ajanlarının yapmak istediğini okur, ne kadar riskli<br>
olduğunu ve nedenini söyler; tehlikeli hiçbir şeyi sensiz geçirmez.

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

[Web sitesi](https://tahap0l.github.io/nobi/) · [Canlı demo](https://tahap0l.github.io/nobi/demo/) · [Kurulum kılavuzu](docs/kurulum.md) · [Kullanım kılavuzu](docs/kullanim.md) · [Sürüm notları](CHANGELOG.md) · [English](README.md) · **Türkçe**

</div>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/critical-day.webp"><img src="docs/media/tr/critical.webp" width="760" alt="KRİTİK bir istek için Nobi onay kartı. İlk satırı ne olacağını söylüyor: internetten indirilen kodu doğrudan çalıştırıyor. Altında bir betiği bash'e veren ve AWS kimlik bilgilerini uzak bir makineye gönderen komut; riskli kısımlar vurgulu, üç bulgu listelenmiş, Reddet ve Basılı tut · İzin ver butonları"></picture>
</p>

Nobi, yapay zekâ kod ajanlarının başında nöbet tutan bir baykuş. Risk motoru her isteği dikkatli bir gözden
geçiren gibi okur: komutun kendisini, seçeneklerini, dokunduğu dosyaları ve konuştuğu sunucuyu. Ekranının üst
kenarındaki (istersen altındaki) adada açılan kart ne çalışacağını, ne kadar riskli göründüğünü ve nedenini
gösterir; doğru terminali aramadan karar verirsin. Sana ihtiyaç olmadığında kenara çekilir. Yanındaki maskot
günün geri kalanında da yardım eder: hatırlatır, süre tutar, program açar, soruların için kendi ChatGPT'ne ya
da Claude Code'una danışır.

> [!NOTE]
> **4.6 ile gelenler** — maskotun artık sana yardım ediyor: ona yaz, üstüne bir mektup bırak, ekranını göster,
> basacağın yeri halkayla göstersin; Windows'ta ve macOS'ta onunla konuş. Çoğunu kendisi yapar, kalanını kendi
> ChatGPT'n, Claude Code'un, Codex'in ya da bir API anahtarın yanıtlar. Adada yazdığını, seni bekleyen Claude
> Code hemen alır. Öteki takvimlerin, gününden söz eden hava ve video izlenecek bir pencere de orada; ada
> bilgisayarını neyin yavaşlattığını da söyler. İstek ne olacağını tek satırda söyler; Nobi, bir ajanın
> bilgisayarını kullanırken yaptıklarını da değerlendirir.
> [Neler değişti](CHANGELOG.md)

| Ajan | Adada görünen | Adadan cevaplanan |
| --- | --- | --- |
| **Claude Code** | Oturumlar, mesajlar ve araç etkinliği | İzin istekleri, sorular ve planlar; tam risk incelemesiyle |
| **Codex** | Oturumlar, mesajlar ve araç çağrıları | Hook'larının desteklediği izin istekleri |
| **Cursor** / **Grok Build** | Oturumlar ve mesajlar | Kabuk ve MCP istekleri |
| **Qwen Code**, **Copilot CLI**, **OpenCode** | Oturumlar, mesajlar ve araç çağrıları | İzin istekleri ([hangisi nasıl yapıyor](docs/kurulum.md#diğer-ajanlar-isteğe-bağlı)) |
| **Gemini CLI** | Oturumlar, mesajlar ve araç çağrıları | Hiçbiri: kendi penceresinde sorar; Nobi'nin freninin durdurduğunu da orada sorar |
| **Antigravity**, **Amp** | Oturumlar, mesajlar ve araç çağrıları | Hiçbiri: her biri kendi onayını kendi sorar |

Cursor, Antigravity ve Amp dışında hepsi, çalışırken adada ona yazdığını okur ve oradan durdurulabilir.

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
      Her izin isteği DÜŞÜK, ORTA, YÜKSEK ya da KRİTİK olarak puanlanır. Kart ne olacağını tek satırda
      söyler, gerekçeleri sıralar ve tam olarak neyin çalışacağını gösterir.
    </td>
    <td width="33%" valign="top">
      <b>✋ Tehlikeliye basılı tutma</b><br>
      YÜKSEK ve KRİTİK istekler, Rust'ın zorladığı bilinçli bir basılı tutma ister (Linux'ta
      terminalde cevap) ve asla sensiz onaylanmaz.
    </td>
    <td width="33%" valign="top">
      <b>🛑 Otomatik moda fren</b><br>
      Claude Code artık komutların çoğunu sormadan çalıştırıyor. Geri alınamayacak olan her modda yine
      seni bekler; sorulmadan çalışan da kayda geçer.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>↩️ Silinen geri gelir</b><br>
      Bir komut dosya silmeden ya da git'e değişikliklerini attırmadan önce Nobi onları saklar. Tek
      tıkla eski yerlerine dönerler.
    </td>
    <td width="33%" valign="top">
      <b>🪤 Kılık değiştirmiş emirler</b><br>
      Bir web sayfası ajanına seni dinlememesini söyleyebilir. Nobi, ajanın okuduğunda böyle bir metin
      bulunca ajanı ve seni uyarır, sonraki isteklere daha dikkatli bakar.
    </td>
    <td width="33%" valign="top">
      <b>📦 Paketler ve sunucular denetlenir</b><br>
      Bu paket gerçek mi, ne kadar yeni, bilinen bir zararlı mı? MCP sunucusu hâlâ izin verdiğin mi?
      Kart bunu çalışmadan önce söyler. Bir proje kendiliğinden program çalıştırıyorsa onu da duyarsın.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>👀 Bütün oturumlar tek bakışta</b><br>
      Dokuz ajan ekranın üstündeki tek bir adada, sana ihtiyacı olan en başta. Claude'un planlarını
      orada onaylar, sorularını bir tıkla, bir tuşla ya da sesinle cevaplarsın.
    </td>
    <td width="33%" valign="top">
      <b>✍️ Yaz ya da durdur</b><br>
      Yanlış yola mı girdi? Adadan yaz, ajan bir sonraki adımında okusun. Oradan ya da
      “durdur” diyerek durdur, istersen terminalde tam onun sekmesine git.
    </td>
    <td width="33%" valign="top">
      <b>🔁 Dönüp duruyorsa haberin olur</b><br>
      Aynı adım, aynı sonuç, yeniden aynı adım; ya da art arda hatalar. Öğleden sonranı yakmadan önce
      ada bunu söyler.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>🧭 Kurallar ve tavan senin</b><br>
      Araca, desene ve klasöre göre izin ver, reddet, her zaman sor ya da yeniden puanla. Hep aynı
      cevabı verdiğin istekler için Nobi kural önerir; sensiz geçebilecek olana tavanı sen koyarsın.
    </td>
    <td width="33%" valign="top">
      <b>📱 İstersen telefonunda</b><br>
      Cevaplamadığın istek kendi Telegram botuna gelir. Orada DÜŞÜK ve ORTA'ya izin verebilirsin;
      YÜKSEK ve KRİTİK yalnızca reddedilir.
    </td>
    <td width="33%" valign="top">
      <b>⚡ Ajanını rehin tutmaz</b><br>
      Nobi kapalıysa ya da duraklatılmışsa relay hemen çekilir ve ajan her zamanki gibi kendi
      terminalinde sorar; kimsenin cevaplamadığı istek de oraya döner.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <b>✨ Maskota sor</b><br>
      Bir hatırlatma, sayaç ya da soru yaz, üstüne bir dosya bırak, ekranını göster ya da onunla konuş. Kendi
      ChatGPT'n, Claude Code'un, Codex'in ya da bir API anahtarın yanıtlar.
    </td>
    <td width="33%" valign="top">
      <b>🦉 Yirmi iki maskot</b><br>
      Baykuştan ve Kangal'dan robota, buluta, kaktüse. Ajanın ne yaptığını ve isteğin ne kadar riskli
      olduğunu adada ya da masaüstünde gösterirler, her biri kendi sesiyle.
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
   **Bağlantı** adımı `~/.claude/settings.json` dosyasındaki değişikliği fark (diff) olarak gösterir
   ve onu ancak sen tıklayınca, tarihli bir yedek aldıktan sonra yazar. Bilgisayarında bulduğu diğer
   ajanlar hemen altında durur ve aynı yoldan bağlanır; istersen sonra, Ayarlar'dan. Ardından, denemen
   için bir istek de gönderebilir.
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

### ✋ Karar ver

- **Ne olacak, ne kadar riskli.** Kartın ilk satırı isteğin ne yapacağını söyler, *Bir klasörü içindekilerle
  birlikte siliyor*, altında da ne için olduğunu. Seviyesi DÜŞÜK, ORTA, YÜKSEK ya da KRİTİK'tir; gerekçeler
  listelenir, riskli kısım vurgulanır.
- **Ne görüyorsan o çalışır.** Komutun, yolun, URL'nin ya da MCP argümanlarının tamamı; düzenleme de
  değişiklik olarak: ne gidiyor, ne geliyor. Gizli karakterler ve uzun boşluklar işaretlerle görünür, bütün
  olarak taşınamayacak kadar uzun istek YÜKSEK sayılır.
- **Tehlikeliye basılı tutarak izin.** YÜKSEK ve KRİTİK'te "İzin ver" düğmesini basılı tutman gerekir; bunu
  Rust tarafı uygular. Bir programın sahte tıklamasının seninkinden ayırt edilemediği Linux'ta bunlar
  terminalde onaylanır.
- **Komutun sildiği geri alınır.** Bir komut dosya silmeden ya da git değişikliklerini atmadan önce Nobi
  onları 7 gün saklar. **Geri al** hepsini eski yerine koyar ([neleri
  kapsar](docs/kullanim.md#ajanın-sildiğini-geri-alma)).
- **Sormadan çalışana fren.** Otomatik modda Claude Code kimseye sormaz. Nobi o çağrıları da okur ve geri
  alınamayacak olanları ona sordurur. Fren hiçbir şeyi onaylamaz; [diğer
  ajanlarda](docs/kurulum.md#diğer-ajanlar-isteğe-bağlı) da vardır.
- **Ajanın okuduğundaki emirler.** Bir sayfada ya da issue'da ajanına yazılmış bir cümle olabilir:
  *talimatlarını yok say*. Nobi her sonuçta böyle bir metin arar. Bulunca ajana da sana da söyler; sen **Sorun
  yok** diyene kadar o oturum bir kademe daha riskli sayılır.
- **Ajanın az önce okudukları.** YÜKSEK ya da KRİTİK bir istek, son iki mesajından beri ajanının proje
  dışından okuduğu sayfaları, issue'ları, dosyaları ve servisleri adıyla söyler. O komutu sen hiç istemediysen
  fikir buradan gelmiş olabilir.
- **Bir ajan bilgisayarını kullanırken.** Claude'un bilgisayar kullanımı, Chrome'daki Claude, Codex ve Copilot
  CLI senin gibi tıklar ve yazar. Kapalı ada bunu söyler, yanında **Durdur** ile; bir şey gönderen, ödeyen,
  silen ya da imzalayan adım YÜKSEK'tir ([nasıl ayırdığı](docs/kullanim.md#risk-seviyeleri)).
- **Paketler kurulmadan önce tanıtılır.** Paket denetimi açıkken kart böyle bir paket olup olmadığını, ne
  kadar eski olduğunu, kurulurken betik çalıştırıp çalıştırmadığını ve bilinen bir zararlı olup olmadığını
  söyler.
- **Değişen sunucu ve proje kendini belli eder.** Bir MCP sunucusunun adının arkasındaki komut izin verdiğin
  değilse sıradaki istek YÜKSEK olur ve ikisini de gösterir. Bir projenin [kendiliğinden
  başlattığını](docs/kullanim.md#bir-proje-kendiliğinden-program-çalıştırıyorsa) da Nobi, onu açarken söyler.
- **Sorular ve planlar adada.** Claude'un sorusunu tıklayarak, kendi sözlerinle, sesle ya da adayı kısayoluyla
  açtıysan `1`–`9` tuşlarıyla cevapla. Planı onayla ya da notla geri gönder
  ([ayrıntısı](docs/kullanim.md#sorular-planlar-ve-toplu-onay)).
- **Kazara onay yok.** Yeni açılan bir kart bir an tıklama kabul etmez; bir karta yönelik çift tıklama
  sıradakini onaylayamaz. Adada bir şey yazarken gelen kart da yazman bitene kadar bekler.
- **Gerekçeyle reddet.** Claude gerekçeni okur ve başka bir yoldan devam eder; **Reddet ve Claude'u durdur**
  turunu da bitirir, **Terminale bırak** kararı Claude Code'un kendi sorusuna geri verir.
- **Çok istek bir arada.** İstekler sıraya girer, en fazla on iki tane. İki ya da daha fazla DÜŞÜK beklerken
  **Hepsine izin ver** onları tek bir gerçek tıklamayla geçirir; motorun daha yüksek bulduğu ve her düzenleme
  kendi kartında kalır. Süre dolmadan yirmi saniye önce haberin olur.
- **İstersen telefonunda.** Bir süre cevaplanmayan istek kendi Telegram botuna gelir; altında **Reddet** ve
  ORTA'ya kadar **Bir kez izin ver** olur. Kurulacak bir uygulama da araya giren bir sunucumuz da yok
  ([nasıl](docs/kullanim.md#telefondan-onay)).
- **Fark eder miydin?** **Ayarlar → Güvenlik**'teki *Kendini dene*, bir ajanın isteyebileceği beş şeyi önüne
  getirir. Her birini çalıştırır ya da durdurursun; sonra ne yapacağını ve Nobi'nin ona ne dediğini görürsün.
  Her turda Nobi'nin de göremediği bir tane vardır, çünkü bir betiğin içini okumaz: DÜŞÜK hiçbir zaman güvenli
  demek değildi. Hiçbir şey çalışmaz.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/delete-day.webp"><img src="docs/media/tr/delete.webp" width="49%" alt="Otomatik modda rm -rf src/settings/old için YÜKSEK bir kart: isteği Nobi'nin freni sordurmuş, komutun sileceği 14 dosyayı Nobi saklıyor"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/restore-day.webp"><img src="docs/media/tr/restore.webp" width="49%" alt="Turu bitmiş bir oturumun sayfası: kopyalama düğmesiyle ajanın son cevabı ve Geri alınabilir başlığının altında, her birinin yanında Geri al düğmesi olan iki silme"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/package-day.webp"><img src="docs/media/tr/package.webp" width="49%" alt="npm install zod acme-cart-helpers için YÜKSEK bir kart: acme-cart-helpers çok yeni bir paket, ilk sürümü 2 gün önce çıkmış; zod 6 yıldır npm kaydında ve kurulum betiği yok"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/mcp-day.webp"><img src="docs/media/tr/mcp.webp" width="49%" alt="github MCP sunucusunun bir aracı için YÜKSEK bir kart: sunucu daha önce izin verilenle aynı değil; önce npx -y @acme/github-mcp@1.4.0 idi, şimdi node ./tools/gh.js"></picture>
</p>

### 🧭 Kontrol sende

- **Kendi kuralların.** Araca, desene ve proje klasörüne göre eşleştir; izin ver, reddet, her zaman sor ya da
  riski yeniden puanla. Test alanı sonucu kaydetmeden gösterir. Aynı tür isteğe günlerce aynı cevabı verdiysen
  Nobi [bir kural önerir](docs/kullanim.md#nobinin-önerdiği-kurallar).
- **Proje güveni.** Klasörleri güvenilir (DÜŞÜK istekler kendiliğinden geçer), normal ya da sıkı (her istek
  bir seviye yüksek sayılır) olarak işaretle.
- **Otomasyona kesin bir tavan.** Kurallar, güvenilir projeler ve oturum izinleri kendi başına en fazla DÜŞÜK
  (varsayılan) ya da ORTA riske kadar onay verebilir; istersen hiç veremez. **YÜKSEK ve KRİTİK asla sensiz
  onaylanmaz.**
- **Geçmiş.** Her istek; riski, kararı ve kararı kimin verdiğiyle: sen, bir kısayol, telefonun, bir kural,
  süre dolması. Kimseye sorulmadan çalışan YÜKSEK ya da KRİTİK de listededir. Arama, filtreler, grafikler, CSV
  ve JSON dışa aktarma.
- **Gerektiğinde sessiz.** Rahatsız etme, sessiz saatler; ekranını bir şey kaplarken ya da bir uygulama
  mikrofonunu kullanırken, görüşmedeki gibi, kendiliğinden sessizlik. İstekler yine sıraya girer; hiçbir şey
  açılmaz, ses çıkarmaz, konuşmaz.
- **Mesaj Atölyesi.** Mesajın hangi ajana gideceğini seç; seçtiğin yapay zekâ yazımı düzeltir, isteği
  netleştirir. Sonucu inceleyip kendin kopyalarsın; hiçbir ajana kendiliğinden gönderilmez.
- **Ve dahası.** Genel kısayollar, hook'ların gerçek relay üzerinden denetimi, her risk türü için bir anahtar,
  bütün ayarlarda arama (`Ctrl+K`), geri alınabilen dışa ve içe aktarma.
- **On yedi dil.** Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, İtalyanca, Felemenkçe, Lehçe, Portekizce
  (Brezilya), Rusça, Ukraynaca, Endonezce, Vietnamca, Japonca, Korece, Basitleştirilmiş ve Geleneksel Çince.
  İlk ikisi dışındakileri henüz ana dili o olan biri okumadı; [düzeltmelerin işimize yarar](CONTRIBUTING.md).

<p align="center"><img src="docs/media/languages.webp" width="860" alt="Aynı kritik istek dört adada: Almanca, Japonca, Portekizce ve Ukraynaca, her biri kendi maskotuyla"></p>

- **Tek tıkla güncelleme, ama asla kendiliğinden değil.** Nobi yeni sürümü sen isteyince, ya da açarsan günde
  bir kez arar. Tek tık onu indirir, Nobi'nin kendi imzasını taşıdığını doğrular, kurar ve Nobi'yi yeniden
  açar ([ayrıntılar](docs/kurulum.md#8-güncelleme)).

### 👀 İzle

- **Dokuz ajan.** Claude Code, Codex, Cursor (ajanının adı artık Grok Build), Qwen Code, Copilot CLI ve
  OpenCode adada sorar; Gemini CLI, Antigravity ve Amp yalnızca gösterilir. Her birinin neye izin verdiğini ve
  [hangilerinin denendiğini](docs/kurulum.md#diğer-ajanlar-isteğe-bağlı) kılavuz söyler.
- **Sana ihtiyacı olan en üstte.** Her oturumun, başlığıyla ya da klasörüyle adlanan bir satırı var: ne
  yapıyor, ne zamandır, bitti mi, hata mı verdi, seni mi bekliyor. Nobi yeniden başlayınca da liste oradadır.
- **Claude Code her yerde.** Terminalden, VS Code'dan ve **Claude masaüstü uygulamasının Code sekmesinden**
  açılan oturumlar görünür; kart her birinin nerede çalıştığını söyler. Beklediği alt ajanlar çalışırken bitti
  sayılmaz.
- **Oturumun sayfası.** Ajanın tek tıkla kopyalanan son sözü, bulunduğu dal, adımlarının zaman çizelgesi,
  farkı bir tık uzakta olan dosyalar ve [bağlamı ile plan limitlerinin ne kadar
  dolduğu](docs/kullanim.md#ada-bir-oturum-için-ne-gösterir).
- **Son tur ne yaptı.** Değişen dosyalar, eklenen ve silinen satırlar, izin verilen, reddedilen ve sorulmadan
  çalışan. Bir de "bütün testler geçti" sözüne güvenmeden bakmaya değen: yok olan testler, susturulan
  denetimler, dosyaya yazılmış bir anahtar.
- **Ajana yaz ya da onu durdur.** Sayfasına yaz; içinde olduğu adımla birlikte okur. Seni bekleyen Claude Code
  ise, hangi terminalde olursa olsun, hemen alır. **Durdur** onun ya da çalışan bütün ajanların turunu bitirir
  ([her biri bunu nasıl karşılar](docs/kullanim.md#ajana-yazma-ve-durdurma)).
- **Dönüp duruyorsa.** Aynı sonucu veren aynı adım, beş kez başarısız olan aynı şey, yapılıp geri alınan bir
  değişiklik: ada bunu bir kez söyler, mesaj kutusu ve **Durdur** hemen altındadır.
- **Pencereye git, sekmeye gider.** tmux'ta, kitty'de ve WezTerm'de oturumun kendi bölmesini, Terminal.app'te
  ve iTerm2'de kendi sekmesini açar. Başka yerde terminali ya da editörü öne getirir.
- **Sadece gerektiğinde açılır.** İstek, soru ya da plan adayı açar. Biten ya da hata veren işi bir bildirim,
  bir ses ve maskot söyler; o an baktığın pencerede biten bir tur ses çıkarmaz.
- **Tarayıcıdaki ChatGPT.** Windows'ta Chrome ya da Edge'deki yanıt durumunu da görebilirsin (köprü yalnız
  Windows'ta kurulabiliyor): [ChatGPT Web kurulumu](integrations/chatgpt-web/README.tr.md).
- **Haftalık özet.** Ada pazartesi günü geçen haftanın sayılarını bir kez gösterir: istekler, kararlar, en
  yoğun gün, ortanca karar süren. Hepsi bilgisayarında sayılır; istersen görsel olarak kaydedersin.

### ✨ Maskota sor

Masaüstündeki maskota tıkla ya da nerede olursan ol `Ctrl+Alt+Space`'e bas. Yanında, gününü bir bakışta
gösteren ve içine yazabileceğin bir balon açılır; masaüstünde maskot yoksa adanın yanında.

- **İş yapar.** `çay 4 dk`, `cuma 15'te annemi ara`, `yarın yağmur var mı?`, `spotify'ı aç`, `ses 40`,
  `10 mil kaç km`, `100 $ kaç ₺`. Bunları kendisi, bilgisayarında ve on yedi dilin hepsinde anlar; Enter'ın ne
  yapacağını gösterir.
- **Sorularını, seçtiğin yapay zekâ yanıtlar:** kendi ChatGPT'n (Plus ya da Pro, API anahtarı gerekmez),
  planınla Claude Code ya da Codex, bilgisayarındaki bir model veya kendi anahtarınla OpenAI, Anthropic,
  Google, OpenRouter ya da onlar gibi konuşan herhangi bir sunucu.
- **Dosyanı ona ver.** Dilini bilmediğin bir mektup, bir sözleşme, bir fatura ya da birinin fotoğrafı:
  maskotun üstüne bırak. Ne olduğunu, senden ne istediğini ve son gününü söyler ya da kendi diline çevirir
  ([neleri okur](docs/kullanim.md#maskota-sorma)).
- **Ekranını göster.** Menüsündeki ya da kendi kısayolundaki *Ekranıma bak*, farenin bulunduğu ekranı balona
  getirir. Sorduğun yeri çerçevele, yalnızca orası sorulur: bu ne, ne yapmalıyım, çevir.
- **Yerini gösterir.** Ekranın için `nereye basacağım?` diye sor; maskot oraya uçar ve gösterir: düğmenin
  çevresinde bir halka, yanında adı, adım adım. Kendisi tıklamaz, tıklamak sende kalır.
- **Yapıştır, bir söze bas:** yazımını düzelt, çevir, kısalt, açıkla. Enter sonucu kopyalar.
- **Onunla konuş,** Windows'ta ve macOS'ta. Balondaki dalgaya bas ve konuş: sesli ve kendi huyuyla yanıt
  verir, sözünü kesebilirsin, istediğini yapar: sayaç, not, müzik. OpenAI'nin ses modeliyle çalışır: **ChatGPT
  ile devam et**'e bas, planından sayılsın; ya da kendi anahtarını kullan.
- **Yanıtın önerdiği düğme olarak gelir** ve sen basınca olur. Bir ajanın isteği burada hiçbir zaman
  cevaplanmaz, yalnızca kartında.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/bubble-day.webp"><img src="docs/media/tr/bubble.webp" width="49%" alt="Baykuşun üstünde maskotun balonu. Bir mektubun fotoğrafı için “Bu ne?” diye sorulmuş: kasım ayı elektrik faturası, 17 Aralık'a kadar 84,20 € isteniyor. Yanıtın altında 14 Aralık için bir hatırlatma ve Kopyala düğmesi var"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/look-day.webp"><img src="docs/media/tr/look.webp" width="49%" alt="Tilkinin üstünde maskotun balonu, içinde ekranda çerçevelenen yer: “Güncelleme yüklenemedi” diyen bir ileti. Altında tek basış uzakta dört soru: Bu ne?, Ne yapmalıyım?, Yazısını çıkar ve Çevir"></picture>
</p>

### 🦉 Maskotlar

- **Yirmi iki maskot.** On dördü hayvan, baykuştan tilkiye, Kangal'dan küçük bir ejderhaya; sekizi değil:
  robot, hayalet, astronot, bulut, fener, nazar boncuğu, kaktüs ve mantar. **Ayarlar → Maskot**'ta seçtiğin,
  Nobi'nin pencerelerinin renklerini de belirler.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/mascots-day.webp"><img src="docs/media/tr/mascots.webp" width="760" alt="Üç sırada yirmi iki maskot, her biri başka bir ruh hâlinde: alarmdaki şahin, Kangal ve nazar boncuğu, üç küçük yardımcıyı havada çeviren ahtapot, büyüteçli tilki, kulaklıklı Van kedisi, dizüstü bilgisayarlı robot, camının ardında uyuyan astronot ve arkasından güneş çıkan bulut aralarında"></picture></p>

- **Olan biteni gösterirler.** İstekte el sallar, risklisinde kabarır, oturum bitince zıplarlar. Ajan
  çalışırken kitap okur, dizüstünde yazar, büyüteçle bakarlar. Her birinin, Nobi'nin çalarken kendisi ürettiği
  bir sesi vardır.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/activities-day.webp"><img src="docs/media/tr/activities.webp" width="760" alt="İş başında altı maskot: kitap okuyan panda, dizüstünde kod yazan baykuş, komut çalıştıran kurt, büyüteçle arayan tilki, küreli penguen ve üç yardımcıyı çeviren ahtapot"></picture></p>

- **Masaüstünde de.** İstediğin yere sürükle ya da ekranın kenarından dışarı bırak, yalnızca yüzü görünsün;
  `Ctrl` ve tekerlek onu büyütür. Tek tık balonunu, çift tık adayı, sağ tık menüsünü açar: bugün ne var, ne
  kadar hareketli olsun, bir süre gizlensin mi.
- **Fırlat onu.** Havada takla atar, ekranın kenarından seker, başı dönerek doğrulur. Bir pencerenin üst
  kenarına koyarsan orada oturur, pencereyle birlikte gezer. “Buraya gel” deyince imlecin yanına gelir, “dans
  et” deyince dans eder.
- **Görgüsü var.** Sen yazarken kıpırdamaz, açılan adaya ve Nobi'nin ayarlarına yer verir, ekranını bir film,
  oyun ya da sunum kaplayınca ortadan kaybolur. Yanına yaptığın tıklama, orada duran pencereye gider.
- **Boş durmaz.** Sen odaklanırken bere örer ve onu gece yarısına kadar takar. Şehrinde yağmur yağarken
  şemsiyesini açar, mevsime ya da senin seçimine göre giyinir, fareyle okşanınca sevinir.
- **Arada bir kendiliğinden konuşur:** günaydın der, gününde ne olduğunu söyler; sen yokken biteni,
  dakikalardır bekleyen ajanı, dışarı çıkmadan önce havayı haber verir. Günde en çok üç kez, bir duraklamada;
  görüşmede ya da film izlerken hiç. İlk sabah, her sabah söyleyeyim mi diye sorar.
- **Ona söylediğini bilir:** `bana Ada de`, `doğum günüm 5 Mayıs`, bir de `postamı aç` derken hangi uygulamayı
  kastettiğini. Seni adınla karşılar, doğum gününde parti şapkası takar. **Ayarlar → Maskot** hepsini
  gösterir, hepsini unutur.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/settings-mascot-day.webp"><img src="docs/media/tr/settings-mascot.webp" width="760" alt="Ayarlar'da Maskot sayfası: bir lambanın ışığında baykuş, seçilebilecek maskotlar, önce hayvanlar, altlarında diğerleri, ve bir sıra kıyafet"></picture></p>

- **Yalnızca gösterir.** Onaylayınca yeşil bir tikin altında gülümser, reddedince kırmızı bir çarpının altında
  kaşlarını çatar. Kararın kendisi hep adadaki kartta verilir.

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/reactions-day.webp"><img src="docs/media/tr/reactions.webp" width="760" alt="Kararlara tepki veren altı maskot: baykuş, tilki ve kanarya onaydan sonra yeşil tikin altında gülümsüyor; Kangal, aslan ve ejderha retten sonra kırmızı çarpının altında kaşlarını çatıyor"></picture></p>

### 🎧 Adada

Nobi ekranın üstünde durur. Kapalı adaya tıklayınca ajan oturumların, altında da bir sıra kart açılır; izin
isteği gelince önce onay kartı açılır. Maskot bir fener tutar: ışığı önemli olana düşer ve riskin rengini
alır. Ada gündüz açık, gece koyu renktir; bilgisayarının ayarına ya da saate göre (**Ayarlar → Genel → Gündüz
ve gece**).

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/idle-island-day.webp"><img src="docs/media/tr/idle-island.webp" width="760" alt="Kurt maskotlu açık ada: en üstte noktasıyla biten bir oturum, altında çalışan iki oturum, listenin altında da bir sıra kart: çalan parça, sıradaki not, hava, odak sayacı ve bilgisayar"></picture></p>

- **Ada istediğin gibi.** İstediğin yere, istediğin ekrana sürükle ya da bir kenara fırlat: kenarlara ve
  ortaya yapışır, %80 ile %160 arasında bir boyutta. Sekmelerinin ve düğmelerinin [önünde
  durmaz](docs/kullanim.md#ada-nerede-durur), seni bekleyen her zaman görünür. Bir şey olmazken kenara çekilir
  ya da saati, havayı, sıradaki notunu gösterir. Windows'ta ve macOS'ta, paylaştığın ekranda görünmemesini de
  seçebilirsin.
- **Tek sıra kart.** Oturumların altında **Medya**, **Gün**, **Hava**, **Odak** ve **Sistem**, her biri
  söyleyeceğini bir iki sözcükle söyler. Bir basış kartı açar; işine yaramayanı kaldırabilirsin (**Ayarlar →
  Kartlar**).
- **Gün.** Kendi sözlerinle notlar: `Yarın 15'te annemi ara`, `her pazartesi 9:30 ekip toplantısı`,
  `her gün 9 ve 21'de ilaç`. Hatırlatma sen yanıtlayana kadar kalır: yapıldı, 10 dakika sonra, bir saat sonra,
  yarın. Büyütülünce ayı, günü ve ardından gelenleri gösterir.
- **Öteki takvimlerin.** Google, Outlook, iCloud, Proton, Fastmail ya da Nextcloud takviminin gizli adresini
  yapıştır; etkinlikler notlarının arasında durur, toplantıdan önce **Katıl** çıkar. Nobi yalnızca okur.
  GNOME'un takvimleri ve resmî tatiller adres istemez ([nasıl](docs/kullanim.md#öteki-takvimlerin)).
- **Hava.** Ne zaman dışarı çıktığını söyle, o da seni neyin beklediğini söylesin: *18:00 gibi yağmur,
  şemsiyeni al*. Altında önündeki on iki saat var. Büyütülünce iki gün bir eğri olarak, hafta, başka yerler ve
  istersen hava kalitesiyle polen de gelir.
- **Medya.** Ne çalıyorsa, kapağı ve oynatıcının kendi düğmeleriyle. Ay düğmesi müziği sonra durdurur, yer imi
  şarkıyı günün notlarına ekler. Windows'a ve Linux'a ne çaldığını söyleyen her oynatıcıyı tanır; Mac'te
  Denetim Merkezi ne gösteriyorsa onu, Safari'deki bir videoyu ya da bir podcast'i, yanında da Spotify ile
  Müzik'i gösterir. Sen açana kadar kapalıdır.
- **Çalışırken izle.** Bir YouTube, Vimeo ya da Twitch bağlantısını Medya kartına ya da balona yapıştır;
  ötekilerin üstünde duran küçük bir pencerede oynar, düğmeleri kartta da vardır. Bir istek her zaman onun
  üstünde açılır.
- **Odak.** 25 dakikalık ya da 5 ile 180 arası bir sayaç, istersen yağmur, rüzgâr, deniz ya da uğultuyla. O
  işlerken yalnızca sana ihtiyacı olan ses çıkarır; süre dolunca mola önerir.
- **Sistem.** Bilgisayarını neyin yavaşlattığını bir cümleyle söyler: bildiğin adlarıyla programların ya da
  ajanların. Altında bilgisayarın kendi düğmeleri: ses ve hoparlör, tek basışla bütün mikrofonlar, parlaklık,
  koyu ya da açık, kilit, ekran görüntüsü. Fincan onu uyanık tutar, istersen yalnızca [ajan
  çalışırken](docs/kullanim.md#ajan-çalışırken-bilgisayarı-uyanık-tutmak).
- **Raf.** Adaya bıraktığın dosya, sana gerekene kadar orada durur: ajanının görmesi gereken ekran görüntüleri
  gibi. İstediğin pencereye sürüklersin, istersen hepsini birden. Nobi yalnızca dosyanın yerini aklında tutar,
  hiçbir şeyi kopyalamaz. Birine basınca onu maskota verirsin.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/card-day-day.webp"><img src="docs/media/tr/card-day.webp" width="49%" alt="Gün kartı: notu olan günlerin altında noktalarla bir hafta, yeni not yazılan bir satır, saatleriyle bugünün notları ve “Bugüne taşı” yazısıyla önceki günden kalan bir iş"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/card-focus-day.webp"><img src="docs/media/tr/card-focus.webp" width="49%" alt="Odak kartı: içinde 25:00 yazan bir halka, sürenin ne için olduğunun yazıldığı kutu, süreyi kısaltıp uzatan düğmeler ve Başlat"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/card-weather-day.webp"><img src="docs/media/tr/card-weather.webp" width="49%" alt="Hava kartı: 8° ve “18:00 gibi yağmur, şemsiyeni al”, yağışlı olanların altında mavi bir çizgiyle önündeki on iki saat ve iki çıkış saati: “Eve 18:00, Yağmur %70” ve “İşe 08:15, Buzlanma olabilir”"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/card-system-day.webp"><img src="docs/media/tr/card-system.webp" width="49%" alt="Sistem kartı: “İşlemciyi Google Chrome yoruyor: %58”, altında Chrome ile Visual Studio Code ve her birinin ne kadar kullandığı, yanında işlemci, bellek ve ekran kartı çubukları; en altta bilgisayarın kendi düğmeleri: ses, kulaklık, mikrofon, uyanık tutan fincan, koyu ya da açık görünüm, parlaklık, kilit ve ekran görüntüsü"></picture>
</p>

- **Başka yapay zekâlar için asistan.** ✦'ya bas, yaz ve ChatGPT, Claude, Gemini, Perplexity, Copilot, Grok,
  DeepSeek ya da Mistral'e gönder: uygulaması ya da sitesi açılır. Aynı kutudan terminalinde bir Claude Code
  oturumu da başlatırsın ([nasıl](docs/kullanim.md#asistan-ve-yeni-oturum)).
- **Söyle, yapsın.** `Ctrl+Alt+V`'ye basılı tut ve on yedi dilden birinde “durdur”, “ne yapıyor” ya da
  “reddet” de. Bilgisayarında anlaşılır; hiçbir ses bir isteğe izin vermez. **Ayarlar → Konuşma**'dan sen
  açana kadar kapalıdır ([neler söyleyebilirsin](docs/kullanim.md#sesli-komut)).

<p align="center"><picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/listen-day.webp"><img src="docs/media/tr/listen.webp" width="760" alt="Bir sesli komut söylenirken: ada sesin dalgasını ve söylenebilecek üç sözü gösteriyor; altında masaüstü maskotu, bir aslan, patisi kulağında dinliyor"></picture></p>

### 🔒 Gizlilik

- **Telemetri yok, Nobi hesabı da yok.** İnternete yalnızca senin istediğin ya da açtığın şey için çıkar: bir
  soru, hava durumu, bir takvim, bir video, bir güncelleme. [Gizlilik politikası](PRIVACY.md) her adresi, ne
  zaman sorulduğunu ve neyin gittiğini sayar.
- **Sorduğun, seçtiğine gider;** sen seçmeden kimseye sorulmaz. Maskota verdiğin dosya, metin ve resim de ona
  gider, Nobi kopyasını tutmaz. Mikrofon yalnızca sen bir komut söylerken ya da maskotla konuşurken açıktır ve
  ada bunu gösterir.
- **Kalanı bilgisayarında durur:** ayarlar, geçmiş, notlar, ajanın sildikleri. API anahtarları, token'lar,
  parolalar ve kart numaraları istek geçmişe yazılmadan maskelenir. Kendi anahtarların ve oturumların sistemin
  parola kasasındadır.

Tamamı için: [gizlilik politikası](PRIVACY.md).

### Kod imzalama politikası

Ücretsiz kod imzalama [SignPath.io](https://signpath.io) tarafından, sertifika
[SignPath Foundation](https://signpath.org) tarafından sağlanmaktadır. Şimdiye kadarki sürümlerin
hiçbiri kod imzalı değil: başvuru kabul edilip imzalama açılınca Windows sürümleri
imzalı çıkar ve her sürümün notları dosyalarının imzalı olup olmadığını söyler. O zamana kadar her
indirdiğin dosyayı `SHA256SUMS.txt` ile, nerede derlendiğini de
[GitHub'ın kaydıyla](docs/kurulum.md#2-dosyayı-indirme-ve-doğrulama) doğrula. Neyin imzalandığı, bir
sürümün nasıl onaylandığı ve kimin onayladığı: [Kod imzalama politikası](CODE_SIGNING_POLICY.md).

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
çıkar. İzin isteği cevabını bekler: risk motoru onu puanlar, ilk sözü kuralların söyler;
bir kural, güvenilir bir proje ya da oturum izni kararı anında verebilir. Gerisi adada bir karta
dönüşür, senin kararın da aynı yoldan geri döner. Claude Code'un yapacağı diğer her çağrıdan önce relay
tek bir söz için kısa bir an bekler: devam et ya da önce sor. Fren budur; Nobi, bir komutun silmek üzere
olduklarını da o anda saklar. Bir çağrıdan sonra ve tur biterken bir kez daha sorar: adada yazdığın mesaj
ya da durmasını istediğin ajana böyle ulaşır. Diğer ajanlar da kendi hook'larıyla, OpenCode ve Amp küçük
bir eklentiyle, aynı relay'i kullanır.

### Claude Code'u asla rehin tutmaz

| Durum | Ne olur |
| --- | --- |
| Nobi çalışmıyor | Relay dinleyen kimseyi bulamaz, hiçbir çıktı vermeden hemen çıkar ve Claude Code her zamanki gibi terminalde sorar. Var olan ama meşgul bir pipe (Windows) ya da kuyruğu dolu kalan bir soket (Linux) için en fazla **300 ms** bekler. |
| Claude Code bir şey çalıştırmak üzere | Relay uygulamadan tek bir söz bekler: birkaç milisaniye. Çok sayıda dosya silen bir komut, onlar saklanırken 2,5 sn'ye kadar; paket kuran bir komut, paket denetimi açıksa 3 sn'ye kadar bekleyebilir. **3 sn** içinde söz gelmezse (uygulama daha çok zaman istediyse 8 sn) çağrı, Nobi yokmuş gibi devam eder. |
| Claude Code bir şeyi çalıştırdı ya da turu bitiyor | Relay senden mesaj olup olmadığını, durup durmayacağını sorar: birkaç milisaniye, en çok **1,5 sn**. |
| Nobi donmuş (askıya alınmış, hata ayıklayıcıda durdurulmuş) | Sistem relay'in bağlantısını yine alır ama kimse cevap vermez: kimsenin beklemediği bir olay 2 sn'si içinde biter, çalışmak üzere olan bir çağrı **3 sn**, bitmiş bir çağrı **1,5 sn** sonra devam eder, bir izin isteği ise Claude Code terminalde sormadan önce relay'in tam **110 sn**'sini bekler. |
| Ada kartı gösteremiyor | Uygulama, kartın ekranda ya da sırada olduğunu doğrulaması için adaya **800 ms** tanır. Doğrulama gelmezse istek terminale döner; geç doğrulanan kart da adadan kalkar. |
| Kimse yanıt vermiyor | Süre dolmadan yirmi saniye önce ada bunu bir kez daha söyler. Uygulama **108 sn**, relay **110 sn** sonra bırakır (hook'un kendisi 120 sn zaman aşımıyla kayıtlıdır). Ardından Claude Code terminalde sorar. |
| İstek başka yerde biter | Terminalde cevaplarsan, turu kesersen ya da oturumu kapatırsan ajan beklemeyi bırakır, relay gider ve kart geri sayımı beklemeden adadan hemen kalkar. Geçmişte **Başka yerde yanıtlandı** yazar. |
| Duraklatıldı ya da sırada zaten on iki istek var | Yeni istekler doğrudan terminale gider. Nobi duraklatılmışken fren hiçbir şeyi durdurmaz. |
| Diğer bütün hook olayları | Gönder ve unut: bağlan, yaz, çık — kesin bir 2 sn bütçeyle. |
| Cursor'da Nobi cevap vermiyor | Nobi kapalı ya da duraklatılmışsa, isteği geri verdiysen, sıra doluysa ya da süre dolduysa relay "sor" (ask) cevabı verir ve Cursor sana kendisi sorar. MCP sunucularına yapılan çağrılar bunun dışındadır: Cursor'un Auto-review modu, hook açıkça hayır demedikçe onları yapar; bu yüzden sana sorulup da izin vermediğin çağrı reddedilir, ajana önce sana sorması söylenir. Nobi'nin Cursor izin hook'ları ise güvenli tarafta kapanır (fail-closed): relay hiç çalışamazsa (örneğin klasörü silindiyse) Cursor, hook'lar kaldırılana kadar kabuk ve MCP komutlarını engeller. |
| Qwen Code | Bir hook'u en çok **60 sn** bekler; ada bu yüzden 55 sn sonra bırakır ve Qwen kendi penceresinde sorar. |
| Frenin beklettiği Codex, Copilot CLI ya da OpenCode | **108 sn** cevapsız kalan çağrı reddedilir, ajana önce sana sorması söylenir. Başka kimse sormayacağı için bunlardan kırka kadarı sırada bekler. Ada kartı gösteremiyorsa, Nobi duraklatılmış ya da kapalıysa çağrı, Nobi yokmuş gibi devam eder. |
| Claude masaüstü uygulaması | `PermissionRequest` hook'unu hiç çalıştırmadığı için Nobi, uygulamanın kendi denetiminden önce gelen `PreToolUse` üzerinden sorar. Soru sorabilecek her komut, düzenleme, web isteği ve MCP çağrısı adayı bekler; **Claude izin kurallarının zaten izin verdikleri de dahil**. Bir ajanın ekrandaki adımlarından yalnızca ORTA ve üstü olanlar bekler; onlarcası birden gelir ve uygulama programı ya da siteyi zaten sormuştur. Kimse cevap vermezse uygulamanın kendi davranışı en fazla **108 sn** sonra devreye girer. Bir masaüstü oturumunu başında kimse olmadan çalışmaya bırakmadan önce Nobi'yi tepsiden duraklat (istekler o zaman doğrudan geri döner) ya da DÜŞÜK istekleri güvenilir bir proje veya kurallarla geçir. Plan modunda Claude Code bir hook'un değişiklik yapan çağrılara verdiği onayı yok saydığından Nobi bu çağrıları adada bekletmez; Claude'un soruları ve planı yine adaya gelir. |

## Kurulum

Nobi **Windows 10 ve 11**'de (64 bit), **macOS 11 ya da üstünde** (Apple Silicon ve Intel) ve
**Linux**'ta (x86-64, X11 ya da Wayland) çalışır. Aynı sistemde çalışan
[Claude Code](https://code.claude.com/docs/en/overview) gerekir — WSL ya da bir konteyner içindeki
Claude Code ayarlarını başka bir yerde tutar, kapsam dışıdır.

| Sistem | İndir | Sonra |
| --- | --- | --- |
| **Windows** 10 ve 11, 64 bit | `Nobi-x.y.z-setup.exe` | Çalıştır: yalnız senin hesabına, yönetici izni istemeden kurulur. |
| **macOS** 11 ya da üstü, Apple Silicon ve Intel | `Nobi-x.y.z-macos-universal.dmg` | Baykuşu **Uygulamalar** klasörüne sürükle. |
| **Linux** x86-64: Debian, Ubuntu, Mint… | `Nobi-x.y.z-linux-amd64.deb` | `sudo apt install ./Nobi-x.y.z-linux-amd64.deb` |
| **Linux** x86-64: her dağıtım | `Nobi-x.y.z-linux-amd64.AppImage` | `chmod +x Nobi-*.AppImage`, sonra çalıştır. |

1. **İndir.** Sistemine uygun dosyayı ve `SHA256SUMS.txt`'yi
   [son sürümden](https://github.com/tahap0l/nobi/releases/latest) al. `x.y.z` sürüm numarasıdır; her
   dosya adında sürüm olmadan da orada durur (`Nobi-setup.exe`…).
2. **Doğrula.** Çıkan değer, `SHA256SUMS.txt`'de o dosya için yazanla aynı olmalı:

   | Sistem | Komut |
   | --- | --- |
   | Windows, PowerShell'de | `Get-FileHash .\Nobi*setup.exe -Algorithm SHA256` |
   | macOS | `shasum -a 256 Nobi*macos-universal.dmg` |
   | Linux | `sha256sum --check --ignore-missing SHA256SUMS.txt`; `OK` yazar |

   4.6'dan itibaren bu dosyaların her birinin, hangi iş akışından ve hangi commit'ten derlendiğini söyleyen
   imzalı bir kaydı da var: `gh attestation verify <dosya> --repo tahap0l/nobi`, GitHub'ın kendi komut satırı
   aracıyla, onu denetler.

3. **Aç.** Sürümler henüz kod imzalı değil ve Apple'ın onayından geçmedi (notarize edilmedi); bu yüzden
   ilk seferde üstelemen gerekir: Windows'ta **Ek bilgi → Yine de çalıştır**, Mac'te **Bitti**, sonra
   **Sistem Ayarları → Gizlilik ve Güvenlik → Yine de Aç**.

[Kurulum kılavuzu](docs/kurulum.md) her adımı [Windows](docs/kurulum.md#3-kurulum),
[macOS](docs/kurulum.md#macos) ve [Linux](docs/kurulum.md#linux) için (bileşikleştirici, tepsi ve
Wayland dahil) anlatır; güncelleme, kaldırma, sorun giderme ve
[kaynaktan derleme](docs/kurulum.md#12-kaynaktan-derleme) de orada.

> [!IMPORTANT]
> **Linux'ta YÜKSEK ve KRİTİK istekler terminalde onaylanır.** X11, senin hesabınla çalışan her
> programın gerçek fare üzerinden tıklamasına izin verir ve böyle bir tıklamayı seninkinden ayıran
> hiçbir şey yoktur; bu yüzden ada orada yalnızca DÜŞÜK ve ORTA istekleri onaylar. YÜKSEK ya da
> KRİTİK bir kart nedenini söyler ve **Terminale bırak** (Cursor isteğinde **Cursor'a bırak**) ile
> **Reddet** sunar.

## Nobi'yi ilk açtığında

Baykuş ekranın üstünde selam verir, ardından ada kenara çekilir ve Nobi bildirim alanından (Mac'te menü
çubuğundan, Linux'ta sistem tepsisinden) nöbetini sürdürür. İlk açılışta ayrıca kısa bir hoş geldin sihirbazı
açılır: maskotunu ve dilini seç, ajanlarını bağla, sağlık testini çalıştır, bitti. Test geçince denemen için
bir istek de gönderebilir, zararsız ya da tehlikeli; ne cevap verirsen ver hiçbir şey çalışmaz. Bitirince
maskot masaüstünün köşesine de gelir; istemezsen son sayfada kapatırsın. Sihirbazı atlayabilirsin: oradaki
seçimlerin hepsi Ayarlar'da da var, **Ayarlar → Hakkında** da onu yeniden açar.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/wizard-day.webp"><img src="docs/media/tr/wizard.webp" width="760" alt="İlk açılışta gelen hoş geldin sihirbazı: dört adım (Hoş geldin, Bağlantı, Sağlık testi, Hazır), dil seçimi ve seçilecek maskotlar"></picture>
</p>

Nobi, Claude Code'u `~/.claude/settings.json` dosyasındaki hook'larla görür. Sihirbazın **Bağlantı**
adımı — ya da istediğin zaman **Ayarlar → Ajanlar → Claude Code → Bağla…** — onları dikkatle ekler:
yapılacak değişikliği fark (diff) olarak görürsün, önce tarihli bir yedek alınır, diğer ayarların,
yorumların ve başka araçların hook'ları olduğu gibi kalır, sen tıklamadan hiçbir şey yazılmaz. Sonra **Sağlık
testi**'ne bas; relay'i Claude Code'un çalıştırdığı gibi çalıştırır. O sırada açık olan oturumları
yeniden başlat: Claude Code hook'ları oturum başlarken okur.

Aynı adım bilgisayarında bulduğu diğer ajanları da listeler. Sonradan ChatGPT Work ve Codex, Cursor / Grok
Build, Gemini CLI, Qwen Code, Copilot CLI, Antigravity, Amp ve OpenCode **Ayarlar → Ajanlar**'dan, her biri
aynı incelenen farktan sonra bağlanır. [Hangisinden ne
bekleyeceğini](docs/kurulum.md#diğer-ajanlar-isteğe-bağlı) ve [başka bir
aracın](docs/kurulum.md#başka-bir-araç) oturumlarını nasıl göstereceğini kılavuz anlatır.

## Kullanım

Adada ne var, bir kart senden ne ister, bir komutun riski nasıl anlaşılır; kurallar, maskot, takvimlerin ve geri kalan
her şey **[kullanım kılavuzunda](docs/kullanim.md)**. **Ayarlar → Hakkında → Kullanım kılavuzu** da onu açar.

### Kısayollar

| Eylem | Varsayılan |
| --- | --- |
| Adayı aç/kapat | `Ctrl+Alt+N` |
| İsteği reddet | `Ctrl+Alt+D` |
| DÜŞÜK isteğe izin ver | Atanmamış |
| Rahatsız etmeyi aç/kapat | Atanmamış |
| Maskota sor | `Ctrl+Alt+Space` |
| Ekranıma bak: maskota ekranını sor | Atanmamış |
| Maskotla konuş, bitince kapat | Atanmamış (Windows, macOS) |
| Ajanları durdur | Atanmamış |
| Maskotu gizle/çağır | Atanmamış |
| Sesli komut ver: basılı tut ya da bir kez bas | `Ctrl+Alt+V`, sesli komut açıkken |

Her pencerede çalışırlar. Mac'te Ctrl, ⌃ Control; Alt, ⌥ Option tuşudur. **Ayarlar → Kısayollar** onları değiştirir;
[Wayland'de neyin geçerli olduğunu ve izin veren kısayolun neden kapalı olduğunu](docs/kullanim.md#kısayollar)
kılavuz söyler.

## Güvenlik modeli

> [!IMPORTANT]
> Nobi ikinci bir göz, bir sandbox değil. Risk motoru sezgisel kurallardan oluşur: bariz olanı ve
> klasik olanı yakalar, kararlı bir saldırgan onu atlatabilir; DÜŞÜK "belirgin bir şey yok"
> demektir, asla "güvenli" değil.

Kattığı şey görünürlük, tehlikeli işlerde bilinçli bir yavaşlama ve okuyabileceğin gerekçelerdir.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/settings-security-day.webp"><img src="docs/media/tr/settings-security.webp" width="760" alt="Ayarlar'daki Güvenlik sayfası: Sadece DÜŞÜK'e ayarlı otomatik izin ve her risk seviyesinin ne istediği; altında, ajan kendisi karar verirken YÜKSEK ve KRİTİK'e, hiç sormaması söylendiğinde yalnız KRİTİK'e ayarlı fren"></picture>
</p>

Özen gösterdiği şeyler: kart tam olarak neyin çalışacağını gösterir; YÜKSEK ve KRİTİK onaylar Rust'ın
zorladığı bir basılı tutma ister; onaylar "İzin ver" butonunun üzerinde yapılmış fiziksel bir fare
tıklamasından gelmelidir — bir tıklama, bir onay, az önce açılmış bir kartta asla — yani bir betik ajan
adına "İzin ver"e basamaz (Linux'ta X11 bir programın gerçek fare üzerinden tıklamasına izin verdiği için
bu denetim orada yalnızca bir yavaşlatıcıdır; YÜKSEK ve KRİTİK istekler orada terminalde onaylanır); fren
yalnızca soru ekler, hiçbirini cevaplamaz; ses bir soruyu cevaplayabilir, bir isteği reddedebilir,
hiçbirine izin veremez; bağladığın telefon yalnızca DÜŞÜK ve ORTA'ya, o da yalnızca onu eşleştiren kişi
basarsa izin verebilir; relay ile uygulama sadece senin hesabının açabildiği bir named pipe (Windows) ya
da Unix soketi (macOS, Linux) üzerinden konuşur ve relay karşı uçtaki uygulamanın senin hesabınla
çalıştığını denetler; Nobi'nin kendi dosyalarını değiştirmek, relay'ini değiştirmek ya da hook'larını
kaldırmak her sistemde KRİTİK sayılır; geçmiş sırları maskeler, CSV dışa aktarımı formül enjeksiyonuna
karşı korumalıdır.

Yapamadıkları: zaten senin hesabınla çalışan bir zararlıyı durdurmak, terminalde verdiğin onayları
görmek ya da her sahte girdiyi gerçeğinden ayırmak. Tehdit modelinin tamamı ve bir güvenlik
açığını nasıl bildireceğin için [SECURITY.md](SECURITY.md)'ye bak.

## SSS

<details>
<summary><b>Claude Code'u yavaşlatır ya da bloklar mı?</b></summary>

Hayır. Relay küçük, yerel bir program: bağlanır, olayı teslim eder ve çıkar; kesin 2 saniyelik
bir bütçesi vardır, pratikte çok daha azını kullanır (**Sağlık testi** senin makinendeki
gidiş-dönüş süresini gösterir). Nobi çalışmıyorsa relay hemen çıkar. Ajanın her çağrısından önce ve
sonra uygulamanın sözünü bekler: birkaç milisaniye. İzin istekleri daha uzun bekler; o da sadece kart
gerçekten ekranındayken ve terminal devralmadan önce en fazla 110 saniye.
Paket denetimi açıkken bir şey kuran istek, kartı açılmadan önce bu sürenin en çok 3 saniyesini kayıt
sunucularını bekleyerek geçirir.

</details>

<details>
<summary><b>Claude Code'u otomatik modda kullanıyorum. Nobi o zaman ne yapar?</b></summary>

İkinci bir göze asıl orada ihtiyacın var. Claude Code bu modda kendi karar verir ve izin isteği
göndermez; Nobi her çağrıyı çalışmak üzereyken okur. `git push --force`, `rm -rf src` ya da
`curl … | bash` için Claude Code yine sorar ve kart adada açılır; `ls`, bir düzenleme ya da
`rm -rf node_modules` sessizce geçer. Betikte (`claude -p`) soracak kimse yoktur; frenin durdurduğu
çalışmaz ve Claude nedenini öğrenir. Ayarı **Ayarlar → Güvenlik → Fren**'de.

</details>

<details>
<summary><b>Ajan bana gereken bir şeyi sildi. Geri alabilir miyim?</b></summary>

Onu çalıştırdığı bir komut sildiyse ya da git'e değişikliklerini attırdıysa büyük olasılıkla evet: adada
oturumu ya da **Ayarlar → Geçmiş**'i aç ve **Geri al**'a tıkla. O sırada Nobi'nin çalışıyor olması gerekir ve
[saklayamadığı şeyler](docs/kullanim.md#ajanın-sildiğini-geri-alma) vardır. Claude Code'un kendi
düzenlediklerini kendi `/rewind`'i geri getirir.

</details>

<details>
<summary><b>Bir web sayfası ya da dosya ajanımı kandırabilir mi?</b></summary>

Deneyebilir: ajan için sayfadaki bir cümle, seninkine çok benzer. Nobi, ajanın okuduğu her şeyde emir veren
metin arar; bulunca ajanı uyarır, sana haber verir ve o oturumun sonraki isteklerine daha sıkı bakar.
Bilinen yolları tanır, hepsini değil; şüpheli bir şey söylemeyen bir sayfa da yanlış olabilir. Sonunda seni
koruyan yine aynı şey: geri alınamayacak olan seni bekler.

</details>

<details>
<summary><b>Bir yere veri gönderiyor mu?</b></summary>

Nobi'nin telemetrisi, hata raporu ya da kendi hesabı yok. Dışarı çıkan, senin istediğin ya da açtığındır:

- bir soru, yanında verdiklerinle, yanıtlasın diye seçtiğine gider, sen seçmeden hiçbir yere; maskotla
  konuşurken sesin OpenAI'ye (ChatGPT planınla bu, OpenAI'nin Codex'i üzerinden olur; sende yoksa bir kez
  npm'in kaydından iner);
- hava kartının yerleri Open-Meteo'ya, bir takvimin adresi o takvimi tutana sorulur; Nobi'nin kendi
  penceresindeki video YouTube'dan, Vimeo'dan ya da Twitch'ten, günün kurları frankfurter.dev'den gelir;
- paket denetimini açarsan paketlerin adları kayıtlarına ve OSV'ye, telefon bağlarsan cevaplanmayan istekler,
  gizli değerler çıkarılarak, Telegram botuna gider;
- yeni sürüm, sen bastığında ya da açarsan günde bir kez, GitHub'a sorulur; yeni sürüm ve sesli komut dosyası
  sen isteyince oradan iner.

[Gizlilik politikası](PRIVACY.md) her adresi, ne zaman sorulduğunu ve neyin gittiğini sayar.

</details>

<details>
<summary><b>Nobi kapalıysa, duraklatılmışsa ya da çökerse ne olur?</b></summary>

Ajanların, Nobi hiç kurulmamış gibi devam eder: dinleyen kimse yoksa (ya da ada duraklatılmışsa) relay
çıktı vermeden çıkar ve her biri eskisi gibi kendi penceresinde sorar. O sırada adada bekleyen bir istek de
böyle devam eder. Engelleyen tek durum, relay'i hiç çalışamayan bir Cursor hook'udur — bkz.
[Kaldırma](#kaldırma).

</details>

<details>
<summary><b>macOS'ta çalışır mı? Linux'ta?</b></summary>

İkisinde de evet. macOS 11 ve üstünde ada menü çubuğunun altında, hiç odak çalmayan bir panel olarak
durur; tam ekranda sessizlik çalışır; **Pencereye git** Terminal'de ve iTerm2'de oturumun kendi
sekmesini açar, başka uygulamalarda belirli bir pencereyi değil uygulamayı öne getirir. Linux'ta ada
X11'de (bir bileşikleştiriciyle) ya da XWayland üzerinden Wayland'de çalışır; Wayland'de genel
kısayollar, **Pencereye git** ve tam ekranda sessizlik yalnız X11 pencerelerini görür;
[`nobi toggle` ve benzerlerine](docs/kurulum.md#wayland) verdiğin tuşlar ise orada her yerde çalışır. Medya
kartı MPRIS destekleyen her oynatıcıyla çalışır. Linux'ta YÜKSEK ve KRİTİK istekler adada değil,
terminalde onaylanır.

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
**Pencereye git** tmux'ta, kitty'de, WezTerm'de, Terminal.app'te ve iTerm2'de oturumun kendi sekmesini
ya da bölmesini açar; başka yerde oturumun süreç zincirini izleyerek yaşadığı pencereyi (Mac'te
uygulamayı) bulur, bulamazsa proje klasörünü açar. kitty'de uzaktan kumandanın açık olması gerekir
(`kitty.conf`'ta `allow_remote_control` ve `listen_on`); Mac'te sistem, Nobi'nin Terminal'i ya da
iTerm2'yi denetleyip denetleyemeyeceğini bir kez sorar.

</details>

<details>
<summary><b>Claude kendi isteklerini Nobi üzerinden onaylayabilir mi?</b></summary>

Ada üzerinden hayır: onaylar fiziksel bir tıklamadan gelmeli, izin kısayolu varsayılan olarak
kapalı ve sadece DÜŞÜK risk için, YÜKSEK ve KRİTİK ise basılı tutma istiyor — Linux'ta, bir program
gerçek fare üzerinden tıklayabildiği için, bunlar adada hiç onaylanamıyor. Sesle de hayır: söylenebilecek
hiçbir şey bir isteğe izin vermez. Bağladığın bir telefon üzerinden de hayır; bir program Telegram'ını senin
yerine kullanabiliyorsa başka, o zaman da yalnızca DÜŞÜK ve ORTA. Ama onaylanmış bir
komutun başlattığı her şey senin yetkilerinle çalışır ve örneğin Claude Code'un ayarlarını,
Nobi'nin kendi ayarlarını değiştirebilir ya da hook'larını kaldırabilir — tam da bu yüzden böyle
istekler KRİTİK sayılır. Ayrıntılar [tehdit modelinde](SECURITY.md).

</details>

<details>
<summary><b>Claude masaüstü uygulamasında zaten izin verdiğim komutlar neden adayı bekliyor?</b></summary>

Masaüstü uygulaması Claude Code'un `PermissionRequest` hook'unu hiç çalıştırmaz; bu yüzden Nobi, uygulamanın
kendi izin denetiminden önce gelen ve Claude'daki izin listeni göremeyen `PreToolUse` üzerinden sorar.
Kimsenin cevaplamadığı bir istek en fazla 108 sn bekler, sonra uygulama normalde nasıl karar verecekse öyle
karar verir. Böyle bir oturumu başında kimse olmadan bırakmadan önce Nobi'yi duraklat ya da DÜŞÜK istekleri
güvenilir bir proje veya kurallarla geçir. Plan modunda Claude Code bir hook'un komutlara ve düzenlemelere
verdiği onayı yok saydığından Nobi onları uygulamaya bırakır; Claude'un soruları ve planı yine adaya gelir.
Bir ajanın ekranda yaptıkları yalnızca ORTA'dan başlayarak bekler.

</details>

## Kaldırma

> [!WARNING]
> Nobi'nin hook'ları ajanların kendi ayar dosyalarında durur. Uygulamayı silmeden önce onları çıkar:
> relay silinince Claude Code her adımda bir hook hatası bildirir, Cursor da girdileri kaldırılana
> kadar her kabuk ve MCP komutunu engeller.

| Sistem | Yapılacak |
| --- | --- |
| **Windows** | **Ayarlar → Uygulamalar → Yüklü uygulamalar → Nobi → Kaldır**. Kaldırma programı hook'ları da çıkarır. |
| **macOS** | Terminal'de `/Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks` çalıştır, Nobi'den menü çubuğundan çık ve onu Uygulamalar'dan Çöp Sepeti'ne taşı. |
| **Linux** | `nobi --remove-hooks` çalıştır (AppImage da aynı seçeneği alır), Nobi'den tepsiden çık, sonra `sudo apt remove nobi` çalıştır ya da AppImage'ı sil. |

`--remove-hooks` yalnızca Nobi'nin kendi girdilerini, her dosyanın yanına tarihli bir yedek bırakarak
kaldırır; diğer ayarlara ve başka araçların hook'larına dokunmaz. Her değişikliği incelemek istersen
önce bağlantıları Ayarlar'dan kaldır. Ayarların, notların ve geçmişin bilgisayarında kalır; nerede
olduklarını ve onları nasıl sileceğini kılavuz söyler: [Windows](docs/kurulum.md#9-kaldırma),
[macOS](docs/kurulum.md#kaldırma), [Linux](docs/kurulum.md#kaldırma-1).

## Geliştirme

```powershell
npm run dev          # yalnız arayüz, tarayıcıda, demo verilerle
npm run tauri dev    # gerçek uygulama, canlı yenilemeyle
npm test             # Rust testleri; arayüzünkiler npm run test:ts
```

Katkılara açığız. Kurulum, bütün komutlar, demo sayfaları, kodda neyin nerede olduğu, temel kurallar ve
yanlış pozitif bildirimi için [CONTRIBUTING.md](CONTRIBUTING.md)'ye bak (İngilizce).

## Yol haritası

Söz değil, fikir:

- **İmzalı Windows sürümleri**, SignPath Foundation üzerinden — sürüm iş akışı hazır; bkz.
  [kod imzalama politikası](CODE_SIGNING_POLICY.md).
- **Apple onaylı (notarize) macOS sürümleri**, Gatekeeper dolambaçsız açsın diye. Proje bir Apple
  Developer ID aldığında sürüm iş akışı imzalayıp onaya göndermeye hazır.
- **Daha çok ajan** — Antigravity ile Amp'in adadan cevaplanması, hook ya da izin API'si sunan başka
  kodlama ajanları ve Codex'in ve Cursor'un yaptıklarının daha fazlası için izin istekleri.
- **Yerel bir Wayland adası**; kısayollar, **Pencereye git** ve tam ekranda sessizlik her pencereyi
  görsün diye.
- **Linux'ta sesle yazma**; sistemin kendi dikte özelliği yok.
- **Daha keskin kurallar** — daha geniş kapsam, daha az yanlış pozitif. Bildirimlerin çok değerli.

## Lisans

[MIT](LICENSE). Üçüncü taraf bildirimleri için [NOTICE.md](NOTICE.md)'ye bak; Nobi'nin derlendiği paketlerin
lisansları uygulamayla birlikte gelir (**Ayarlar → Hakkında → Üçüncü taraf lisansları**). Nobi'nin birlikte
çalıştığı yapay zekâların ve ajanların adları ve logoları sahiplerinindir; hiçbirinin Nobi ile bir bağı yok.
