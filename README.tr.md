<h1 align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="44" height="44" alt="" valign="middle">&nbsp; Nobi
</h1>

<p align="center">
  <b>Yapay zekâ ajanının ne çalıştıracağını önceden gör.</b><br>
  Tek satır ne olacağını söyler, seviye ne kadar riskli olduğunu; karar sende kalır.
</p>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/nobi-day.webp"><img src="docs/media/tr/nobi.webp" width="760" alt="On iki saniyede Nobi. Bir ajan çalışıyor; KRİTİK bir istek gelince ada ekranın üstünde açılıyor, “İnternetten indirilen kodu doğrudan çalıştırıyor” diyor ve komutun riskli kısımlarını tek tek işaretliyor. İstek reddediliyor. DÜŞÜK bir isteğe, npm test'e tek tıkla izin veriliyor; ada “shop-web bitti” diyerek kapanıyor."></picture>
</p>

<p align="center">
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-setup.exe"><img src="https://img.shields.io/badge/Windows-setup.exe-0078D4?style=for-the-badge" alt="Windows için indir"></a>
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-macos-universal.dmg"><img src="https://img.shields.io/badge/macOS-universal.dmg-333333?style=for-the-badge" alt="macOS için indir"></a>
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.deb"><img src="https://img.shields.io/badge/Linux-.deb-A81D33?style=for-the-badge" alt=".deb indir"></a>
  <a href="https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.AppImage"><img src="https://img.shields.io/badge/Linux-AppImage-1F6FEB?style=for-the-badge" alt="AppImage indir"></a>
</p>

<p align="center">
  <a href="https://tahap0l.github.io/nobi/demo/"><b>Tarayıcında dene</b></a> · <a href="https://tahap0l.github.io/nobi/">Web sitesi</a> · <a href="docs/kurulum.md">Kurulum</a> · <a href="docs/kullanim.md">Kılavuz</a> · <a href="CHANGELOG.md">4.9.2</a> · <a href="README.md">English</a> · <b>Türkçe</b>
</p>

<p align="center"><sub>Ücretsiz, MIT · hesap yok, telemetri yok · Windows, macOS, Linux · Claude Code, Codex, Cursor ve 30 ajan daha · 17 dil</sub></p>

## Ne yapar

Terminalde `npm test` için gelen istekle `curl … | bash` için gelen istek aynı görünür; ikisini de okumadan
onaylamak kolaydır. Nobi onları göreceğin yere taşır: ekranının üstündeki küçük bir çubuğa, yani adaya; yanında
da maskotu durur. Ücretsiz ve açık kaynaklıdır, Windows'ta, macOS'ta ve Linux'ta çalışır, on yedi dil konuşur ve
üç iş görür.

1. **Riskli bir şey çalışmadan önce sana sorar.** Her izin isteğinin DÜŞÜK'ten KRİTİK'e bir seviyesi olur. Kart
   ne olacağını tek satırda söyler, sonra bunun neden riskli olduğunu ve tam olarak neyin çalışacağını gösterir.
   YÜKSEK ve KRİTİK için düğmeyi basılı tutman gerekir. Claude Code otomatik moddayken bile geri alınamayacak
   işlemler senin onayını bekler. Bir komutun sildiği dosyaların çoğunu geri getirebilirsin.
2. **Bütün ajanlarını tek yerde gösterir, yenisini de başlatır.** Sana ihtiyacı olan en üsttedir. Doğru terminali
   aramadan sorusunu cevapla, planını onayla, ona yaz ya da onu durdur. Adadan bir ajanı ya da aynı iş için birkaçını
   başlat; her biri [projenin kendine ait bir kopyasında](docs/kullanim.md#ajan-başlatma-ve-yapay-zekâya-sorma) çalışır,
   şimdi ya da gece 3'te. Biri bittiğini söyleyince ada [bunun doğru olup
   olmadığını](docs/kullanim.md#bir-turdan-ne-çıktı) söyler: testlerin, gerçekten değişen dosyalar ve her biri için geri
   dönüş. Oradan commit'e, PR'a ve denetimlerine birer tıkla gidersin.
3. **Maskotu günün geri kalanında da yanında.** Onunla laflayabilirsin; üstüne bir dosya bırak (fatura, PDF, fotoğraf),
   ekranını göster; Windows'ta ve macOS'ta onunla konuş. Notu, sayacı, hesabı kendisi halleder. Kalanını senin
   ChatGPT'ne, Claude Code'una ya da Codex'ine sorar, istersen bir API anahtarını kullanır.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/card-weather-day.webp"><img src="docs/media/tr/card-weather.webp" width="61%" alt="Açık ada: en üstte noktasıyla biten bir oturum, altında çalışan iki oturum, listenin altında da Hava kartı: 8° ve “18:00 gibi yağmur, şemsiyeni al”, önündeki on iki saat ve iki çıkış saati: “Eve 18:00, Yağmur %70” ve “İşe 08:15, Buzlanma olabilir”"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/bubble-day.webp"><img src="docs/media/tr/bubble.webp" width="37%" alt="Baykuşun üstünde maskotun balonu. Bir mektubun fotoğrafı için “Bu ne?” diye sorulmuş: kasım ayı elektrik faturası, 17 Aralık'a kadar 84,20 € isteniyor. Yanıtın altında 14 Aralık için bir hatırlatma ve Kopyala düğmesi var"></picture>
</p>

Senden bir şey beklenmediğinde ada ekranın kenarına çekilir. [Canlı demo](https://tahap0l.github.io/nobi/demo/) gerçek
adayı tarayıcında açar, bir şey kurman gerekmez.

## Kurulum

1. **İndir.** Sistemine uygun dosyayı [son sürümden](https://github.com/tahap0l/nobi/releases/latest) al ve
   `SHA256SUMS.txt` ile doğrula. `x.y.z` sürüm numarasıdır. Her dosyanın sürümsüz adlı bir kopyası da vardır,
   `Nobi-setup.exe` gibi.

   | Sistem | İndir | Sonra |
   | --- | --- | --- |
   | **Windows** 10 ve 11, 64 bit | `Nobi-x.y.z-setup.exe` | Çalıştır: yalnız senin hesabına, yönetici izni istemeden kurulur. |
   | **macOS** 11 ya da üstü, Apple Silicon ve Intel | `Nobi-x.y.z-macos-universal.dmg` | Baykuşu **Uygulamalar** klasörüne sürükle. |
   | **Linux** x86-64: Debian, Ubuntu, Mint… | `Nobi-x.y.z-linux-amd64.deb` | `sudo apt install ./Nobi-x.y.z-linux-amd64.deb` |
   | **Linux** x86-64: her dağıtım | `Nobi-x.y.z-linux-amd64.AppImage` | `chmod +x Nobi-*.AppImage`, sonra çalıştır. |

2. **Aç.** Sürümler kod imzalı değil; bu yüzden Windows ve macOS ilk açılışı durdurur. Nasıl geçeceğin:
   [Windows](docs/kurulum.md#3-kurulum), [macOS](docs/kurulum.md#kurulum-ve-ilk-açılış).
3. **Ajanlarını bağla.** Kısa bir sihirbaz, ajanların ayar dosyalarındaki her değişikliği fark (diff) olarak
   gösterir ve ancak sen tıklayınca yazar. Sonra açık oturumları yeniden başlat.

Kurulum kılavuzu her adımı [Windows](docs/kurulum.md#3-kurulum), [macOS](docs/kurulum.md#macos) ve
[Linux](docs/kurulum.md#linux) için anlatır. Sunucundaki ve
konteynerdeki ajanlar [kendi SSH'ınla ve Docker'ınla bağlanır](docs/kullanim.md#başka-makinelerde-ve-konteynerlerde-çalışan-ajanlar);
WSL içindeki ajan desteklenmez.

> [!IMPORTANT]
> **Linux'ta YÜKSEK ve KRİTİK istekler terminalde onaylanır:** Nobi orada senin tıklamanı bir programın sahte
> tıklamasından ayıramaz. [Başka neler farklı](docs/kurulum.md#linuxta-neler-farklı)

## Ajanlar

Otuz üç ajanın oturumları adada görünür. On altısını oradan cevaplarsın, on birinde ada yalnızca Nobi'nin durdurduğunu
sorar, altısı kendi penceresinde sorar.

| Ajan | Adada görünen | Adadan cevaplanan |
| --- | --- | --- |
| **Claude Code** | Oturumlar, mesajlar ve araç etkinliği | İzin istekleri, sorular ve planlar; tam risk incelemesiyle |
| **Codex** | Oturumlar, mesajlar ve araç çağrıları | Hook'larının desteklediği izin istekleri |
| **Cursor** (ajanının adı artık Grok Build) | Oturumlar ve mesajlar | Kabuk ve MCP istekleri |
| **Qwen Code**, **Copilot CLI**, **OpenCode**, **Kilo Code**, **MiMo Code**, **ZCode**, **CodeBuddy Code**, **Oh My Pi**, **DeepSeek Harness**, **Deep Agents Code**, **Qoder**, **Kiro**, **Devin CLI** | Oturumlar, mesajlar ve araç çağrıları | İzin istekleri |
| **Pi**, **Kimi Code**, **Mistral Vibe**, **Command Code**, **Goose**, **Hermes**, **Factory Droid**, **Crush**, **Junie**, **Trae**, **Amp** | Oturumlar, mesajlar ve araç çağrıları | Nobi'nin çalışmadan durdurdukları |
| **Gemini CLI**, **Grok Build CLI**, **MiniMax Code**, **Cline**, **Auggie**, **Antigravity** | Oturumlar, mesajlar ve araç çağrıları | Hiçbiri: her biri kendi penceresinde sorar |

Cursor dışındakilerin hepsi adadan yazdıklarını okur, çoğu daha çalışırken; oradan durdurulabilirler de. Çoğu gerçek
programla denendi; Qoder, Kiro, Devin CLI, Factory Droid, Auggie, Crush, Junie, Trae, Antigravity ve Amp ise
yapımcılarının belgelerine göre yazıldı. [Hangisinden ne bekleyeceğin](docs/kurulum.md#diğer-ajanlar-isteğe-bağlı) ve [başka bir
aracın](docs/kurulum.md#başka-bir-araç) oturumlarının adada nasıl görüneceği kılavuzda yazıyor.

## Maskotlar

Otuz altı tane var: baykuştan Kangal'a, robottan arıya ve Kapadokya balonuna; hepsi üç boyutludur, kendi
ağırlığıyla hareket eder. Ajanının ne yaptığını ve bir isteğin ne kadar riskli olduğunu adada ya da
[masaüstünde](docs/kullanim.md#masaüstündeki-maskot) gösterirler. “Nasılsın” de ya da bir şaka iste; seçtiğin
maskot [kendi diliyle cevap verir](docs/kullanim.md#onunla-sohbet): anında, çevrimdışı, hesapsız. İstersen sorularını
yanıtlayan yapay zekâ ona [bir akıl](docs/kullanim.md#kendi-aklı) da verir: neyle meşgul olacağına kendisi karar
verir, anlattığını hatırlar, bir dileği olur ve günlük tutar.

Masaüstündeki maskot bir asistandır da. Uzun işin sonucunu mühürlü mektupla getirir, ajanın beklediği pencereyi
tıklatır, gününü çantasında taşır, toplantının kapısını açar, 3000 portu açılınca haber verir, laf arasında
söylediğin cuma günü sana şans diler. Onu bir hatanın üstüne bırak, neyi merak ettiğini sorsun.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/mascots-day.webp"><img src="docs/media/tr/mascots.webp" width="760" alt="Altı sırada otuz altı üç boyutlu maskot, her biri başka bir ruh hâlinde: alarmdaki şahin, Kangal ve nazar boncuğu, üç küçük yardımcıyı havada çeviren ahtapot, büyüteçli tilki, kulaklıklı Van kedisi, dizüstü bilgisayarlı robot, tabağında bir çay bardağı, su birikintisinde bir kâğıt gemi, kavanozunda bir Japon balığı ve Zümrüdüanka aralarında"></picture>
</p>

## Gizlilik ve güvenlik

- **Telemetri yok, Nobi hesabı da yok.** İnternete yalnızca senin istediğin ya da açtığın şey için çıkar.
  [Gizlilik politikası](PRIVACY.md#nobi-gizlilik-politikası) her adresi, ona ne zaman bağlanıldığını ve neyin
  gönderildiğini tek tek yazar.
- **İkinci bir göz, sandbox değil.** Risk motoru bariz olanı ve klasik olanı yakalar. Kararlı bir saldırgan onu
  atlatabilir; DÜŞÜK “belirgin bir şey yok” demektir, asla “güvenli” değil. Tehdit modeli ve bir güvenlik açığını
  nasıl bildireceğin [SECURITY.md](SECURITY.md)'de.
- **Ajanlarını bekletmez.** Kapalıyken ya da duraklatılmışken Nobi aradan çekilir, her ajan eskisi gibi kendi
  penceresinde sorar. [Nasıl çalıştığı](docs/kullanim.md#nasıl-çalışır)

## Belgeler

- [Kurulum kılavuzu](docs/kurulum.md): her sistem, ajanları bağlama, güncelleme, sorun giderme
- [Kullanım kılavuzu](docs/kullanim.md): ada, istekler ve kurallar, maskot, kartlar, sık sorulanlar
- [Güvenlik](SECURITY.md) (İngilizce) ve [gizlilik politikası](PRIVACY.md#nobi-gizlilik-politikası)
- [Sürüm notları](CHANGELOG.md) (İngilizce)
- [Katkıda bulunma](CONTRIBUTING.md) (İngilizce)

## Kaldırma

> [!WARNING]
> Nobi'nin hook'ları ajanların kendi ayar dosyalarında durur. Uygulamayı silmeden önce onları çıkar: çağırdıkları
> program silinince Claude Code her adımda bir hook hatası bildirir, Cursor da bütün kabuk ve MCP komutlarını engeller.

| Sistem | Yapılacak |
| --- | --- |
| **Windows** | **Ayarlar → Uygulamalar → Yüklü uygulamalar → Nobi → Kaldır**. Kaldırma programı hook'ları da çıkarır. |
| **macOS** | Terminal'de `/Applications/Nobi.app/Contents/MacOS/nobi --remove-hooks` çalıştır, Nobi'yi menü çubuğundaki simgesinden kapat ve Uygulamalar'dan Çöp Sepeti'ne taşı. |
| **Linux** | `nobi --remove-hooks` çalıştır (AppImage da aynı seçeneği alır), Nobi'yi tepsideki simgesinden kapat, sonra `sudo apt remove nobi` çalıştır ya da AppImage'ı sil. |

Yalnız Nobi'nin hook'ları çıkar, ajanların diğer ayarları olduğu gibi kalır. Nobi'nin ayarları, notların ve geçmişin
bilgisayarında kalır; [nerede oldukları](docs/kurulum.md#10-dosyalar-nerede) ve nasıl silinecekleri kılavuzda yazıyor.

## Geliştirme

```sh
npm run dev          # yalnız arayüz, tarayıcıda, demo verilerle
npm run tauri dev    # gerçek uygulama, canlı yenilemeyle
npm test             # Rust testleri; arayüzünkiler npm run test:ts
```

Katkılara açığız. Kurulum, bütün komutlar, kodda neyin nerede olduğu, temel kurallar ve yanlış alarm bildirimi için
[CONTRIBUTING.md](CONTRIBUTING.md)'ye bak (İngilizce).

## Lisans

[MIT](LICENSE). Üçüncü taraf bildirimleri için [NOTICE.md](NOTICE.md)'ye bak; Nobi'nin derlendiği paketlerin
lisansları uygulamayla birlikte gelir (**Ayarlar → Hakkında → Üçüncü taraf lisansları**). Nobi'nin birlikte
çalıştığı yapay zekâların ve ajanların adları ve logoları sahiplerinindir; hiçbirinin Nobi ile bir bağı yok.
