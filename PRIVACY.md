# Nobi Privacy Policy

**English** · [Türkçe](#nobi-gizlilik-politikası)

**Last updated: December 23, 2026**

Nobi is a desktop application that helps you review AI coding-agent permission requests and
prepare messages for AI agents. It runs on your computer and does not require an account.

## Information and local storage

Nobi does not send telemetry, analytics or crash reports, and looks for updates by itself only if you
switch that on. Settings, request history, and logs are stored locally on your computer. Prompt drafts and rewritten
messages are not saved to history. Before request text is written to history or shown in a
notification, Nobi masks recognized secrets such as API tokens, passwords, and private keys. The
approval card shows the request in full so you can review what you are approving. The weekly recap
is counted from that history on your computer, and the island keeps only the last plan-limit
percentages Claude Code reported and which week's recap it last showed. The recap's image is drawn
on your computer and saved only where you choose. Sound files you put in Nobi's sounds folder are
read from there and sent nowhere. To name a Claude Code session, Nobi's relay reads the session's
title (the one you gave it with `/rename`, or the one Claude Code made) and the folder it started in
from the start and end of that session's transcript on your computer; nothing else from the
transcript is kept or passed on, and the title is not written to history. When you start a new
Claude Code session from the island, the island remembers the last eight folders you started one in,
on your computer, to offer them again; the first message you typed goes to Claude Code only and is
neither kept nor logged (on a Mac it passes through a private file that removes itself). To tell you
when an MCP server is not the one you allowed before, Nobi reads the MCP servers from Claude Code's,
Codex's and Cursor's own configuration files on your computer and keeps a fingerprint of each, and its
command or address with secrets masked, in a `mcp-servers.json` file there. What an agent said last in a
session is shown on its page and, in short, in the notification that it finished; Nobi keeps it in memory
until it closes and writes it nowhere. The branch beside a session is read from its folder's `.git`.

What a tool gave an agent (a file's text, a page, a command's output) is read by Nobi's relay on your
computer, in the process the agent starts for it, to see whether the call failed, whether the same came of it
as before, and whether it holds orders for the agent. The text itself goes no further: the app gets a yes or no,
a number that says nothing about the text, and the one line that gives orders, where there is one, to show it to
you. When you call such a line fine, or turn down a suggested rule, Nobi keeps a fingerprint of it in
`fine-texts.json` or `unwanted-rules.json` on your computer, so that you aren't told again. Suggested rules are
worked out from your history, on your computer.

A message you write to an agent on the island goes to that agent and nowhere else: through its hook, typed into
its terminal, or by your clipboard. Nobi keeps it in memory until it is delivered. The agent sends it to its own
model's provider, as it does with everything you type there.

## What an agent deletes

Before an agent's command deletes files, or has git throw away changes, Nobi keeps those files so that you
can restore them: in a folder of its own on your computer that only your account can open. They are the
files themselves, whatever is in them, a secret included, and are not masked. They stay for 7 days unless
you choose 1 or 30, take 1 GB at most, and are never sent anywhere. **Settings → History** shows what is
there, deletes one of them or all, and switches this off. Uninstalling Nobi leaves the folder unless you
have it delete the application's data; empty it first, or delete it yourself
([where it is](docs/install.md#10-where-things-live)).

## Optional AI message review

Prompt Studio sends a draft only after you choose a provider and select **Improve message**:

- **Ollama:** The draft is sent to the Ollama service on your computer. If you choose an Ollama
  model marked as cloud, that provider may forward the draft outside your computer. Nobi sends it
  to Ollama's address (`127.0.0.1:11434`) without checking which program listens there; on a
  computer other people also sign in to, start Ollama before you ask (see
  [SECURITY.md](SECURITY.md)).
- **OpenAI:** If you select OpenAI and choose **Improve message**, the current draft is sent to the
  OpenAI API. The optional API key is kept in your operating system's credential store. Nobi does
  not save the draft to its history or forward the result to an AI agent. OpenAI handles API
  requests under its own terms and data policies.

The rewritten message is shown for your review. You decide whether to copy it to another app.

## Optional package check

Off until you switch it on in **Settings → Safety**. When an agent asks to install packages from npm,
PyPI or crates.io, Nobi asks the registry the command would ask anyway (registry.npmjs.org, pypi.org or
crates.io) about them by name. The ones it knows are then looked up, by name and version, on the open
list of malicious packages at api.osv.dev. As with any request, these services see your connection's IP
address; nothing about the command, your project or your computer is sent. When the command, an
`.npmrc` or a `pip.conf` names a registry of its own, nobody is asked about those packages. Answers are
kept in memory for ten minutes and are not written down.

## Optional approvals on your phone

Off until you connect a phone in **Settings → Safety**. From then on Nobi sends the requests nobody
answers at the computer to a Telegram bot you made yourself, and asks Telegram which button you pressed,
only while such a request waits or a phone is being connected. A message holds the request's text (the
command, or the file and what goes into it), the names of the tool, the agent and the project folder,
and the risk with its reasons. What looks like a secret is taken out first; an unusual one can slip
through. A question or a plan is only announced, without its text. Telegram carries and stores these
messages and can read them, under its own privacy policy. When a request is over, Nobi replaces its
message with one line that no longer holds the command. The bot's token and name, your chat's number and
your first name are kept in your operating system's credential store; **Disconnect** deletes them there.
The bot and the chat stay in Telegram until you delete them.

## Optional voice commands

Off until you switch them on in **Settings → Voice commands**. Your click there downloads the file that
understands them (about 80 MB) from Nobi's releases on GitHub, once; GitHub receives your connection's IP
address, as with any download. After that, nothing of it goes online.

Nobi opens the microphone when you press the shortcut or click a microphone button, and closes it when you
have said the command, after 12 seconds at the latest. The island shows that it is open the whole time. The
sound stays in Nobi's memory for the moment it takes to compare it with the phrases Nobi knows, on your
computer. It is never saved or sent, and no text is made of it: Nobi's log says which command was
understood, or that none was. **Delete the file**, on the same page, takes it off your computer again.

## Optional island widgets

Weather is off by default. If you select a city, Open-Meteo receives that city's coordinates and your
connection's IP address. Device location and agent data are not sent. The media card reads track details
from the operating system on your device without sending or storing them. The system card reads
processor, memory and graphics load on your device, only while it is on screen. Agenda notes stay in an
`agenda.json` file on your computer.

## The island assistant

When you send a message to an AI app from the assistant, Nobi sends nothing to that service
itself: it opens the app or your browser and copies the message to the clipboard. Where the message
goes from there depends on what you picked:

- **ChatGPT, Claude, Perplexity, Copilot or Grok on the web:** the message travels inside the page's
  address. It reaches that service as soon as your browser opens the page, and it is written to your
  browser history. The service may answer it right away: Perplexity runs the search at once, and the
  chat services may send what they are handed.
- **The ChatGPT and Perplexity desktop apps:** the message travels inside the link that opens the
  app, and the app may send it as soon as it opens.
- **The Claude desktop app:** the message goes into the app's text box; sending is up to you.
- **Gemini, DeepSeek, Mistral and the Copilot app:** the page or app opens without the message; you
  paste it from the clipboard and send it yourself. The same goes for a message too long for an
  address.

**Ask here** sends the message to the provider you chose in Prompt Studio (Ollama or OpenAI). Dictation
into a text box (Windows and macOS) is your operating system's own; Nobi hears nothing of it.

## Updates

When you click **Check for updates** in **Settings → About**, one request goes to GitHub's API asking
for the latest Nobi release. **Tell me about new versions**, there and at the end of the welcome
wizard, does the same once a day; it is off until you turn it on. GitHub receives your connection's IP
address, as with any request; nothing about your computer, your install or your agents is sent, not
even the version you run.

Nothing is downloaded until you click **Update now** (or **Update** on the island). Nobi then fetches
the list of that release's files and the one for your system from GitHub, checks its signature and
installs it. When it last asked, and which version it was told, stay on your computer in an
`update.json` file.

## Installer and code signing

The installer does not collect or send information. Windows releases are not code-signed yet; once
signing through SignPath is switched on, it happens when a release is built and involves no data from
your computer (see the [code signing policy](CODE_SIGNING_POLICY.md)).

## Your choices

You can use Nobi without Prompt Studio, choose local Ollama, or choose OpenAI with your own API
key. You can remove the saved OpenAI key in Prompt Studio, switch the package check off and disconnect
your phone in **Settings → Safety**, and switch voice commands off on their own page. You control the local history, what is kept of deleted files and the
settings from the app.

## This website

The website (<https://tahap0l.github.io/nobi/>) is published on GitHub Pages: GitHub serves the
pages and keeps its own record of visits (IP addresses included) under GitHub's privacy statement.
The site has no cookies, analytics or ads. It remembers the language, the mascot and the day or
night look you pick in your browser only. The live demo runs entirely in your browser and sends nothing anywhere.

## Changes and contact

This policy may be updated when Nobi's data practices change. For questions or privacy requests,
open an issue at <https://github.com/tahap0l/nobi/issues>.

---

# Nobi Gizlilik Politikası

[English](#nobi-privacy-policy) · **Türkçe**

**Son güncelleme: 23 Aralık 2026**

Nobi, yapay zekâ kodlama ajanlarının izin isteklerini incelemene ve ajanlara göndereceğin
mesajları hazırlamana yardımcı olan bir masaüstü uygulamasıdır. Bilgisayarında çalışır ve hesap
açmanı gerektirmez.

## Bilgiler ve yerel kayıtlar

Nobi telemetri, analiz ya da çökme raporu göndermez; sen açmadıkça kendiliğinden güncelleme de aramaz.
Ayarlar, istek geçmişi ve kayıtlar bilgisayarında tutulur. Mesaj taslakları ve düzeltilmiş metinler geçmişe
kaydedilmez. İstek geçmişe yazılmadan veya bildirimde gösterilmeden önce API anahtarı, parola ve
özel anahtar gibi tanınan sırlar maskelenir. Onay kartı, neye izin verdiğini inceleyebilmen için
isteği eksiksiz gösterir. Haftalık özet bilgisayarındaki bu geçmişten sayılır; ada yalnızca Claude
Code'un bildirdiği son plan limiti yüzdelerini ve en son hangi haftanın özetini gösterdiğini saklar.
Özetin görseli bilgisayarında çizilir ve yalnızca senin seçtiğin yere kaydedilir. Nobi'nin sesler
klasörüne koyduğun ses dosyaları oradan okunur ve hiçbir yere gönderilmez. Bir Claude Code oturumuna
ad vermek için Nobi'nin aktarıcısı, oturumun başlığını (`/rename` ile verdiğin ya da Claude Code'un
verdiği) ve başladığı klasörü bilgisayarındaki oturum kaydının (transcript) başından ve sonundan
okur; kayıttan başka hiçbir şey saklanmaz ya da aktarılmaz, başlık da geçmişe yazılmaz. Adadan yeni
bir Claude Code oturumu başlattığında ada, yeniden sunmak için oturum başlattığın son sekiz klasörü
bilgisayarında hatırlar; yazdığın ilk mesaj yalnızca Claude Code'a gider, saklanmaz ve kayda geçmez
(Mac'te kendini silen, yalnızca sana açık bir dosyadan geçer). Bir MCP sunucusu daha önce izin
verdiğin değilse sana söyleyebilmek için Nobi, MCP sunucularını Claude Code'un, Codex'in ve Cursor'un
bilgisayarındaki kendi ayar dosyalarından okur; her birinin parmak izini ve sırları maskelenmiş
komutunu ya da adresini yine bilgisayarındaki `mcp-servers.json` dosyasında tutar. Ajanın bir oturumda
son söylediği, o oturumun sayfasında ve kısaca "bitti" bildiriminde gösterilir; Nobi onu kapanana kadar
bellekte tutar, hiçbir yere yazmaz. Oturumun yanındaki dal, klasörünün `.git`'inden okunur.

Bir aracın ajana verdiğini (bir dosyanın metni, bir sayfa, bir komutun çıktısı) Nobi'nin aktarıcısı
bilgisayarında, ajanın bunun için başlattığı işlemde okur: çağrı başarısız mı oldu, sonuç öncekiyle aynı mı,
içinde ajana verilmiş emir var mı diye bakar. Metnin kendisi oradan öteye gitmez: uygulamaya bir evet ya da
hayır, metin hakkında hiçbir şey söylemeyen bir sayı ve varsa sana göstermek için emir veren tek satır ulaşır.
Böyle bir satıra sorun yok dediğinde ya da önerilen bir kuralı istemediğinde Nobi, sana yeniden söylememek için
onun parmak izini bilgisayarındaki `fine-texts.json` ya da `unwanted-rules.json` dosyasında tutar. Önerilen
kurallar bilgisayarında, kendi geçmişinden çıkarılır.

Adada bir ajana yazdığın mesaj yalnızca o ajana gider: hook'uyla, terminaline yazılarak ya da panonla. Nobi onu
ulaşana kadar bellekte tutar. Ajan, oraya yazdığın her şeyde olduğu gibi, mesajı kendi modelinin sağlayıcısına
gönderir.

## Ajanın sildikleri

Bir ajanın komutu dosya silmeden ya da git'e değişiklik attırmadan önce Nobi o dosyaları geri alabilmen için
saklar: bilgisayarında, yalnız senin hesabının açabildiği kendi klasöründe. Bunlar dosyaların kendisidir;
içlerinde ne varsa, bir sır da olsa, maskelenmeden durur. 1 ya da 30 günü seçmediysen 7 gün kalır, en çok
1 GB yer tutar ve hiçbir yere gönderilmezler. **Ayarlar → Geçmiş** orada ne olduğunu gösterir, birini ya da
hepsini siler ve bunu kapatır. Nobi'yi kaldırmak, uygulama verilerini de sildirmedikçe klasörü bırakır; önce
boşalt ya da kendin sil ([nerede olduğu](docs/kurulum.md#10-dosyalar-nerede)).

## İsteğe bağlı yapay zekâ ile mesaj inceleme

Mesaj Atölyesi taslağı yalnızca bir sağlayıcı seçip **Mesajı iyileştir** dediğinde gönderir:

- **Ollama:** Taslak, bilgisayarındaki Ollama servisine gönderilir. **Cloud** olarak işaretlenmiş
  bir Ollama modeli seçersen sağlayıcı taslağı bilgisayarının dışına iletebilir. Nobi taslağı
  Ollama'nın adresine (`127.0.0.1:11434`) orada hangi programın dinlediğine bakmadan gönderir; başka
  kişilerin de oturum açtığı bir bilgisayarda sormadan önce Ollama'yı başlat (bkz.
  [SECURITY.md](SECURITY.md)).
- **OpenAI:** OpenAI'yi seçip **Mesajı iyileştir** dediğinde o anki taslak OpenAI API'sine gönderilir.
  İsteğe bağlı API anahtarı işletim sisteminin parola kasasında tutulur. Nobi taslağı geçmişine
  kaydetmez ve sonucu bir yapay zekâ ajanına iletmez. API isteklerinin işlenmesi OpenAI'nin kendi
  koşullarına ve veri politikalarına tabidir.

Düzenlenmiş mesajı önce sen incelersin. Başka bir uygulamaya kopyalamaya sen karar verirsin.

## İsteğe bağlı paket denetimi

**Ayarlar → Güvenlik**'te sen açana kadar kapalıdır. Bir ajan npm, PyPI ya da crates.io'dan paket kurmak
istediğinde Nobi bu paketleri, komutun zaten soracağı kayda (registry.npmjs.org, pypi.org ya da
crates.io) adlarıyla sorar. Orada bulunanlar, adları ve sürümleriyle, api.osv.dev'deki zararlı
paketlerin açık listesinde aranır. Her istekte olduğu gibi bu servisler bağlantının IP adresini görür;
komutun, projen ya da bilgisayarın hakkında hiçbir şey gönderilmez. Komut, bir `.npmrc` ya da `pip.conf`
kendi kayıt sunucusunu gösteriyorsa o paketler kimseye sorulmaz. Cevaplar on dakika bellekte tutulur,
bir yere yazılmaz.

## İsteğe bağlı telefondan onay

**Ayarlar → Güvenlik**'te bir telefon bağlayana kadar kapalıdır. Bağladığında Nobi, bilgisayarda
cevaplanmayan istekleri senin açtığın bir Telegram botuna gönderir ve hangi düğmeye bastığını Telegram'a
sorar; bunu yalnızca böyle bir istek beklerken ya da telefon bağlanırken yapar. Mesajda isteğin metni
(komut ya da dosya ve içine yazılacak olan), aracın, ajanın ve proje klasörünün adı, risk ve gerekçeleri
bulunur. Gizli görünen değerler önce çıkarılır; alışılmadık bir tanesi gözden kaçabilir. Bir soru ya da
plan, metni olmadan yalnızca haber verilir. Bu mesajları Telegram taşır ve saklar, kendi gizlilik
politikasına göre okuyabilir. İstek bitince Nobi mesajı, komutu içermeyen tek bir satırla değiştirir.
Botun anahtarı ve adı, sohbetinin numarası ve adın işletim sisteminin parola kasasında tutulur;
**Bağlantıyı kaldır** onları oradan siler. Bot ve sohbet, sen silene kadar Telegram'da kalır.

## İsteğe bağlı sesli komut

**Ayarlar → Sesli komut**'tan sen açana kadar kapalıdır. Oradaki düğmeye bastığında, söylediklerini anlayan
dosya (yaklaşık 80 MB) Nobi'nin GitHub'daki sürümlerinden bir kez iner; her indirmede olduğu gibi GitHub
bağlantının IP adresini görür. Ondan sonra bunun hiçbir parçası internete çıkmaz.

Nobi mikrofonu sen kısayola ya da bir mikrofon düğmesine bastığında açar, komutu söyleyince, en geç 12
saniye sonra kapatır. Açık olduğunu ada hep gösterir. Ses, Nobi'nin bildiği sözlerle bilgisayarında
karşılaştırıldığı o kısa an boyunca Nobi'nin belleğinde durur. Hiçbir zaman kaydedilmez, gönderilmez ve
yazıya dökülmez: Nobi'nin günlüğüne yalnızca hangi komutun anlaşıldığı ya da hiçbirinin anlaşılmadığı
yazılır. Aynı sayfadaki **Dosyayı sil** onu bilgisayarından kaldırır.

## İsteğe bağlı ada bileşenleri

Hava durumu varsayılan olarak kapalıdır. Bir şehir seçersen Open-Meteo o şehrin koordinatlarını ve
bağlantının IP adresini alır. Cihaz konumu veya ajan verisi gönderilmez. Medya kartı parça bilgilerini
işletim sisteminden cihazda okur; göndermez ve saklamaz. Sistem kartı işlemci, bellek ve ekran kartı
kullanımını yalnızca kart ekrandayken cihazda okur. Ajanda notların bilgisayarındaki `agenda.json`
dosyasında kalır.

## Ada asistanı

Asistanda bir yapay zekâ uygulaması seçip gönderdiğinde Nobi o servise kendisi bir şey göndermez:
uygulamayı ya da tarayıcını açar ve mesajı panoya kopyalar. Mesajın oradan nereye gittiği seçtiğin
yere bağlıdır:

- **Web'de ChatGPT, Claude, Perplexity, Copilot ya da Grok:** Mesaj sayfanın adresinin içinde gider.
  Tarayıcın sayfayı açtığı anda mesaj o servise ulaşır ve tarayıcı geçmişine de yazılır. Servis
  mesajı hemen cevaplayabilir: Perplexity aramayı hemen yapar, sohbet servisleri de kendilerine
  verilen mesajı gönderebilir.
- **ChatGPT ve Perplexity masaüstü uygulamaları:** Mesaj uygulamayı açan bağlantının içinde gider;
  uygulama mesajı açılır açılmaz gönderebilir.
- **Claude masaüstü uygulaması:** Mesaj uygulamanın yazı kutusuna gelir; göndermeye sen karar
  verirsin.
- **Gemini, DeepSeek, Mistral ve Copilot uygulaması:** Sayfa ya da uygulama mesajsız açılır; mesajı
  panodan sen yapıştırır ve gönderirsin. Bir adrese sığmayacak kadar uzun bir mesaj için de böyledir.

**Burada sor** seçeneği mesajı Mesaj Atölyesi'nde seçtiğin sağlayıcıya (Ollama ya da OpenAI)
gönderir. Bir yazı kutusuna sesle yazma (Windows ve macOS) işletim sisteminin kendi dikte
özelliğidir; Nobi ondan hiçbir şey duymaz.

## Güncellemeler

**Ayarlar → Hakkında**'da **Güncellemeleri denetle**'ye bastığında GitHub'ın API'sine tek bir istek gider
ve Nobi'nin son sürümü sorulur. Aynı yerdeki ve karşılama sihirbazının sonundaki **Yeni sürüm çıkınca
haber ver** bunu günde bir kez yapar; sen açana kadar kapalıdır. Her istekte olduğu gibi GitHub
bağlantının IP adresini görür; bilgisayarın, kurulumun ya da ajanların hakkında hiçbir şey, kullandığın
sürüm bile gönderilmez.

**Şimdi güncelle** (adada **Güncelle**) demeden hiçbir şey indirilmez. Dediğinde Nobi o sürümün dosya
listesini ve sistemine uygun dosyayı GitHub'dan alır, imzasını doğrular ve kurar. En son ne zaman
sorduğu ve hangi sürümü öğrendiği bilgisayarındaki `update.json` dosyasında kalır.

## Kurulum dosyası ve kod imzalama

Kurulum dosyası bilgi toplamaz ve göndermez. Windows sürümleri henüz kod imzalı değil; SignPath
üzerinden imzalama açıldığında bu iş sürüm derlenirken yapılır ve bilgisayarından hiçbir veri içermez
(bkz. [kod imzalama politikası](CODE_SIGNING_POLICY.md)).

## Seçimlerin

Nobi'yi Mesaj Atölyesi olmadan kullanabilir, yerel Ollama'yı seçebilir veya kendi API anahtarınla
OpenAI'yi seçebilirsin. Kayıtlı OpenAI anahtarını Mesaj Atölyesi'nden silebilir, paket denetimini
kapatabilir, telefonunun bağlantısını **Ayarlar → Güvenlik**'ten kaldırabilir, sesli komutu kendi
sayfasından kapatabilirsin. Yerel geçmişini,
silinen dosyalardan saklananları ve ayarlarını uygulama içinden yönetirsin.

## Bu web sitesi

Web sitesi (<https://tahap0l.github.io/nobi/>) GitHub Pages'te yayınlanır: sayfaları GitHub sunar
ve ziyaretlerin kaydını (IP adresi dahil) GitHub'ın gizlilik bildirimine göre tutar. Sitede çerez,
analiz ya da reklam yok. Seçtiğin dili, maskotu ve gündüz ya da gece görünümünü yalnızca
tarayıcında hatırlar. Canlı demo tamamen tarayıcında çalışır ve hiçbir yere bir şey göndermez.

## Değişiklikler ve iletişim

Nobi'nin veri uygulamaları değişirse bu politika güncellenebilir. Soru veya gizlilik talebi için
<https://github.com/tahap0l/nobi/issues> adresinden issue açabilirsin.
