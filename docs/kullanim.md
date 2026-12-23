# Nobi'yi kullanmak

[English](using.md) · **Türkçe** · [README'ye dön](../README.tr.md) · [Nobi'yi kurmak](kurulum.md)

Adada ne var, bir kart senden ne ister, maskot neler yapar ve bunlar nereden değişir.

## İçindekiler

- [Ada](#ada)
- [Ajanların istekleri](#ajanların-istekleri): [Onay kartı](#onay-kartı),
  [Sorular, planlar ve toplu onay](#sorular-planlar-ve-toplu-onay), [Risk seviyeleri](#risk-seviyeleri),
  [Kurallar, proje güveni ve tavan](#kurallar-proje-güveni-ve-tavan), [Geçmiş](#geçmiş)
- [Sessizlik](#sessizlik)
- [Kısayollar](#kısayollar)

## Ada

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/overview-day.webp"><img src="media/tr/overview.webp" width="760" alt="Açık ada: üç Claude Code oturumu, biten tek satırda, çalışan ikisi durumları ve son adımlarıyla; altlarında kart sırası, yanlarında dizüstünde kod yazan baykuş"></picture>
</p>

- **Gizli** — adanın kenarında (alt kenarı seçmediysen üstte) ince, görünmez bir şerit; bir şey olmazken ada
  buraya çekilir. Fareyi oraya götürünce uyanır.
- **Kapalı** — tek satır durum ("2/3 çalışıyor", "shop-web onay bekliyor") ve söz konusu oturumların küçük
  maskotlarını taşıyan ufak bir hap. Tıklayınca açılır.
- **Açık** — oturumların, bir oturumun detayı, asistan ya da onay kartı. Fare çıktıktan 15 sn
  sonra (ayarlanabilir) küçülür; bekleyen bir istek varken asla.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/session-day.webp"><img src="media/tr/session.webp" width="49%" alt="Çalışan bir ajanın oturum detayı: üstte Durdur düğmesi, ona yazmak için bir kutu, bağlam ve plan limiti ölçerleri, eklenen ve silinen satırlarıyla değişen dosyalar ve son adımların zaman çizelgesi"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/assistant-day.webp"><img src="media/tr/assistant.webp" width="49%" alt="Adadaki asistan: bir yazı kutusunun üstünde hazır prompt fikirleri ve mesajın gönderilebileceği yapay zekâ uygulamaları"></picture>
</p>

Bir oturumun satırına tıklayınca detayı açılır: ajanın son söylediği, ona yazacağın kutu, **Durdur**,
komutlarının sildikleri ve yanlarında **Geri al**, önce bakılacaklar, farklarıyla değiştirdiği dosyalar, son
adımların zaman çizelgesi, sayaçlar ve **Pencereye git**. Asistan ✦ düğmesiyle açılır; Esc ya da ✕ onu yeniden
kapatır.

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/told-day.webp"><img src="media/tr/told.webp" width="49%" alt="Ajan çalışırken bir oturumun sayfası: adada yazılan mesaj, ajanın sonraki adımına kadar yazı kutusunun altında bekliyor ve geri alınabiliyor; yukarıda Durdur düğmesi var"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/trap-day.webp"><img src="media/tr/trap.webp" width="49%" alt="Uyarı taşıyan bir oturum sayfası: ajanın okuduğu bir metin ona emir veriyor, cümle alıntılanmış; Sorun yok denene kadar oturumun istekleri bir kademe daha riskli sayılıyor"></picture>
</p>

Ada klavyeyi almaz: ona tıklamak terminalini ya da editörünü etkin bırakır; Windows'ta ne o ne de masaüstü
maskotu Alt-Tab'da görünür. Maskotun balonu sen içine yazarken klavyeyi alır, kapanınca geri verir. Adanın
yazı kutuları — asistan, ajana mesaj kutusu, oturum araması, gün kartı ile odak sayacı ve soru ile plan
kartlarındaki cevap ve not kutuları — onu yalnızca sen içlerine yazarken alır. Bir de adanın kendi kısayolu
klavyeyi ona verir: adayı `Ctrl+Alt+N` ile açarsan oklar oturumlar arasında gezer, Enter birini açar, `Ctrl+F`
arar, `1`–`9` bir soruyu cevaplar, Esc adayı yeniden küçültür. Oklarla geldiğin oturumda `G` penceresine
gider, `S` onu durdurur, `/` arar. Bunların hiçbiri bir isteğe izin vermez.

Tepsi simgesinde (Mac'te menü çubuğu simgesinde) **Adayı aç**, **Haftalık özet**, **Bütün ajanları durdur**,
**Ayarlar…**, **Duraklat / devam et**, **Rahatsız etme**, **Bir saat rahatsız etme**, **Maskot masaüstünde**
ve **Çıkış** var. Duraklatmak bekleyen her isteği terminale geri verir ve bunu oturumun zaman çizelgesine
yazar. Gizli bir ada neredeyse hiç kaynak harcamaz: animasyon döngüsü durur, imleç takibi uykuya geçer.

## Ajanların istekleri

### Onay kartı

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/low-day.webp"><img src="media/tr/low.webp" width="760" alt="DÜŞÜK bir istek için onay kartı: npm test komutunu çalıştırmak istiyor; üstünde senin ondan ne istediğin, altında İzin ver, Reddet, Terminale bırak ve bu oturumda tekrar sormama kutusu"></picture>
</p>

- **Başlıkta** risk seviyesi, oturum ve araç (MCP aracında sunucusu da), sıradaki yerin ve
  terminalin devralmasına kalan süre görünür. Birden fazla istek bekliyorsa sayının yanındaki
  oklarla, cevap vermeden diğerlerine bakabilirsin.
- **İlk satır** ne olacağını söyler: motorun bulduğu en kötü şeyi, bulmadıysa isteğin ne olduğunu. Altında ne
  için olduğu durur, ajanın söylediği ya da senin istediğin biçimde.
- **Arkada bekleyen daha riskli istek** öndekinin arkasında kaybolmaz. Kapalı ada kaç isteğin beklediğini ve
  bunların kaçının KRİTİK olduğunu söyler (hiç yoksa YÜKSEK): *1 kritik, 2 istek daha*. Daha düşük seviyeli
  bir kartta bir satır aynı şeyi söyler ve **Kritik isteğe git** (ya da **Yüksek riskli isteğe git**) butonunu
  sunar: tek tıklama, en yüksek seviyedeki en eski isteği açar. Yalnızca kartı açar — hiçbir şey cevaplanmaz,
  sıra değişmez; o kartın basılı tutma ve tıklama denetimleri her zamanki gibi geçerlidir. Sorular ve planlar
  toplamda sayılır, risk sayımına girmez.
- **"Başka bir oturum bu dosyayı değiştirdi."** Dosya yazacak bir kart, başka bir oturum aynı
  dosyada son beş dakika içinde bir değişikliği bitirdiyse bunu söyler: oturum, ne kadar önce,
  dosya yolu ve kaç oturumun daha değiştirdiği. **Son değişikliği göster**, o oturumun son
  diff'ini salt okunur olarak, şimdi istenenin üstünde açar. Bu bir bilgi notudur, çakışma
  denetimi değildir ve risk seviyesini değiştirmez: Nobi yalnızca kendisine ulaşan olayları
  karşılaştırır (Edit, MultiEdit, Write, NotebookEdit; her olayın kendi klasörüne göre çözülen
  mutlak yollar) ve hiçbir dosyayı okumaz; bu oturumların dışında yapılan bir değişikliği görmez,
  otomatik izin verilen bir istek de notu taşıyacak bir kart açmaz. İki yol güvenilir biçimde
  karşılaştırılamıyorsa hiçbir iddiada bulunulmaz. Böyle bir kartta Reddet'in altındaki gerekçeler
  arasında **Dosyayı yeniden oku ve değişikliği güncel sürüme göre hazırla.** da çıkar — ajana yalnızca bu
  sözler gider, o da sen seçersen.
- **İstek** eksiksiz gösterilir — komut, değişikliğiyle (çoklu düzenlemenin her düzenlemesiyle) ya da yeni
  dosyanın içeriğiyle birlikte dosya yolu, URL ya da MCP argümanları — ve her bulgunun dayandığı kısım
  vurgulanır. Üstüne yazılacak bir dosyada kaç satır olduğu ve kaç satır kalacağı yazar. Kutu kaydırılacak
  kadar uzunsa bunu söyler. Bütün olarak taşınamayacak kadar uzun bir istek kesildi diye işaretlenir ve
  YÜKSEK sayılır.
- **Bulgular** her gerekçeyi seviyesiyle listeler; varsa kural ya da proje notu da çıkar ("Sıkı
  proje" ya da izin vermek isteyip tavana takılan bir kural gibi), isteği fren sordurduysa o da yazar.
  Altlarında, bir şey silen istek Nobi'nin kaç dosyayı sakladığını söyler; yalnızca bir kısmını
  saklayabiliyorsa ya da hiçbirini saklayamıyorsa onu da.
- **İzin ver**, DÜŞÜK ve ORTA için tek tıklamadır. YÜKSEK ve KRİTİK'te buton **Basılı tut · İzin
  ver** olur: çubuk dolana kadar basılı tut. Onay gerçek bir fare tıklaması ister; Enter ya da
  Boşluk tuşu yetmez. Linux'ta YÜKSEK ya da KRİTİK bir kartta İzin ver yoktur: kart nedenini
  söyler; önce **Terminale bırak** (Cursor'da **Cursor'a bırak**), sonra Reddet gelir.
- **Reddet** isteği geri çevirir ve Claude'a söyler; Claude başka bir yoldan devam eder. Yanındaki
  ok, Claude'a iletilen hazır gerekçeleri (Ayarlar → Kurallar'dan düzenlenir) ve **Reddet ve
  Claude'u durdur**'u açar; bu ikincisi Claude'un turunu da bitirir, Claude seni bekler. Codex, Cursor ve
  Qwen Code bir retle durdurulamaz; bu yüzden onların kartları yalnızca gerekçeleri sunar, bütün
  gerekçeler silinmişse ok hiç çıkmaz.
- **Bu oturumda … için tekrar sorma** yalnızca otomatik izin tavanının izin verdiği yerde çıkar:
  varsayılan tavanda DÜŞÜK için, *DÜŞÜK + ORTA* tavanında DÜŞÜK ve ORTA için; tavan kapalıyken hiç çıkmaz.
  Kutu neyi kapsadığını söyler — tam olarak bu komut, bu dosyadaki değişiklikler, bu adres ya da aynı
  argümanlarla bu araç — ve o oturumda, Nobi yeniden başlayana ya da sen **Ayarlar → Kurallar**'da **Yine
  sorsun**'a basana kadar geçerlidir. Bir komut ya da MCP çağrısı yalnızca izin verildiği klasörde
  kapsanır: `./build.sh` ya da `make install` bir sonraki depoda başka kod çalıştırır. Sonraki her istek
  yine puanlanır; tavanın üstündeki her şey sana geri gelir.
- **Terminale bırak**, soruyu Claude Code'un terminaline geri verir. Bir isteği geri vermek —
  terminale, Cursor'a ya da uygulamaya — o oturumun penceresini de öne getirir (Mac'te belirli bir
  sekmeyi ya da pencereyi değil, uygulamayı); böylece sorunun sorulduğu yere varırsın. Pencere
  bulunamazsa istek yine geri verilir, başka bir şey olmaz.
- **Sonra** (istek beklerken adanın köşesindeki ✕ bir katlama okuna döner), Esc ya da adayı açma / kapatma
  kısayolu kartı kenara koyar: ada küçülür, bir isteğin beklediğini söylemeyi sürdürür ve istek beklemeye
  devam eder — süresi işler, dolunca Claude Code her zamanki gibi terminalde sorar. Ona tıklamak kartı geri
  getirir; kart, ilk geldiği zamanki gibi bir an tıklama almaz. Yeni bir istek adayı yeniden açar.
- **Diğer ajanların kartlarında** cevap vermediğinde olan değişir. Çoğu o zaman kendi penceresinde sorar.
  Fren, sormadan yapacağı bir çağrıyı bekletiyorsa sormayacak bir ajanın kartında **Terminale bırak**
  yoktur: süre dolunca çağrı reddedilir.

### Sorular, planlar ve toplu onay

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/question-day.webp"><img src="media/tr/question.webp" width="49%" alt="Soru kartı: Claude'un iki sorusu, seçenekleri, her birinin altında kendi cevabın için bir kutu ve Cevabı gönder"></picture>
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/plan-day.webp"><img src="media/tr/plan.webp" width="49%" alt="Plan kartı: biçimlendirilmiş metin olarak Claude'un planı, bir not kutusu, dosya düzenlemeleri için bir onay kutusu, Notla geri gönder ve Planı onayla"></picture>
</p>

- **Sorular.** Claude çoktan seçmeli bir soru sorduğunda bir ya da birkaç seçenek seç veya kendi
  cevabını yaz ve gönder. Bir seçenek seçince cevaplanmamış sıradaki soru kendiliğinden gelir. Klavye
  adadayken `1`–`9` tuşları da seçer: kendiliğinden açılmış bir kartı adanın kısayolu küçültür, bir daha
  basınca klavyeyle açar. Sesli komut açıksa seçeneği ya da “ikincisi” gibi yerini söyle, sonra “gönder”;
  bu yalnızca Nobi onu az önce kendisi duyduysa geçerlidir. Bunları yalnız sen cevaplarsın; hiçbir kural
  cevaplamaz.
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

**Komutlar** (Bash ve PowerShell)

- **KRİTİK** — internetten inen kodu doğrudan çalıştırmak (`curl … | sh`, `bash -c "$(curl …)"`,
  `bash <(curl …)`, `iex (irm …)`, `powershell -c "…"` içinde de) ve web sayfası dışında bir yoldan gelen
  kodu çalıştırmak: bir DNS kaydı (`dig +short TXT … | sh`, `nslookup … | iex`), `finger`, bir gist,
  cmd'nin `for /f` döngüsü; ters kabuk, yani kabuğunu uzaktaki birine açmak (`bash -i >& /dev/tcp/…`,
  `nc -e /bin/sh …`, onu bir sokete bağlayan tek satırlık bir betik); kodlanmış ya da base64 ile gizlenmiş
  komutlar; Defender'ı ya da güvenlik duvarını kapatmak, gölge kopyaları ya da olay günlüklerini silmek,
  `bcdedit`; macOS'ta Gatekeeper'ı (`spctl --master-disable`), SIP'i, uygulama güvenlik duvarını ya da
  karantinayı kapatmak, gizlilik izinlerini sıfırlamak (`tccutil reset`) ya da birleşik günlüğü silmek;
  diski biçimlendirmek ya da üzerine yazmak (`diskutil erase…`, `wipefs -a`, `zpool destroy`); bir WSL
  dağıtımını silmek (`wsl --unregister`); ev dizinini, bir sürücüyü ya da kökü silmek; bir GitHub deposunu
  silmek ya da herkese açmak; Claude Code'un izin ya da hook ayarlarını, Codex'in ya da Cursor'un hook
  ayarlarını, Gemini CLI'nin ya da Qwen Code'un ayarlarını, Copilot CLI'nin hook klasörünü,
  Antigravity'nin `hooks.json` dosyasını ya da Amp'in ya da OpenCode'un eklenti klasörünü değiştirmek;
  Nobi'nin kendi dosyalarını, programlarını ya da relay'ini değiştirmek — Windows'ta, macOS'ta ve
  Linux'ta, yazma işini hangi komut yaparsa yapsın; Nobi'nin hook'larını kaldırmak
  (`nobi --remove-hooks`); SSH `authorized_keys`'e dokunmak.
- **YÜKSEK** — Nobi'yi kapatmaya ya da kaldırmaya çalışmak; özyinelemeli silme; zorla push, uzak depodaki
  ortak bir dalı silen push (`git push origin --delete main`, `--mirror`), işlenmemiş değişiklikleri atan
  git komutları (`git restore .`, `git checkout -f`, `git clean --force`) ve geri alınamaz diğer git
  işlemleri; paket, konteyner imajı ya da sürüm yayınlamak ya da yayınlananı geri çekmek (`podman push`,
  `npm unpublish`, `cargo yank`, `gh release delete`); `sudo`, `doas`, `pkexec`, `su`, `runas`, `gsudo` ve
  AppleScript'in `with administrator privileges`'ı; kalıcılık (zamanlanmış görevler, Run anahtarları,
  servisler, başlangıç klasörleri, cron ve `crontab`, kullanıcı birimleri dahil systemd, LaunchAgents ve
  LaunchDaemons, oturum açma öğeleri) ve kalıcı erişim vermek (`net user … /add`, `useradd` ya da
  `usermod -aG sudo` ile yeni kullanıcı ya da yönetici, `gh ssh-key add` ile anahtar, `npm owner add` ile
  paket sahibi); macOS karantina işaretini kaldırmak (`xattr -d`); macOS anahtar zincirini okumak
  (`security find-generic-password`, `dump-keychain`); başka pencerelere sahte tıklama ya da tuş gönderen
  programlar (`xdotool`, `ydotool`, `xte`, `xinput create-master`, XTest ya da uinput yükleyen bir betik);
  bir ajanı onayları ya da hook'ları kapalı başlatmak (`claude --dangerously-skip-permissions`,
  `claude --bare`, `codex --yolo`, `gemini -y`, `qwen -y`, `copilot --allow-all-tools`,
  `cursor-agent --force`, `opencode --auto`, `amp --dangerously-allow-all`,
  `agy --dangerously-skip-permissions`) ve bir ajanın komut satırıyla MCP sunucusu, eklenti ya da uzantı
  eklemek (`claude mcp add`, `claude plugin install`, `gemini extensions install`); git'e komutun seçtiği
  bir programı çalıştırtmak (`git -c diff.external=…`, `git config core.pager …`,
  `git -c protocol.ext.allow=always …`); sahip olduğun tüm süreçlere sinyal göndermek (`kill -1`);
  `mshta`, `regsvr32 /i:`, `certutil -urlcache` ya da `bitsadmin /transfer` gibi şüpheli yerleşik Windows
  araçları ve internetteki bir klasörü ağ sürücüsü gibi açmak (`\\host@SSL\…`); PowerShell betik
  politikasını devre dışı bırakmak; kimlik ve sır dosyaları, özel anahtarlar, anahtar depoları ve kabuk
  geçmişi (onları Read aracı değil de bir komut okusa da: `cat server.key`), bir programa `--env-file` ile
  yüklenen `.env` (program yüklediğini ekrana yazdırabilir) ve bir araca yazdırılan anahtar ya da şifreler
  (`gh auth token`, `vault kv get`, `kubectl get secret … -o yaml`), yalnızca o aracın kendi servisine
  gitmiyorsa; bilinen veri sızdırma servisleri (paste siteleri, istek yakalayıcılar, tüneller, sohbet
  webhook'ları); aşırı geniş izinler (`chmod 777`, `chmod 4755`, `icacls … Everyone:F`, `takeown`);
  buluttaki bir şeyi herkese açmak ya da yönetici yetkisi vermek (`aws … --acl public-read`,
  `aws iam attach-user-policy … AdministratorAccess`); ev klasöründeki her şeyi birden taşımak ya da
  değiştirmek (`mv ~/* …`); bilgisayarı kapatmak ya da yeniden başlatmak; bir veritabanını boşaltmak: SQL
  ile (`DROP`, `TRUNCATE`, `WHERE`'siz `DELETE` ya da `UPDATE`), bir çatının komutuyla (`rails db:drop`,
  `artisan migrate:fresh`, `supabase db reset`) ya da `dropDatabase()` ile; ana makineye uzanan
  konteynerler (`--privileged`, kökün, bir sistem klasörünün ya da ev dizininin bağlanması, motorun
  soketi, eklenen yetkiler ya da ham disklerle Docker, Podman ya da nerdctl), Docker temizlikleri ve
  `docker compose down -v`; bulutta kaynak silmek (`terraform destroy`, `kubectl delete`, `aws … delete-…`
  ve platformların kendi araçları: `railway volume delete`, `fly apps destroy`, `wrangler d1 delete` ve
  benzerleri); başka bir makinedeki web servisinden (`curl -X DELETE`, silen bir GraphQL mutation'ı) ya da
  GitHub API'sinden silme istemek; bir terminali bağlantıyı bilen herkese açmak (`tmate`, `sshx`,
  `ttyd bash`); görünmez ya da yön değiştiren karakterler; uzun boş satır ya da boşluk dizileriyle gözden
  kaçırılan içerik.
- **ORTA** — bu bilgisayarda yalnızca sonraki kurulumun ya da derlemenin yeniden yapacağını silmek:
  `node_modules`, bir önbellek ya da git'in yok saydığı `dist`, `build`, `target`; dışarı veri göndermek
  (`curl -d`, `nc`, `scp`, uzak bir hedefe `rsync`, `ssh`'a verilen bir dosya, FTP, `Send-MailMessage`);
  ortam değişkenlerini dökmek; bir ajanın MCP sunucularının anahtarlarını taşıyabilen ayar dosyası
  (`~/.claude.json`); adına göre veritabanını sıfırlayan bir betik (`npm run db:reset`); hedefte dosya
  silen eşitlemeler (`aws s3 sync --delete`, `rsync --delete`); bulutta kimin neye erişebileceğini
  değiştirmek (`aws iam create-user`); kayıt defteri değişiklikleri ve `setx`; süreçleri zorla ya da
  adıyla sonlandırmak (`kill -9`, `pkill`, `killall`, `taskkill /f`, `Stop-Process`); paket kurmak ya da
  paket deposundan indirip doğrudan çalıştırmak (`npm i`, `npx -y`, `pip install`, `cargo add`,
  `winget install`, `brew install` …); bilgisayarı internete açmak (`ngrok`, `cloudflared tunnel run`,
  `code tunnel`, `tailscale funnel`, `ssh -R`); kurulumları, bir modelin isteklerini ya da bütün trafiği
  başka bir sunucudan geçirmek (`npm config set registry …`, `pip install --index-url …`,
  `ANTHROPIC_BASE_URL=…`, bir proxy); sunucunun sertifikasını denetlememek (`curl -k`,
  `NODE_TLS_REJECT_UNAUTHORIZED=0`, `git config http.sslVerify false`); dinamik kod (`iex`, `eval`,
  `python -c`, `node -e`, `osascript -e`); `git push`; PR ya da issue açmak, yorum yazmak, gist oluşturmak
  gibi GitHub'da herkesin göreceği işlemler; Claude Code ayarlarına dokunmak; çok uzun komutlar.
- **DÜŞÜK**, bağlam için — ağ erişimi, tek tek dosya silmek ya da taşımak, git geçmişini yeniden
  yazmak.

Komut, içinde kelime aranarak değil komut olarak okunur: `git commit -m "graceful shutdown"`,
`npm publish --dry-run`, `cat .env.example` ve `curl … | python3 -m json.tool` (indirileni çalıştırmıyor,
veri olarak okuyor) DÜŞÜK kalır; kendi API'ni denediğin `curl -d … http://localhost:3000/…` ile oraya
yapılan `curl -X DELETE` ve kendi kaydını gösterdiğin `npm config set registry http://localhost:4873` da
öyle. Dosya yazan bir komut — yönlendirme, `tee`, `cp`, `curl -o`, `sed -i`, tek satırlık bir betik — o
yola yapılan dosya yazımı gibi değerlendirilir.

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
ve bir `package.json`'daki `prepare`), sonradan bir şeyi kendiliğinden çalıştıranlar (`folderOpen` taşıyan
bir VS Code görevi, direnv'in `.envrc`'si, bir dev container'ın `initializeCommand`'ı,
`.pre-commit-config.yaml`, `lefthook.yml`), koda gömülmüş görünen sırlar ve proje klasörü dışındaki her
şey için ORTA; `package.json`, `Cargo.toml` ya da `Dockerfile` gibi build dosyaları için DÜŞÜK.
`.env.example` gibi şablonlar yol kurallarını tetiklemez.

**Dosya okuma** — sırlar için YÜKSEK (SSH anahtarları ve diğer özel anahtarlar, `.env`, kimlik dosyaları,
bulut ve Kubernetes ayarları, kabuk geçmişi, tarayıcı çerezleri, kayıtlı girişler ve ne olursa olsun
Nobi'nin sakladığı silinmiş dosyalar), MCP sunucularının anahtarlarını taşıyabilen ajan ayarları için ORTA
(`~/.claude.json`, `.cursor/mcp.json`).

**Web** — bilinen veri sızdırma servisleri için YÜKSEK, çıplak IP adresleri ve çok uzun sorgu
dizgileri için ORTA, şifresiz `http://` için DÜŞÜK.

**MCP araçları** — araç adının (sunucu adından sonraki) kelimelerine bakılır: silme, kaldırma, çöpe
atma, yok etme, düşürme, temizleme, sıfırlama, sonlandırma, iptal gibi bir şey söylüyorsa (delete,
remove, trash, destroy, drop, purge, wipe, terminate, revoke…) YÜKSEK; bir şey gönderiyor,
yayınlıyor, itiyor, oluşturuyor, güncelliyor, yüklüyor, ödüyor, dağıtıyor, taşıyor ya da
çalıştırıyorsa ORTA; gerisi DÜŞÜK. Argümanları da denetlenir: bir komut, bir URL, bir dosya yolu ya
da SQL (`execute_sql` çağrısındaki `DROP TABLE`, `TRUNCATE users` ya da `WHERE`'siz bir `UPDATE`
YÜKSEK). Nobi'nin tanımadığı bir araç bütün argümanlarıyla gösterilir ve eşleştirilir.

**Bilgisayar kullanımı** — Claude'un `computer-use`'u, `claude-in-chrome`'u ve uygulamasındaki tarayıcı
bölmesi ile Codex'inki ve Copilot CLI'ninki için aracın adına değil, adımın ne yaptığına bakılır. Ekran
görüntüsü almak, kaydırmak, imleci gezdirmek, tıklamak ve yazmak DÜŞÜK. YÜKSEK: ajanın kendi cümlesine göre,
cümlenin ilk sözüyle, gönderen, yayınlayan, ödeyen, sipariş veren, para aktaran, silen ya da imzalayan adım
(*Sends the reply to Anna* öyle, *Opens the Delete menu* değil); cümlesinde parola, kod ya da kart geçen adım;
kart numarası ya da anahtar yazan adım. ORTA: bir formu göndermek, kabul etmek, kurmak ve paylaşmak, bir
sayfaya dosya vermek, sayfada iş yapan kod, Codex'in ve Copilot CLI'nin kodla yaptığı her şey ve programdan
çıkaran kısayollar (`Win+R`, `Cmd+Boşluk`, `Alt+F4`). Yazılan bir komut, terminalde KRİTİK olacaksa burada da
sayılır; toplu adımlarda en kötüsü geçerlidir. Cümle seviyeyi yükseltebilir, hiç düşüremez. Nobi ekranı
görmez: yanında cümle olmayan ya da cümlesi İngilizce olmayan bir *Öde* tıklaması herhangi bir tıklamadır;
Codex'in ve Copilot CLI'nin kodunun içindekiler de öyle.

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
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-rules-day.webp"><img src="media/tr/settings-rules.webp" width="760" alt="Ayarlar'daki Kurallar sayfası: her birinde isteklerine kaç kez izin verildiği ya da kaç kez reddedildiği yazan ve Kuralı ekle düğmesi olan üç önerilen kural, altında aracı, deseni ve eylemiyle numaralı kurallar"></picture>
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

**Proje güveni** (Ayarlar → Kurallar) — *güvenilir*: DÜŞÜK istekler tavan izin veriyorsa kendiliğinden geçer;
*normal*: varsayılan; *sıkı*: her istek bir seviye yüksek sayılır (ORTA YÜKSEK'e, YÜKSEK KRİTİK'e çıkar).
Bilgisayarın tamamı, yani `/` ya da ev klasörünün bulunduğu sürücü, güvenilir yapılamaz. İç içe klasörlerde en
özel olan geçerlidir; aynı klasör için iki kayıt (`/w/app` ve `/w/app/`) sıraları ne olursa olsun daha sıkı
olan sayılır. Tırnak ya da boşluklarla yapıştırılan veya içe aktarılan bir klasör (`"C:\src\app"`) önce
temizlenir. `/srv/App` ile `/srv/app`'in iki ayrı klasör olduğu Linux'ta güven — ve bir klasörde izin veren ya
da riski düşüren bir kural — yalnızca tam yazıldığı gibi büyük/küçük harfli klasör için geçerlidir; sıkılık ve
reddeden, soran ya da riski yükselten bir kural her yazılışı kapsar.

**Otomatik izin** (Ayarlar → Güvenlik) — *Kapalı*, *Sadece DÜŞÜK* (varsayılan) ya da
*DÜŞÜK + ORTA*. Kuralların, güvenilir projelerin ve oturum izinlerinin sensiz onaylayabileceği en yüksek riski
belirler. YÜKSEK ve KRİTİK asla otomatik onaylanmaz: sınır Rust'ta durur ve elle düzenlenmiş bir
ayar dosyası onu kaldıramaz.

### Geçmiş

<p align="center">
  <picture><source media="(prefers-color-scheme: light)" srcset="media/tr/settings-history-day.webp"><img src="media/tr/settings-history.webp" width="760" alt="Ayarlar'daki Geçmiş sayfası: silinen dosyalar, ne kadar saklandıkları ve her birinin yanında Geri al düğmesi olan dört silme"></picture>
</p>

En üstte, ajanların komutlarının sildikleri ya da git'e attırdıkları durur; her birinin yanında **Geri
al**, ayrıca saklama süresi ve hepsini boşaltma. Bir dosyanın yerine başka bir şey gelmişse **Yanına
kopyasını koy**, eskisini başka bir adla geri getirir. Saklanamayanlar: yeniden kurulanlar ve derlenenler
(`node_modules`), bir betiğin kendi sildikleri, komutun bir değişkenle adlandırdığı dosya, başka bir
bilgisayarda silinenler (`ssh`), atılan bir stash ya da silinen bir dal, tek seferde 50.000 dosyayı ya da
512 MB'ı aşanlar ve `shred` ile silinenler; bunların amacı zaten iz bırakmamaktır.

Her izin isteği kayda geçer: ne zaman, hangi ajan, hangi proje ve araç, hedef (en fazla 4.000 karakter,
sırlar maskeli), risk ve bulgular, karar, kararı kimin verdiği ve ne kadar sürdüğü — süresi dolan,
terminale giden ya da cevabı Claude Code'a hiç ulaşmayan istekler dahil. Sözcükleri hangi sırayla, Türkçe
harflerle ya da onlarsız yazarsan yaz arayabilir (`infra` yazınca `İNFRA-scripts` de bulunur), ajana,
seviyeye ya da karara göre filtreleyebilir, günlük grafiklere — gün, yaz saati geçişleri dahil senin yerel
takvim günündür — ve en sık görülen projelere, bulgulara ve araçlara bakabilirsin; eşleşen her şeyi CSV ya
da JSON olarak dışa aktarabilirsin. CSV virgülle ya da — noktalı virgül bekleyen dillerdeki tablo
programları için (örneğin Türkçe Excel) — noktalı virgülle ayrılır ve açması güvenlidir: formül gibi
okunacak hücreler etkisiz hâle getirilir.

Geçmiş, [Nobi'nin veri klasöründeki](kurulum.md#10-dosyalar-nerede) `audit.jsonl` dosyasında durur;
dosya 10 MB'a ulaşınca eski kayıtlar `audit.1.jsonl`'e taşınır. **Ayarlar → Geçmiş**'ten
kapatılabilir ya da temizlenebilir. Bozuk bir satır dosyanın tamamını değil yalnız kendini kaybettirir;
macOS ve Linux'ta dosyayı yalnız senin hesabın okuyabilir. Unix izinleri olmayan bir dosya sistemi (FAT,
exFAT, bazı ağ paylaşımları) bunun dışındadır: orada Nobi klasörü olduğu gibi kullanır ve bunu kayıt
dosyasına yazar.

## Sessizlik

**Rahatsız etme** (adadaki ay butonu, tepsi menüsü ya da kısayol; bir saat, sabaha kadar ya da sen kapatana
kadar), **sessiz saatler** (örneğin 23:00–08:00), **tam ekranda sessizlik** (varsayılan olarak açık; oyun,
sunum ve tam ekran video için; içinde ajan çalışan bir terminal ya da editör sayılmaz) ve **görüşmede
sessizlik** (varsayılan olarak açık; bir uygulama mikrofonunu kullanırken; [Nobi bunu nasıl
anlar](kurulum.md#görüşmede-sessizlik-ve-paylaşılan-ekran)). Sessizken ses çalmaz, bildirim gelmez, ada
kendiliğinden açılmaz — ama istekler yine sıraya girer ve kapalı ada bekleyen bir istek olduğunu söyler.
Başlangıcı ve bitişi aynı olan sessiz saatler hiç sessizlik demektir; bütün gün sessizlik için Rahatsız
etme'yi kullan. Kendi kurduğun bir sayaç yine de çalar; bağladığın telefon da yalnızca ilk ikisine uyar.

Bunların hiçbiri açık değilken de, tam önünde duran pencerede biten bir tur ses çıkarmaz; odak sayacı
işlerken biten işler de. İkisini de **Ayarlar → Bildirimler**'den kapatabilirsin.

## Kısayollar

Hangileri olduğu ve baştaki tuşları [README'de](../README.tr.md#kısayollar) yazar; **Ayarlar → Kısayollar** onları
değiştirir.

- **Linux'ta bir Wayland oturumunda** Nobi'ye yalnız bir X11 penceresi odaktayken ulaşırlar. Orada masaüstünün kendi
  klavye ayarında `nobi toggle`, `nobi deny`, `nobi stop`, `nobi assistant`, `nobi look`, `nobi listen` ve
  `nobi mascot` komutlarına tuş ver ([nasıl yapılır](kurulum.md#wayland)).
- **Windows'ta** AltGr, `Ctrl+Alt` demektir; klavyenden bir harfi alacak bir varsayılan bu yüzden başka bir tuşa geçer ve
  Nobi hangisine geçtiğini söyler. Windows'ta ve Linux'ta bir harf, klavye düzeninin tuşun üstüne yazdığı harftir; macOS
  ise kısayolu tuşun yerine bağlar, orada harfler ABD klavyesindeki adlarıyla görünür.
- **Bir isteğe izin veren** baştan kapalıdır, çünkü her program klavye vuruşu taklit edebilir. Risk motorunun kendisinin
  DÜŞÜK'ün üstünde bulduğu hiçbir şeyi onaylamaz, bir kural onu ne yapmış olursa olsun; bunu Rust zorlar. Önünde olmayan
  bir kartı da onaylamaz: ada kapalıyken, sessizken ya da başka bir görünümdeyken ilk basış kartı açar, ikincisi izin
  verir.
