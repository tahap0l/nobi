// Nobi beside the others, for website/compare.html (scripts/website.mjs writes the table).
//
// What stands about another product was read in its own documents, on the day its column says, and each answer names
// the one it was read in. Nothing about their mistakes, no adjectives; what they have and Nobi hasn't stands here too.
// "Not mentioned" is all that can be said of what they don't write about: it is never put as "no".
//
// Whoever changes something here reads the document again and puts the new day at the top of that column.
// {{agents}} and its like are counted from the code (numbers() in scripts/website.mjs).

const answer = (has) => (tr, en = tr, from = null) => ({ has, says: tr && { tr, en }, from });
/** It has it; in part; it says itself that it hasn't. */
const [yes, partly, no] = ["yes", "partly", "no"].map(answer);
/** Neither yes nor no: a name, a number. */
const is = answer(null);
/** Nothing about it in what was read; `from`: where it would stand. */
const unsaid = (from) => ({ has: "unsaid", says: null, from });

export const products = [
  // Its own column stands for the version the site is released with (compareTable in scripts/website.mjs).
  { id: "nobi", name: "Nobi", read: "{{version}}" },
  { id: "openbar", name: "Openbar", read: { tr: "25 Aralık 2026'da okundu, değişiklik listesi 1 Ocak 2027'de", en: "Read on 25 December 2026, its changelog on 1 January 2027" } },
  { id: "codeisland", name: "CodeIsland", read: { tr: "25 Aralık 2026'da okundu", en: "Read on 25 December 2026" } },
  { id: "coucou", name: "coucou", read: { tr: "25 Aralık 2026'da okundu", en: "Read on 25 December 2026" } },
  { id: "vibe", name: "Vibe Island", read: { tr: "24 ve 25 Aralık 2026'da okundu, değişiklik listesi 1 Ocak 2027'de", en: "Read on 24 and 25 December 2026, its changelog on 1 January 2027" } },
];

const openbar = (file) => `https://github.com/wrr-studio/OpenBar/blob/main/${file}`;
const codeisland = (file) => `https://github.com/wxtsky/CodeIsland/blob/main/${file}`;
const coucou = (file) => `https://github.com/Louis-CFM/coucou/blob/main/${file}`;
const vibe = (path) => `https://vibeisland.app/${path}`;
export const sources = {
  obReadme: { name: "README", url: openbar("README.md") },
  obDocs: { name: "docs/README", url: openbar("docs/README.md") },
  obLog: { name: "CHANGELOG", url: openbar("CHANGELOG.md") },
  obPrivacy: { name: "PRIVACY", url: openbar("docs/PRIVACY.md") },
  obHandoff: { name: "session-handoff", url: openbar("docs/session-handoff.md") },
  obScripts: { name: "island-protocol", url: openbar("docs/island-protocol.md") },
  obAway: { name: "away-notifications", url: openbar("docs/away-notifications.md") },
  obRemote: { name: "remote-hosts", url: openbar("docs/remote-hosts.md") },
  ciReadme: { name: "README", url: codeisland("README.md") },
  ciLog: { name: "CHANGELOG", url: codeisland("CHANGELOG.md") },
  ccReadme: { name: "README", url: coucou("README.md") },
  ccLog: { name: "CHANGELOG", url: coucou("CHANGELOG.md") },
  ccRemote: { name: "docs/REMOTE", url: coucou("docs/REMOTE.md") },
  viHome: { name: "vibeisland.app", url: vibe("") },
  viLog: { name: "changelog", url: vibe("changelog/") },
  viDocs: { name: "docs", url: vibe("docs/") },
  viPrivacy: { name: "privacy", url: vibe("privacy/") },
  viTasks: { name: "background-tasks", url: vibe("background-tasks/") },
  viPhone: { name: "iphone-notifications", url: vibe("guides/iphone-notifications/") },
};

export const rows = [
  { group: { tr: "Bir istek gelince", en: "When a request comes" } },
  {
    what: { tr: "İsteği adada cevaplanan ajanlar", en: "Agents whose requests are answered on the island" },
    nobi: is("{{agents}} ajanın {{answered}} tanesi", "{{answered:en}} of {{agents:en}}"),
    openbar: is("31 ajanın 26 tanesi, bir kısmı terminalinde basılan tuşlarla", "26 of 31, some by keys pressed in their terminal", "obDocs"),
    codeisland: is("Claude Code, Codex, Gemini CLI, Qwen Code, OpenCode ve en az 8 başkası", "Claude Code, Codex, Gemini CLI, Qwen Code, OpenCode and at least 8 more", "ciReadme"),
    coucou: is("Claude Code, Codex, OpenCode, Antigravity'nin komutları", "Claude Code, Codex, OpenCode, Antigravity's commands", "ccLog"),
    vibe: yes("Kaçı olduğu yazmıyor", "How many isn't said", "viHome"),
  },
  {
    what: { tr: "Ne kadar riskli, nedenleriyle", en: "How risky it is, and why" },
    nobi: yes("Dört seviye; riskli kısım işaretli", "Four levels; the risky part is marked"),
    openbar: partly("Toplu iznin dışında kalanların yanında nedeni yazar", "The reason stands beside what Allow all leaves out", "obLog"),
    codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Ajan sormayacakken sorulması", en: "Asks where the agent wouldn't" },
    nobi: yes("Otomatik modda, geri alınamayanlar için: {{braked}} ajan", "In auto mode, about what can't be undone: {{braked:en}} agents"),
    openbar: partly("Senin yazdığın “Sor” kuralı otomatik modda da sorar", "An Ask rule of yours asks in auto mode too", "obLog"),
    codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },
  {
    what: { tr: "İzin için tıklamadan fazlası", en: "More than a click to allow" },
    nobi: yes("Yüksek ve kritikte: basılı tutmak", "High and critical: held down"),
    openbar: unsaid("obDocs"), codeisland: unsaid("ciReadme"),
    coucou: partly("Telefonda: Face ID ya da parmak izi", "On the phone: Face ID or a fingerprint", "ccReadme"),
    vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Dosya yazılmadan önce değişikliği", en: "The change before a file is written" },
    nobi: yes(), openbar: yes(null, null, "obReadme"), codeisland: unsaid("ciReadme"),
    coucou: partly("Değişen dosyanın farkı, düzenlendikçe", "The diff of a changed file, as it is edited", "ccReadme"),
    vibe: yes("Sayfasındaki resimde", "In the picture on its page", "viHome"),
  },
  {
    what: { tr: "Sorular ve planlar", en: "Questions and plans" },
    nobi: yes(), openbar: yes("Plan, seçilen modla onaylanır", "A plan is approved into the mode of your choice", "obLog"),
    codeisland: yes(null, null, "ciReadme"), coucou: yes("Plan, seçilen modla onaylanır", "A plan is approved into the mode of your choice", "ccLog"),
    vibe: yes("Plana görüş de yazılır", "With your feedback on a plan", "viHome"),
  },
  {
    what: { tr: "Silinen dosyaların geri gelmesi", en: "Deleted files come back" },
    nobi: yes("7 gün, bilgisayarında", "For 7 days, on your computer"),
    openbar: unsaid("obDocs"), codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Ajanın okuduğu metindeki emirler", en: "Orders in what an agent read" },
    nobi: yes("Adada söylenir", "Said on the island"),
    openbar: unsaid("obDocs"), codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Paket ve MCP sunucusu denetimi", en: "Packages and MCP servers looked at" },
    nobi: yes("Açarsan paketler; değişen MCP sunucusu her zaman", "Packages if you switch it on; a changed MCP server always"),
    openbar: unsaid("obDocs"), codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Kendi kuralların", en: "Rules of your own" },
    nobi: yes("İzin (en fazla orta riske), sor, reddet", "Allow (medium risk at most), ask, deny"),
    openbar: yes("İzin, sor, reddet: komuta, klasöre, araca göre", "Allow, ask, deny: by command, path or tool", "obLog"),
    codeisland: partly("Her zaman izin; kendiliğinden onaylanan araçlar", "Always allow; tools that are approved by themselves", "ciReadme"),
    coucou: partly("Her zaman izin", "Always allow", "ccReadme"),
    vibe: partly("Her zaman izin", "Always allow", "viLog"),
  },
  {
    what: { tr: "Birkaçına birden cevap", en: "Several answered at once" },
    nobi: yes("Yalnızca düşük riskliler", "Low-risk ones only"),
    openbar: yes("Yalnızca güvenli görünenler", "Only those that look safe", "obLog"),
    codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Kararların kaydı", en: "A record of decisions" },
    nobi: yes("Hepsi; aranır, CSV ya da JSON olur", "All of them; to search, as CSV or JSON"),
    openbar: partly("Toplu izinler ve kuralların yaptıkları", "What Allow all and your rules did", "obLog"),
    codeisland: unsaid("ciReadme"),
    coucou: partly("Son kararlar, Android'de", "Recent ones, on Android", "ccLog"),
    vibe: unsaid("viDocs"),
  },

  { group: { tr: "Ajanlar çalışırken", en: "While agents work" } },
  {
    what: { tr: "Tanıdığı ajanlar", en: "Agents it knows" },
    nobi: is("{{agents}}", "{{agents:en}}"),
    openbar: is("31", "31", "obReadme"), codeisland: is("30'dan fazla", "30 and more", "ciReadme"), coucou: is("10", "10", "ccReadme"), vibe: is("30", "30", "viHome"),
  },
  {
    what: { tr: "Tanımadığı bir ajan", en: "An agent it doesn't know" },
    nobi: partly("Claude Code'unki gibi hook'u varsa adıyla; yalnızca gösterilir", "By its name, if it has hooks like Claude Code's; only shown"),
    openbar: partly("Betiklerin yolundan haber verir, sorar", "Can tell and ask the way scripts do", "obDocs"),
    codeisland: yes("Claude'unki gibi hook'u varsa", "If it has hooks like Claude's", "ciReadme"),
    coucou: yes("Adıyla", "By its name", "ccReadme"),
    vibe: partly("Bir satırla eklenir (beta)", "Added with one command (beta)", "viDocs"),
  },
  {
    what: { tr: "Oturuma yazma", en: "Writing to a session" },
    nobi: yes("Claude Code'a hangi terminalde olursa olsun; {{toldLater}} ajana daha, sonraki adımında. Resim de", "To Claude Code in any terminal; to {{toldLater:en}} more agents at their next step. Pictures, too"),
    openbar: yes("Yazarak ya da sesle, terminaline; resim de", "Typed or spoken, into its terminal; pictures too", "obDocs"),
    codeisland: unsaid("ciReadme"),
    coucou: partly("Telefondan", "From the phone", "ccReadme"),
    vibe: unsaid("viDocs"),
  },
  {
    what: { tr: "Durdurma", en: "Stopping one" },
    nobi: yes("{{told}} ajan; hepsi birden de", "{{told:en}} agents; all at once, too"),
    openbar: yes("Claude Code", undefined, "obLog"), codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viDocs"),
  },
  {
    what: { tr: "Kendi sekmesine gitme", en: "To its own tab" },
    nobi: partly("tmux, WezTerm, kitty, Terminal, iTerm2; ötekilerde penceresine", "tmux, WezTerm, kitty, Terminal, iTerm2; elsewhere its window"),
    openbar: yes("17 terminal ve düzenleyici", "17 terminals and editors", "obReadme"),
    codeisland: yes("Sekme, pencere ya da bölme", "Tab, window or pane", "ciReadme"),
    coucou: partly("Penceresine, macOS'ta", "Its window, on macOS", "ccReadme"),
    vibe: yes("20'den fazla terminal ve uygulama", "20 and more terminals and apps", "viHome"),
  },
  {
    what: { tr: "Soruyla biten tur", en: "A turn that ends with a question" },
    nobi: yes("Bitti değil, soruyor diye gösterilir; cevabı altına yazılır", "Shown as asking, not as done, with a box for the answer"),
    openbar: yes("Bitti değil, sorusu var diye gösterilir", "Shown as having a question, not as done", "obLog"),
    codeisland: unsaid("ciLog"), coucou: unsaid("ccLog"), vibe: unsaid("viLog"),
  },
  {
    what: { tr: "Bağlamın doluluğu", en: "How full its context is" },
    nobi: yes("Claude Code, Codex; Claude Code adadan sıkıştırılır da", "Claude Code, Codex; Claude Code is compacted from the island, too"),
    openbar: yes("Claude Code, her satırda; adadan sıkıştırılır da", "Claude Code, on every row; compacted from the island, too", "obLog"),
    codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viLog"),
  },
  {
    what: { tr: "Plan limitleri", en: "Plan limits" },
    nobi: is("Claude, Codex; açarsan Kimi, Grok, OpenRouter, DeepSeek bakiyesi", "Claude, Codex; if you switch them on Kimi, Grok, OpenRouter, DeepSeek's balance"),
    openbar: is("Claude, Codex, Grok", undefined, "obPrivacy"), codeisland: is("Claude, Codex", undefined, "ciLog"),
    coucou: is("Claude, Codex; macOS'ta", "Claude, Codex; on macOS", "ccReadme"),
    vibe: is("Claude, Codex, Kimi, GLM, DeepSeek ve başkaları", "Claude, Codex, Kimi, GLM, DeepSeek and others", "viHome"),
  },
  {
    what: { tr: "Limit yenilenince", en: "When a limit resets" },
    nobi: yes("Claude Code kendi sürer; planladığın ajan o an başlar", "Claude Code goes on by itself; an agent you planned starts then"),
    openbar: yes("Açarsan Claude Code kaldığı yerden sürer", "Claude Code goes on by itself, if you switch it on", "obLog"),
    codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"),
    vibe: partly("Haber verir", "Tells you", "viLog"),
  },
  {
    what: { tr: "Oturumun açık bıraktıkları", en: "What a session left running" },
    nobi: yes("Komutlar ve portları; durdurulur", "The commands and their ports, with Stop"),
    openbar: yes("Komutlar ve portları; durdurulur", "The commands and their ports, with Stop", "obLog"),
    codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"),
    vibe: yes("Komutlar ve portları; durdurulur. İlkinde kapalı", "The commands and their ports, with Stop. Off at first", "viTasks"),
  },
  {
    what: { tr: "Yeni oturum", en: "A new session" },
    nobi: yes("{{started}} ajan; projesi, dosyaları ve ilk mesajıyla", "{{started:en}} agents, with project, files and first message"),
    openbar: yes("Ajanı, modeli ve ilk mesajıyla", "With its agent, model and first message", "obDocs"),
    codeisland: unsaid("ciReadme"),
    coucou: partly("Claude Code, seçtiğin projede", "Claude Code, in the project you pick", "ccLog"),
    vibe: unsaid("viDocs"),
  },
  {
    what: { tr: "Her birine kendi git worktree'si", en: "A git worktree for each" },
    nobi: yes(),
    openbar: yes("Gerekince kendisi açar", "Made by itself when one is needed", "obLog"),
    codeisland: partly("Hangisinde çalıştığını gösterir", "Shows which one it works in", "ciReadme"),
    coucou: partly("Kendi yardımcıları için", "For its own helpers", "ccLog"),
    vibe: partly("Hangisinde çalıştığını gösterir", "Shows which one it works in", "viLog"),
  },
  {
    what: { tr: "Commit ve pull request", en: "Commit and pull request" },
    nobi: yes("Oturumun sayfasından; denetimleri ve temizliğiyle", "From the session's page, with the checks and the tidying up"),
    openbar: yes("Oturumun sayfasından", "From the session's page", "obHandoff"),
    codeisland: unsaid("ciReadme"),
    coucou: partly("Açık olanları ve denetimlerini gösterir", "Shows the open ones and their checks", "ccReadme"),
    vibe: unsaid("viDocs"),
  },
  {
    what: { tr: "Betiklerden kullanma", en: "Used from scripts" },
    nobi: yes("Haber, soru ve MCP sunucusu", "Notices, questions and an MCP server"),
    openbar: yes("Haber, soru ve MCP sunucusu", "Notices, questions and an MCP server", "obScripts"),
    codeisland: partly("Olayları verdiğin adrese gönderir", "Sends its events to an address of yours", "ciReadme"),
    coucou: partly("Hafızasının MCP sunucusu", "An MCP server for its memory", "ccLog"),
    vibe: partly("Kendi betiğin kartları değiştirir", "A script of yours changes its cards", "viDocs"),
  },
  {
    what: { tr: "Başka makinelerdeki oturumlar", en: "Sessions on other machines" },
    nobi: yes("SSH; Docker ve devcontainer", "SSH; Docker and devcontainers"),
    openbar: yes("SSH; Docker ve devcontainer", "SSH; Docker and devcontainers", "obRemote"),
    codeisland: yes("SSH", "SSH", "ciReadme"),
    coucou: partly("Bir kılavuzla, SSH tüneli üzerinden", "Through an SSH tunnel, by a guide", "ccRemote"),
    vibe: yes("SSH; Docker için kılavuz", "SSH; a guide for Docker", "viLog"),
  },

  { group: { tr: "Telefonda", en: "On the phone" } },
  {
    what: { tr: "İzin verme", en: "Allowing" },
    nobi: partly("Düşük ve orta riske; Telegram", "Low and medium risk; Telegram"),
    openbar: yes("Telegram, Discord", "Telegram, Discord", "obAway"),
    codeisland: no("iPhone'da oturumlar görünür; cevap vermesi şimdilik kapalı", "The sessions show on the iPhone; answering is off for now", "ciLog"),
    coucou: yes("iPhone, Android", "iPhone, Android", "ccReadme"),
    vibe: no("Yalnızca bildirim", "Notifications only", "viPhone"),
  },
  {
    what: { tr: "Oturuma yazma, başlatma", en: "Writing to a session, starting one" },
    nobi: yes("Telegram", "Telegram"),
    openbar: yes(null, null, "obAway"), codeisland: unsaid("ciReadme"), coucou: yes(null, null, "ccReadme"), vibe: no(null, null, "viPhone"),
  },
  {
    what: { tr: "Kendi telefon uygulaması", en: "A phone app of its own" },
    nobi: no("Telegram'daki kendi botun", "A Telegram bot of yours"),
    openbar: unsaid("obAway"),
    codeisland: yes("iPhone", "iPhone", "ciLog"), coucou: yes("iPhone, Android", "iPhone, Android", "ccReadme"),
    vibe: partly("Yalnızca bildirim", "Notifications only", "viPhone"),
  },

  { group: { tr: "Bunların dışında", en: "Besides" } },
  {
    what: { tr: "Maskot", en: "A mascot" },
    nobi: yes("{{mascots}} maskot, 3B; masaüstünde de", "{{mascots:en}} of them, in 3D; on the desktop, too"),
    openbar: yes("Her oturuma bir piksel figür, giydirilir", "A pixel figure for each session, to dress up", "obDocs"),
    codeisland: yes("Her araca bir piksel figür", "A pixel figure for each tool", "ciReadme"),
    coucou: yes("Mochi, 26 görünüş; masaüstünde de", "Mochi, in 26 looks; on the desktop, too", "ccReadme"),
    vibe: yes("Hareketli bir figür", "An animated pet", "viLog"),
  },
  {
    what: { tr: "Yazılan, konuşulan asistan", en: "An assistant to type and talk to" },
    nobi: yes("Kendi ChatGPT'n, Claude Code'un, Codex'in ya da anahtarınla", "With your own ChatGPT, Claude Code, Codex or key"),
    openbar: unsaid("obDocs"), codeisland: unsaid("ciReadme"),
    coucou: yes("Kendi aboneliğin ya da anahtarınla", "With your own subscription or key", "ccReadme"),
    vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Günün geri kalanı", en: "The rest of the day" },
    nobi: is("Takvim, hava, müzik, odak, sistem", "Calendar, weather, music, focus, system"),
    openbar: is("Takvim, hava, müzik, sistem, ses karıştırıcı, pano geçmişi ve başka araçlar", "Calendar, weather, music, system, a volume mixer, clipboard history and other tools", "obDocs"),
    codeisland: unsaid("ciReadme"),
    coucou: is("Posta, müzik, dikte, toplantı notları; GitHub, Stripe, Notion ve başkaları", "Mail, music, dictation, meeting notes; GitHub, Stripe, Notion and others", "ccReadme"),
    vibe: unsaid("viHome"),
  },
  {
    what: { tr: "Pano geçmişi", en: "Clipboard history" },
    nobi: no(),
    openbar: yes(null, null, "obDocs"), codeisland: unsaid("ciReadme"), coucou: unsaid("ccReadme"), vibe: unsaid("viHome"),
  },

  { group: { tr: "Kurmadan önce", en: "Before you install" } },
  {
    what: { tr: "Sistemler", en: "Systems" },
    nobi: is("Windows 10 ve 11, macOS 11 ve üstü, Linux", "Windows 10 and 11, macOS 11 or later, Linux"),
    openbar: is("macOS 14 ve üstü (Apple Silicon), Windows 11, Linux", "macOS 14 or later (Apple silicon), Windows 11, Linux", "obReadme"),
    codeisland: is("macOS 14 ve üstü", "macOS 14 or later", "ciReadme"),
    coucou: is("macOS 15 ve üstü, Windows 10 ve 11, Linux", "macOS 15 or later, Windows 10 and 11, Linux", "ccReadme"),
    vibe: is("macOS", "macOS", "viHome"),
  },
  {
    what: { tr: "Fiyat ve lisans", en: "Price and licence" },
    nobi: is("Ücretsiz, MIT", "Free, MIT"),
    openbar: is("Ücretsiz, GPL 3.0", "Free, GPL 3.0", "obReadme"),
    codeisland: is("Ücretsiz, MIT", "Free, MIT", "ciReadme"),
    coucou: is("Ücretsiz, MIT; bulutu ayda 9 dolar", "Free, MIT; its cloud $9 a month", "ccReadme"),
    vibe: is("Bir kez 19,99 dolar; iki gün deneme", "$19.99 once; two days to try", "viHome"),
  },
  {
    what: { tr: "Kullanım verisi göndermesi", en: "Sends usage data" },
    nobi: no("Konuştuğu her adres gizlilik politikasında", "Every address it speaks to is in the privacy policy"),
    openbar: yes("Günde bir kez, anonim; kapatılabilir", "Once a day, anonymous; can be switched off", "obPrivacy"),
    codeisland: no(null, null, "ciReadme"), coucou: no(null, null, "ccReadme"),
    vibe: yes("Kullanım ve çökme verisi; kapatılabilir", "Usage and crash data; can be switched off", "viPrivacy"),
  },
  {
    what: { tr: "İmzalı kurulum", en: "Signed installers" },
    nobi: no("Her dosyanın sağlama toplamı var", "A checksum for every file"),
    openbar: no("macOS'ta noter onayı yok", "Not notarized on macOS", "obReadme"),
    codeisland: yes(null, null, "ciReadme"),
    coucou: partly("macOS'ta evet, Windows'ta henüz değil", "On macOS; on Windows not yet", "ccReadme"),
    vibe: unsaid("viDocs"),
  },
  {
    what: { tr: "Arayüz dilleri", en: "Interface languages" },
    nobi: is("{{languages}}", "{{languages:en}}"),
    openbar: is("16", "16", "obLog"), codeisland: is("7", "7", "ciReadme"), coucou: is("16", "16", "ccReadme"), vibe: is("11", "11", "viLog"),
  },
];
