<div align="center">

<img src="src-tauri/icons/128x128@2x.png" width="112" height="112" alt="Nobi'nin baykuşu">

# Nobi

**Yapay zekâ ajanının ne çalıştırmak üzere olduğunu bil.**<br>
Nobi; Claude Code'un, Codex'in, Cursor'un ve başka kodlama ajanlarının yapmak istediğini okur, ne kadar<br>
riskli olduğunu ve nedenini söyler, kararı sana bırakır.

[![Windows](https://img.shields.io/badge/Windows-setup.exe-0078D4?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-setup.exe)
[![macOS](https://img.shields.io/badge/macOS-universal.dmg-333333?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-macos-universal.dmg)
[![Linux .deb](https://img.shields.io/badge/Linux-.deb-A81D33?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.deb)
[![Linux AppImage](https://img.shields.io/badge/Linux-AppImage-1F6FEB?style=for-the-badge)](https://github.com/tahap0l/nobi/releases/latest/download/Nobi-linux-amd64.AppImage)

<sub>İndirdiğin dosyayı çalıştırmadan önce [`SHA256SUMS.txt`](https://github.com/tahap0l/nobi/releases/latest/download/SHA256SUMS.txt) ile doğrula — nasıl yapılacağını [kurulum kılavuzu](docs/kurulum.md#2-dosyayı-indirme-ve-doğrulama) anlatır.</sub>

[![Son sürüm](https://img.shields.io/github/v/release/tahap0l/nobi?style=flat-square&label=s%C3%BCr%C3%BCm&color=2EA043)](https://github.com/tahap0l/nobi/releases/latest)
[![İndirmeler](https://img.shields.io/github/downloads/tahap0l/nobi/total?style=flat-square&label=indirme&color=2EA043)](https://github.com/tahap0l/nobi/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/tahap0l/nobi/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/tahap0l/nobi/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-2EA043?style=flat-square)](LICENSE)

[Web sitesi](https://tahap0l.github.io/nobi/) · [Canlı demo](https://tahap0l.github.io/nobi/demo/) · [Kurulum
kılavuzu](docs/kurulum.md) · [Kullanım kılavuzu](docs/kullanim.md) · [Sürüm notları](CHANGELOG.md) ·
[English](README.md) · **Türkçe**

</div>

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/critical-day.webp"><img src="docs/media/tr/critical.webp" width="760" alt="KRİTİK bir istek için Nobi onay kartı. İlk satırı ne olacağını söylüyor: internetten indirilen kodu doğrudan çalıştırıyor. Altında bir betiği bash'e veren ve AWS kimlik bilgilerini uzak bir makineye gönderen komut; riskli kısımlar vurgulu, üç bulgu listelenmiş, Reddet ve Basılı tut · İzin ver butonları"></picture>
</p>

<p align="center">
  <b>4.6 ile gelenler:</b> maskot sorularını yanıtlıyor, tıklayacağın yeri ekranda gösteriyor; ada da nereye
  koyarsan orada duruyor. <a href="CHANGELOG.md">Neler değişti</a>
</p>

## Ne yapar

Terminalde `npm test` için gelen istekle `curl … | bash` için gelen istek aynı görünür; ikisini de okumadan
onaylamak kolaydır. Nobi onları göreceğin yere taşır: ekranının üstündeki küçük bir çubuğa, yani adaya; yanında
da maskotu durur. Ücretsiz ve açık kaynaklıdır, Windows'ta, macOS'ta ve Linux'ta çalışır, on yedi dil konuşur ve
üç iş görür.

1. **Riskli bir şey çalışmadan önce sana sorar.** Her izin isteğinin DÜŞÜK'ten KRİTİK'e bir seviyesi olur. Kart
   ne olacağını tek satırda söyler, sonra bunun neden riskli olduğunu ve tam olarak neyin çalışacağını gösterir.
   YÜKSEK ve KRİTİK için düğmeyi basılı tutman gerekir. Claude Code otomatik moddayken bile geri alınamayacak
   işlemler senin onayını bekler. Bir komutun sildiği dosyaların çoğunu geri getirebilirsin.
2. **Bütün ajanlarını tek yerde gösterir.** Sana ihtiyacı olan en üsttedir. Doğru terminali aramadan sorusunu
   cevapla, planını onayla, ona yaz ya da onu durdur.
3. **Maskotu günün geri kalanında da yanında.** Ona yaz, üstüne bir dosya bırak (fatura, PDF, fotoğraf),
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
[Linux](docs/kurulum.md#linux) için anlatır. WSL ya da bir konteyner içindeki ajan desteklenmez.

> [!IMPORTANT]
> **Linux'ta YÜKSEK ve KRİTİK istekler terminalde onaylanır:** Nobi orada senin tıklamanı bir programın sahte
> tıklamasından ayıramaz. [Başka neler farklı](docs/kurulum.md#linuxta-neler-farklı)

## Ajanlar

Yirmi dört ajanın oturumları adada görünür. On dokuzunu oradan cevaplarsın, beşi kendi penceresinde sorar.

| Ajan | Adada görünen | Adadan cevaplanan |
| --- | --- | --- |
| **Claude Code** | Oturumlar, mesajlar ve araç etkinliği | İzin istekleri, sorular ve planlar; tam risk incelemesiyle |
| **Codex** | Oturumlar, mesajlar ve araç çağrıları | Hook'larının desteklediği izin istekleri |
| **Cursor** (ajanının adı artık Grok Build) | Oturumlar ve mesajlar | Kabuk ve MCP istekleri |
| **Qwen Code**, **Copilot CLI**, **OpenCode**, **Kilo Code**, **MiMo Code**, **ZCode**, **CodeBuddy Code**, **Qoder**, **Kiro**, **Devin CLI** | Oturumlar, mesajlar ve araç çağrıları | İzin istekleri |
| **Pi**, **Kimi Code**, **Mistral Vibe**, **Command Code**, **Goose**, **Factory Droid** | Oturumlar, mesajlar ve araç çağrıları | Nobi'nin çalışmadan durdurdukları |
| **Gemini CLI**, **Grok Build CLI**, **Auggie**, **Antigravity**, **Amp** | Oturumlar, mesajlar ve araç çağrıları | Hiçbiri: her biri kendi penceresinde sorar |

Cursor, Antigravity ve Amp dışındakiler, çalışırken adadan yazdıklarını okur ve oradan durdurulabilir. Çoğu gerçek
programla denendi; en son gelen Qoder, Kiro, Devin CLI, Factory Droid ve Auggie ise yapımcılarının belgelerine göre
yazıldı. [Hangisinden
ne bekleyeceğin](docs/kurulum.md#diğer-ajanlar-isteğe-bağlı) ve [başka bir
aracın](docs/kurulum.md#başka-bir-araç) oturumlarının adada nasıl görüneceği kılavuzda yazıyor.

## Maskotlar

Yirmi iki tane var: baykuştan Kangal'a, robottan kaktüse. Ajanının ne yaptığını ve bir isteğin ne kadar riskli
olduğunu adada ya da [masaüstünde](docs/kullanim.md#masaüstündeki-maskot) gösterirler.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/media/tr/mascots-day.webp"><img src="docs/media/tr/mascots.webp" width="760" alt="Üç sırada yirmi iki maskot, her biri başka bir ruh hâlinde: alarmdaki şahin, Kangal ve nazar boncuğu, üç küçük yardımcıyı havada çeviren ahtapot, büyüteçli tilki, kulaklıklı Van kedisi, dizüstü bilgisayarlı robot, camının ardında uyuyan astronot ve arkasından güneş çıkan bulut aralarında"></picture>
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
