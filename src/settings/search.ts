// Search across the settings window: tabs, cards and setting rows, by the
// words the window shows in the current language. Pure (no DOM): the shell
// (main.ts) draws the field and the results and does the jump.
//
// The index names what each tab shows by message key, so it follows the
// language and the platform wording (`key@mac`, `key@linux`) by itself.
// tests/settings-search.test.mjs checks it against the tab sources: every key
// listed is one its tab uses, and every card title a tab draws is listed.
//
// Matching folds case the Turkish way too (İ, I and ı all match i) and drops
// accents, so "guvenlik" finds "Güvenlik" and "SIFIRLA" finds "sıfırla".

import { MASCOT_THEMES, type MascotTheme } from "../core/mascot-theme";
import { GARMENTS, HATS, OUTFITS } from "../core/outfit";
import { ALL_EVENTS, SPEAK_NEWS } from "../core/settings-model";
import { getPlatform, isWayland, type Platform } from "../i18n/core";
import { mascotName } from "../ui/labels";
import { EVERYBODY, nameOf, type Who } from "../ui/who";
import { t, type MsgKey } from "./i18n";
import { AGENT_PROVIDERS } from "./agent-state";
import type { TabId } from "./nav";
import { NEWS_NAMES } from "./speech-news";
import { settings } from "./store";

/** A row on a card: its label and the hint under it. */
interface IndexRow {
  label: MsgKey;
  hint?: MsgKey;
  /** The control that takes the keyboard (`data-fk`), where that isn't the row's first. */
  fk?: string;
  /** The systems that have it, where not all do. */
  on?: readonly Platform[];
  /** Not in a Wayland session. */
  notWayland?: boolean;
}

/** Something on a card that has a name of its own, the same in every language or made up as Nobi runs. */
export interface Named {
  label: string;
  fk?: string;
  /** Other words for it, as in `WORDS`. */
  words?: string;
}

/** A card on a tab: its title (the jump target), its description, its rows. */
export interface IndexCard {
  tab: TabId;
  /** The systems that have it, where not all do. */
  on?: readonly Platform[];
  /** None: it has no title, or one that says how things stand; its rows are found without it. */
  title?: MsgKey;
  desc?: MsgKey;
  /** What it is found by on its page (`data-fk`), where that isn't a card with this title. */
  fk?: string;
  rows?: readonly IndexRow[];
  /** What can be chosen on it and has a name of its own: the mascots, the events. */
  names?: () => readonly Named[];
}

/**
 * Other words for a place, in English and Turkish, both looked for whatever the window's
 * language: "csv", "dark mode" and "log" are typed by everybody. By its label or title;
 * a word matches from its beginning, never in the middle.
 */
const WORDS: Partial<Record<MsgKey, string>> = {
  "now.pause": "pause; duraklat; quit; exit; close nobi; çıkış; kapat",
  "genel.langTitle": "language; english; turkish; dil; türkçe; ingilizce",
  "purpose.title": "mode; minimal; personal; developer; use; kullanım modu; mod; sade; kişisel; geliştirici; amaç",
  "genel.tone": "theme; dark mode; dark; light; night mode; light mode; tema; karanlık mod; koyu; açık tema; gece modu; koyu tema",
  "genel.autostart": "start at login; startup; autostart; launch; başlangıçta aç; otomatik başlat; windows ile başlat",
  "genel.mascotTheme": "mascot; owl; pet; color; colour; maskot; baykuş; renk",
  "genel.shape": "3d; 2d; flat; 3b; 2b; düz; round; look; görünüm",
  "genel.buddy.title": "hide mascot; turn off mascot; maskotu gizle; maskotu kapat",
  "genel.buddy.reset": "lost; where is; nerede; kayıp",
  "asst.click": "bubble; ask; chat; balon; sor",
  "genel.buddy.satchel": "bag; appointments; meetings; agenda; watch; door; randevu; toplantı; ajanda; saat; kapı",
  "genel.buddy.size": "size; boyut; büyüt",
  "says.title": "speaks up; bubble; konuşma; balon; sessiz",
  "says.level": "talk; chat; quiet; thoughts; small talk; konuşkan; sohbet; sessiz; laf",
  "says.morning": "morning; briefing; sabah; özet",
  "says.days": "exam; interview; luck; remember; sınav; mülakat; şans; hatırla",
  "me.title": "memory; remember; privacy; hafıza; hatırla; gizlilik",
  "genel.buddy.lively": "animation; reduce motion; moving about; when it is there; animasyon; gezinme; hareket; ne zaman",
  "speech.card": "speak; speech; spoken; reads out; tts; text to speech; konuşsun; seslendirme; sesli okuma; sözlü",
  "speech.voice": "computer's voice; system voice; bilgisayarın sesi; sistem sesi",
  "dictate.card": "speech to text; voice typing; speak to type; stt; transcribe; dikte; konuşarak yaz; sesle yazdır; yazdırma",
  "dictate.by": "openai; whisper; windows; macos",
  "speech.rate": "pace; tempo; fast; slow; hızlı; yavaş",
  "speech.tone": "pitch; character; perde; karakter",
  "live.mic": "input; headset; giriş; kulaklık",
  "live.speaker": "output; headphones; çıkış; kulaklık",
  "live.lang": "language; dil",
  "live.over": "interrupt; barge in; söz kesme; araya girme",
  "live.text": "transcript; captions; subtitles; döküm; altyazı; metin",
  "sounds.news": "news; haber; speak; tones; mascot's voice; konuşsun; maskotun sesi; ton",
  "genel.screen": "screen; monitor; ekran; monitör",
  "genel.position": "corner; edge; taskbar; top; bottom; right; köşe; kenar; üst; alt; sağ; sol",
  "cards.media": "music; video; spotify; youtube; müzik",
  "cards.day": "calendar; agenda; notes; takvim; ajanda; not",
  "cal.add": "google calendar; outlook; icloud; ics; ical; meeting; event; toplantı; etkinlik; holidays; tatil; bayram",
  "cards.weather": "forecast; hava durumu",
  "cards.city": "town; place; il; yer",
  "cards.focus": "pomodoro; timer; sayaç",
  "cards.system": "cpu; memory; processor; graphics; slow; disk; battery; network; wi-fi; volume; brightness; işlemci; bellek; ekran kartı; yavaş; pil; ağ; ses; parlaklık",
  "asst.mind": "ai; yapay zekâ; artificial intelligence; assistant; ask; asistan",
  "mind.key": "api; key; token; anahtar",
  "mind.address": "server; sunucu; lm studio; groq; mistral; openai compatible; openai uyumlu; localhost",
  "asst.thought": "reasoning; effort; thinking; düşünme",
  "gpt.manage": "usage; limit; kullanım",
  "asst.search": "google; duckduckgo; search engine; arama motoru",
  "genel.stale": "session; oturum",
  "ada.apps": "app; program; browser; rule; exception; uygulama; program; tarayıcı; kural; istisna",
  "ada.over": "always on top; topmost; tabs; cover; hide; dodge; in the way; her zaman üstte; önde; sekme; kapatıyor; gizle; saklan",
  "ada.notShared": "screen share; screenshot; hide; ekran görüntüsü; gizle",
  "claude.title": "claude; connect; hooks; bağla; hook",
  "claude.limits": "limit; usage; status line; durum satırı; kullanım",
  "agents.codex": "codex; chatgpt work",
  "agents.cursor": "cursor",
  "agents.gemini": "gemini",
  "agents.qwen": "qwen",
  "agents.copilot": "copilot",
  "agents.antigravity": "antigravity",
  "agents.amp": "amp",
  "agents.opencode": "opencode",
  "agents.kilo": "kilo; kilocode",
  "agents.mimo": "mimo; xiaomi",
  "agents.pi": "pi",
  "agents.grok": "grok; xai",
  "agents.codebuddy": "codebuddy; tencent",
  "agents.zcode": "zcode; glm; zai",
  "agents.kimi": "kimi; moonshot",
  "agents.vibe": "vibe; mistral",
  "agents.commandcode": "command code",
  "agents.goose": "goose; block",
  "agents.qoder": "qoder; alibaba",
  "agents.kiro": "kiro; aws; amazon",
  "agents.devin": "devin; cognition; windsurf",
  "agents.droid": "droid; factory",
  "agents.auggie": "auggie; augment",
  "agents.omp": "oh my pi; omp; ohmypi",
  "agents.dsh": "deepseek; harness; dsh",
  "agents.hermes": "hermes; nous",
  "agents.cline": "cline",
  "agents.minimax": "minimax; mcode",
  "agents.deepagents": "deep agents; langchain; dcode",
  "agents.crush": "crush; charm",
  "agents.junie": "junie; jetbrains",
  "agents.trae": "trae; bytedance",
  "far.title": "ssh; server; remote; docker; container; dev container; devcontainer; vps; sunucu; uzak; uzaktaki; konteyner",
  "plans.title": "usage; quota; credit; spend; kimi; grok; openrouter; deepseek; kullanım; kota; kredi; harcama; plan; bakiye",
  "scripts.title": "script; notify; ask; mcp; cron; terminal; command line; cli; nobi notify; nobi ask; betik; bildir; sor; komut satırı",
  "scripts.link": "path; symlink; command; komut; bağlantı",
  "guv.brakeTitle": "brake; auto mode; fren",
  "guv.brake.never": "bypass; yolo",
  "guv.ceilingTitle": "permission; auto approve; auto-approve; allow; izin; onay; otomatik onay; otomatik izin",
  "guv.holdTitle": "hold; press and hold; timeout; basılı tut; onay düğmesi",
  "guv.guardRow": "click guard; tıklama koruması; accessibility; erişilebilirlik",
  "phone.title": "phone; telegram; remote; telefon; uzak",
  "guv.pkgTitle": "npm; pip; cargo; malware; zararlı",
  "tester.title": "risk",
  "tester.drill": "drill; practice; quiz; tatbikat; alıştırma",
  "rules.yours": "rules; whitelist; allowlist; block; kural; beyaz liste; engelle; yasakla",
  "proj.title": "trusted; trust; project; güvenilen klasör; proje",
  "proj.notes": "memory; remember; hafıza; hatırla",
  "reasons.title": "deny reason; message; ret gerekçesi; mesaj",
  "del.title": "undo; deleted files; trash; restore; geri al; silinen dosya; çöp kutusu",
  "hist.keep": "history; log; logs; audit; geçmiş; günlük",
  "hist.recap": "weekly recap; haftalık özet",
  "hist.clear": "clear history; geçmişi temizle",
  "hist.exportCsv": "export; csv; dışa aktar; excel",
  "quiet.dnd": "dnd; silent; quiet; sessiz",
  "quiet.focus": "stay quiet while a focus timer runs; odakta sessiz",
  "quiet.fullscreen": "full screen; tam ekran",
  "quiet.call": "meeting; microphone; zoom; teams; meet; toplantı; mikrofon",
  "sounds.title": "sound; mute; ses; sesi kapat; sustur",
  "toasts.title": "notifications; turn off notifications; bildirim; bildirimleri kapat",
  "hk.cardTitle": "shortcut; hotkey; keyboard; kısayol; tuş; klavye",
  "live.card": "chatgpt; codex; voice chat; call; conversation; sign in; microphone; mic; sesli sohbet; görüşme; konuş; giriş; mikrofon",
  "hk.look": "screenshot; show me; ekran görüntüsü; göster",
  "about.help.privacy": "telemetry; network; internet; proxy; telemetri; internet bağlantısı",
  "about.update": "update; version; güncelleme; güncelle; sürüm",
  "about.reopenWizard": "wizard; setup; sihirbaz; kurulum",
  "about.help.issue": "bug; report; contact; feedback; hata bildir; sorun; iletişim",
  "about.help.guide": "help; manual; yardım; kılavuz",
  "about.export": "backup; yedek; yedekle",
  "about.reset": "reset; factory; sıfırla; fabrika ayarları",
  "about.license": "license; lisans",
  "about.help.remove": "uninstall; remove nobi; delete nobi; kaldır; nobi'yi kaldır; sil",
};

/** The sounds and the notifications there are, in their order on the page. */
const SOUNDS = ["approval", "danger", "finish", "error", "focus", "timer", "reminder", "knock", "hoot", "talk", "allow", "deny", "peek", "open", "close", "blip", "tick", "poke", "dizzy"] as const;
const TOASTS = ["approval", "finished", "error", "waiting"] as const;

/** What else is typed by whoever looks for one of those who can answer. */
const WHO_WORDS: Partial<Record<Who, string>> = {
  chatgpt: "gpt; chat gpt; openai; sign in; giriş yap; hesap",
  claude: "claude; anthropic",
  codex: "openai",
  ollama: "local; yerel; llama; gemma; qwen",
  openai: "gpt; api; key; anahtar",
  anthropic: "claude; sonnet; api; key; anahtar",
  gemini: "gemini; google; api; key; anahtar",
  openrouter: "api; key; anahtar",
  own: "lm studio; groq; mistral; openai compatible; openai uyumlu",
  off: "turn off ai; yapay zekâyı kapat",
};

/** Where the web view can hold a call. */
const CALLS: readonly Platform[] = ["windows", "macos"];

const HOTKEY_ROWS: readonly IndexRow[] = (["toggle", "launch", "assistant", "look", "talk", "dictate", "deny", "allow", "stop", "dnd", "mascot"] as const).map((n) => ({ label: `hk.${n}`, fk: `hk:${n}`, on: n === "talk" || n === "dictate" ? CALLS : undefined }));

export const SEARCH_INDEX: readonly IndexCard[] = [
  // General
  {
    tab: "genel",
    rows: [
      { label: "now.pause" },
      { label: "now.island" },
      { label: "genel.langTitle" },
      { label: "purpose.title", fk: "purpose" },
      { label: "genel.tone", hint: "genel.toneClock" },
      { label: "asst.search" },
      { label: "genel.autostart" },
    ],
  },

  // Mascot
  {
    tab: "maskot",
    title: "genel.mascotTheme",
    rows: [{ label: "genel.mascots.animals" }, { label: "genel.mascots.others" }, { label: "outfit.title" }, { label: "genel.shape" }],
    names: () => [
      { label: t("called.title"), fk: "mascotName", words: "nickname; call; rename; lakap; ad; isim" },
      ...(Object.keys(MASCOT_THEMES) as MascotTheme[]).map((theme) => ({ label: mascotName(theme) })),
      ...[...OUTFITS, ...HATS].map((outfit) => ({ label: t(`outfit.${outfit}`), fk: `outfit-${outfit}` })),
      ...GARMENTS.map((garment) => ({ label: t(`outfit.${garment}`), fk: `garment-${garment}` })),
    ],
  },
  {
    tab: "maskot",
    title: "genel.buddy.title",
    rows: [
      { label: "genel.buddy.lively" },
      { label: "genel.buddy.size" },
      { label: "asst.click" },
      { label: "genel.buddy.satchel" },
    ],
    // Only one that was carried somewhere can be lost there.
    names: () => (settings().buddyPos ? [{ label: t("genel.buddy.reset"), fk: "buddyReset" }] : []),
  },
  { tab: "maskot", title: "says.title", rows: [{ label: "says.level" }, { label: "says.morning" }, { label: "says.back" }, { label: "says.waits" }, { label: "says.days" }],
    // Only who has said when they go out has that one.
    names: () => (settings().weatherTimes.length ? [{ label: t("says.rain"), fk: "saysRain" }] : []) },
  { tab: "maskot", title: "muse.title", rows: [{ label: "muse.often" }] },
  { tab: "maskot", title: "muse.keeps", fk: "fold:museKept", rows: [{ label: "muse.keeps.on" }] },
  { tab: "maskot", title: "muse.diary", fk: "fold:musePages" },
  { tab: "maskot", title: "me.title", rows: [{ label: "me.name" }, { label: "me.birthday" }, { label: "misread.title" }] },

  // Who answers
  {
    tab: "yapayzeka",
    rows: [
      { label: "asst.mind", fk: "mind" },
      { label: "mind.key", fk: "mind-key" },
      { label: "mind.address", fk: "mind-address" },
      { label: "mind.model", fk: "mind-model" },
      { label: "asst.thought", fk: "mindThought" },
      { label: "gpt.manage", fk: "gpt-usage" },
    ],
    names: () => EVERYBODY.map((who) => ({ label: nameOf(who, { own: t("mind.own"), off: t("mind.off") }), fk: `mind-${who}`, words: WHO_WORDS[who] })),
  },

  // Voice
  {
    tab: "sesli",
    on: CALLS,
    title: "live.card",
    rows: [
      { label: "live.account" },
      { label: "live.voice" },
      { label: "live.mic", fk: "talkMic" },
      // Where the web view can send sound to a speaker of one's choice.
      { label: "live.speaker", fk: "talkSpeaker", on: ["windows"] },
      { label: "live.lang" },
      { label: "live.over" },
      { label: "live.text" },
      { label: "live.silence" },
      { label: "live.program" },
    ],
  },
  {
    tab: "sesli",
    title: "speech.card",
    fk: "speak",
    rows: [{ label: "speech.news" }, { label: "speech.voice", fk: "speakVoice" }, { label: "speech.rate" }, { label: "speech.volume" }, { label: "speech.tone" }],
    // The first four are found as their sounds and notifications are; these have neither.
    names: () => SPEAK_NEWS.slice(4).map((kind) => ({ label: t(NEWS_NAMES[kind]), fk: `speak:${kind}` })),
  },
  // Where the system has a dictation of its own.
  { tab: "sesli", on: CALLS, title: "dictate.card", rows: [{ label: "dictate.by" }] },

  // The island
  {
    tab: "ada",
    title: "ada.place",
    rows: [{ label: "genel.position" }, { label: "ada.size" }, { label: "genel.screen" }],
  },
  { tab: "ada", title: "ada.apps", fk: "islandApps" },
  {
    tab: "ada",
    title: "ada.behaviour",
    rows: [
      { label: "ada.over", notWayland: true },
      { label: "ada.idle" },
      { label: "ada.hover" },
      { label: "genel.autoClose" },
      { label: "genel.expandOnFinish" },
      { label: "genel.editTicker" },
      { label: "ada.heads" },
      { label: "genel.stale" },
      { label: "ada.notShared", hint: "ada.notSharedHint", on: ["windows", "macos"] },
    ],
  },

  // The cards, by the names they have on the island
  { tab: "kartlar", title: "cards.media", desc: "cards.media.has" },
  { tab: "kartlar", title: "cards.day", desc: "cards.day.has", rows: [{ label: "cal.add", fk: "cal:add" }] },
  { tab: "kartlar", title: "cards.weather", desc: "cards.weather.has", rows: [{ label: "cards.city", fk: "islandWeatherCity" }, { label: "ada.units" }] },
  { tab: "kartlar", title: "cards.focus", desc: "cards.focus.has" },
  { tab: "kartlar", title: "cards.system", desc: "cards.system.has" },

  // Notifications
  {
    tab: "bildirimler",
    title: "quiet.title",
    desc: "quiet.desc",
    rows: [
      { label: "quiet.dnd", fk: "dnd" },
      { label: "quiet.hours" },
      { label: "quiet.fullscreen" },
      { label: "quiet.call", hint: "quiet.callHint" },
      { label: "quiet.focus", hint: "quiet.focusHint" },
      { label: "quiet.seen", hint: "quiet.seenHint" },
    ],
  },
  {
    tab: "bildirimler",
    title: "sounds.title",
    rows: [
      { label: "sounds.volume" },
      { label: "sounds.news" },
      { label: "sounds.which", fk: "fold:sounds" },
      { label: "sounds.own", hint: "sounds.ownHint" },
    ],
    names: () => SOUNDS.map((name) => ({ label: t(`snd.${name}`), fk: `mute:${name}` })),
  },
  {
    tab: "bildirimler",
    title: "toasts.title",
    names: () => TOASTS.map((id) => ({ label: t(`toastEv.${id}`), fk: `toast:${id}` })),
  },

  // Shortcuts
  { tab: "kisayollar", title: "hk.cardTitle", desc: "hk.wayland", rows: HOTKEY_ROWS },
  { tab: "kisayollar", title: "keys.title", rows: [{ label: "keys.mascot" }, { label: "keys.island" }, { label: "keys.settings" }] },

  // Agents
  {
    tab: "ajanlar",
    title: "claude.title",
    rows: [
      { label: "claude.questions", fk: "islandQuestions" },
      { label: "claude.limits", fk: "limits" },
      { label: "claude.eventsTitle", fk: "claude:events" },
    ],
    names: () => ALL_EVENTS.filter((ev) => ev !== "StatusLine").map((label) => ({ label, fk: `ev:${label}` })),
  },
  ...AGENT_PROVIDERS.map((provider): IndexCard => ({ tab: "ajanlar", title: `agents.${provider}`, fk: provider })),
  { tab: "ajanlar", title: "agents.web.title", fk: "chatgpt-web" },
  { tab: "ajanlar", title: "planned.title", fk: "planned" },
  { tab: "ajanlar", title: "agents.here" },
  { tab: "ajanlar", title: "far.title", fk: "far" },
  { tab: "ajanlar", title: "agents.pill.nowhere", fk: "fold:elsewhere" },
  { tab: "ajanlar", title: "plans.title", fk: "fold:plans" },
  { tab: "ajanlar", title: "agents.other.title", rows: [{ label: "agents.other.name", fk: "other-agent:name" }], fk: "fold:other-tool" },
  { tab: "ajanlar", title: "can.title", fk: "fold:can" },
  { tab: "ajanlar", title: "scripts.title", fk: "fold:scripts", rows: [{ label: "scripts.link", fk: "scripts:link", on: ["macos", "linux"] }] },

  // Prompt Studio
  { tab: "prompts", rows: [{ label: "prompts.agent" }] },
  { tab: "prompts", title: "prompts.draft", desc: "prompts.draftHint" },
  { tab: "prompts", title: "prompts.result" },

  // Safety
  { tab: "guvenlik", title: "guv.ceilingTitle", desc: "guv.ceilingDesc" },
  { tab: "guvenlik", title: "guv.brakeTitle", desc: "guv.brakeDesc", rows: [{ label: "guv.brake.auto" }, { label: "guv.brake.never" }] },
  { tab: "guvenlik", title: "phone.title", desc: "phone.desc", rows: [{ label: "phone.after" }, { label: "phone.done" }, { label: "phone.work" }] },
  { tab: "guvenlik", title: "guv.pkgTitle", desc: "guv.pkgDesc" },
  { tab: "guvenlik", title: "guv.holdTitle", rows: [{ label: "guv.guardRow", hint: "guv.guardA11y" }] },
  { tab: "guvenlik", title: "guv.catTitle" },
  { tab: "guvenlik", title: "tester.title", rows: [{ label: "tester.drill", fk: "drill" }] },

  // Rules
  { tab: "kurallar", title: "rules.yours", desc: "rules.cardDesc", rows: [{ label: "rules.templatesTitle" }] },
  { tab: "kurallar", title: "sug.title", desc: "sug.desc" },
  { tab: "kurallar", title: "grants.title", desc: "grants.desc" },
  { tab: "kurallar", title: "proj.title", desc: "proj.trustedText", rows: [{ label: "proj.notes", hint: "proj.notesNone", fk: "projectNotes" }] },
  { tab: "kurallar", title: "reasons.title", desc: "reasons.desc" },

  // History
  { tab: "gecmis", title: "del.title", desc: "del.desc", rows: [{ label: "del.days" }] },
  { tab: "gecmis", title: "past.title", rows: [{ label: "past.search", fk: "pastSearch" }] },
  { tab: "gecmis", rows: [{ label: "hist.range" }] },
  { tab: "gecmis", title: "hist.daily" },
  {
    tab: "gecmis",
    title: "hist.riskMix",
    rows: [{ label: "hist.ranks", fk: "fold:ranks" }, { label: "hist.projects" }, { label: "hist.topFindings" }, { label: "hist.tools" }],
  },
  { tab: "gecmis", title: "hist.entries", rows: [{ label: "hist.exportCsv", hint: "hist.exportCsvTitle", fk: "hist-export:csv" }] },
  {
    tab: "gecmis",
    title: "hist.kept",
    rows: [{ label: "hist.keep" }, { label: "hist.recap" }, { label: "hist.clear", fk: "hist:clear" }],
  },

  // About
  { tab: "hakkinda", title: "about.update", rows: [{ label: "about.updateCheck" }, { label: "about.updateNotify" }] },
  {
    tab: "hakkinda",
    title: "about.help",
    rows: [
      { label: "about.help.guide" },
      { label: "about.reopenWizard" },
      { label: "about.help.news" },
      { label: "about.help.issue" },
      { label: "about.help.privacy" },
      { label: "about.help.site" },
      { label: "about.help.source" },
      { label: "about.help.remove" },
    ],
  },
  {
    tab: "hakkinda",
    title: "about.files",
    rows: [
      { label: "about.export" },
      { label: "about.import" },
      { label: "about.reset" },
      { label: "about.settingsFile" },
      { label: "about.log" },
      { label: "about.data" },
    ],
  },
  { tab: "hakkinda", title: "about.license", rows: [{ label: "about.notices" }] },
];

// ── Matching ──────────────────────────────────────────────────────────────────

/** Letters with a stroke or a ligature, which Unicode does not take apart into a letter and an accent. */
const PLAIN: Record<string, string> = { ł: "l", đ: "d", ß: "ss", ø: "o", æ: "ae", œ: "oe" };

/**
 * Lower case for matching, in any language: İ, I and ı all become i (so a
 * Turkish and an English spelling of the same word meet), and accents go
 * (ü → u, ş → s, é → e, đ → d), as many people type without them.
 */
export function fold(text: string): string {
  return text
    .replace(/[İIı]/g, "i")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[łđßøæœ]/g, (c) => PLAIN[c]);
}

/** The words of a query, folded; punctuation only separates them. */
export function queryWords(query: string): string[] {
  return fold(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** A tab as the shell names it now (its title and subtitle in the current language). */
export interface TabText {
  id: TabId;
  title: string;
  subtitle: string;
}

type HitKind = "tab" | "card" | "row";

export interface Hit {
  kind: HitKind;
  tab: TabId;
  /** The tab's title, as shown. */
  tabTitle: string;
  /** The card's title as shown, for card and row hits: what the jump looks for. */
  card?: string;
  /** The row's label as shown, for row hits. */
  row?: string;
  /** The control to go to (`data-fk`), where it isn't simply the row's. */
  fk?: string;
  /** Lower is better. */
  score: number;
}

/** At most this many results. */
export const MAX_HITS = 30;

/** Whether every one of `words` begins a word of `text`; what isn't written with spaces is looked for anywhere. */
const begins = (text: string, words: readonly string[]) => words.every((w) => beginsOne(text, w));

function beginsOne(text: string, word: string): boolean {
  if (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(word)) return text.includes(word);
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    if (at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1])) return true;
  }
  return false;
}

/** The query is one of the `WORDS`, whole: "kapat" means Nobi, though "Adayı aç/kapat" has the word too. */
const MEANT = 0.5;

/** Results that match only in the middle of a word are shown where there are no others: "dil" is no "şimdilik". */
const MIDDLE = 5;

/**
 * How well `words` match a place, best first: its name begins with the query (0), or the
 * query is another word for it (`MEANT`); its name has every word (1); another word for it
 * does (2); its extra text, a hint or a description,
 * helps (3); so does what surrounds it (4: `context`, the card and the tab), but even then
 * one word must stand in the name or its extra text, so a card's rows are not all listed
 * because the card's title matched. The same three once more for pieces of words
 * (`MIDDLE` and up). Null when they don't match.
 */
function rank(name: string, extra: string, others: string, context: string, words: readonly string[], phrase: string): number | null {
  if (name.startsWith(phrase)) return 0;
  if (others && others.split(";").includes(phrase)) return MEANT;
  if (begins(name, words)) return 1;
  if (others && others.split(";").some((other) => begins(other, words))) return 2;
  const own = `${name} ${extra}`;
  if (begins(own, words)) return 3;
  if (words.some((w) => beginsOne(own, w)) && begins(`${own} ${context}`, words)) return 4;
  const has = (text: string) => words.every((w) => text.includes(w));
  if (has(name)) return MIDDLE;
  if (has(own)) return MIDDLE + 1;
  if (words.some((w) => own.includes(w)) && has(`${own} ${context}`)) return MIDDLE + 2;
  return null;
}

/** Among results that match equally well: a tab, then a card, then a row; a name to choose comes last. */
const KIND_ORDER: Record<HitKind, number> = { tab: 0, card: 1, row: 2 };
const NAME_ORDER = 3;
/** The risk categories come after everything that has another word for what was typed. */
const EXTRA_ORDER = 15;

/** Other words for a place, folded: a phrase each, with ";" between them. */
const otherWords = (words: string | undefined) => (words ?? "").split(";").map((other) => queryWords(other).join(" ")).join(";");

/** Names that are known only while Nobi runs, on the card they stand on: the risk categories. */
export type Extra = Partial<Record<MsgKey, readonly Named[]>>;

/**
 * The tabs, cards and rows that match `query`: every word must stand in what the result
 * shows, in another word for it, or in what surrounds it. The best matches come first, a
 * tab before a card before a row among equals; at most MAX_HITS.
 */
export function searchSettings(query: string, tabs: readonly TabText[], index: readonly IndexCard[] = SEARCH_INDEX, more: Extra = {}): Hit[] {
  const words = queryWords(query);
  if (!words.length) return [];
  const phrase = words.join(" ");
  const hits: Hit[] = [];
  const tabTitle = new Map(tabs.map((x) => [x.id, x.title]));

  for (const tab of tabs) {
    const score = rank(fold(tab.title), fold(tab.subtitle), "", "", words, phrase);
    if (score != null) hits.push({ kind: "tab", tab: tab.id, tabTitle: tab.title, score: score * 10 + KIND_ORDER.tab });
  }
  for (const c of index) {
    const where = tabTitle.get(c.tab);
    if (where == null || (c.on && !c.on.includes(getPlatform()))) continue;
    const title = c.title && t(c.title);
    const titleF = title ? fold(title) : "";
    const score = c.title ? rank(titleF, c.desc ? fold(t(c.desc)) : "", otherWords(WORDS[c.title]), fold(where), words, phrase) : null;
    if (score != null) hits.push({ kind: "card", tab: c.tab, tabTitle: where, card: title, score: score * 10 + KIND_ORDER.card, ...(c.fk ? { fk: c.fk } : {}) });
    const addRow = (label: string, hint: string, others: string | undefined, fk: string | undefined, order: number) => {
      const rowScore = rank(fold(label), fold(hint), otherWords(others), `${titleF} ${fold(where)}`, words, phrase);
      if (rowScore != null) {
        hits.push({ kind: "row", tab: c.tab, tabTitle: where, card: title, row: label, score: rowScore * 10 + order, ...(fk ? { fk } : {}) });
      }
    };
    for (const r of c.rows ?? []) {
      if ((r.on && !r.on.includes(getPlatform())) || (r.notWayland && isWayland())) continue;
      addRow(t(r.label), r.hint ? t(r.hint) : "", WORDS[r.label], r.fk, KIND_ORDER.row);
    }
    for (const { label, fk, words: others } of c.names?.() ?? []) addRow(label, "", others, fk, NAME_ORDER);
    for (const { label, fk, words: others } of (c.title && more[c.title]) || []) addRow(label, "", others, fk, EXTRA_ORDER);
  }
  // A stable sort keeps the window's own order among equals.
  hits.sort((a, b) => a.score - b.score);
  const whole = hits.filter((hit) => hit.score < MIDDLE * 10);
  return (whole.length ? whole : hits).slice(0, MAX_HITS);
}
