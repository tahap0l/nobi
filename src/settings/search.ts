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
import { OUTFITS } from "../core/outfit";
import { ALL_EVENTS } from "../core/settings-model";
import { mascotName } from "../ui/labels";
import { t, type MsgKey } from "./i18n";
import type { TabId } from "./nav";

/** A row on a card: its label and the hint under it. */
interface IndexRow {
  label: MsgKey;
  hint?: MsgKey;
  /** The control that takes the keyboard (`data-fk`), where that isn't the row's first. */
  fk?: string | (() => string);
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
  /** None: its title says how things stand, and its rows are found without it. */
  title?: MsgKey;
  desc?: MsgKey;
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
  "genel.tone": "theme; dark mode; dark; light; night mode; light mode; tema; karanlık mod; koyu; açık tema; gece modu; koyu tema",
  "genel.autostart": "start at login; startup; autostart; launch; başlangıçta aç; otomatik başlat; windows ile başlat",
  "genel.mascotTheme": "mascot; owl; pet; color; colour; maskot; baykuş; renk",
  "genel.buddy.hide": "hide mascot; maskotu gizle",
  "genel.buddy.show": "turn off mascot; maskotu kapat",
  "genel.buddy.size": "size; boyut; büyüt",
  "genel.buddy.roam": "animation; reduce motion; animasyon",
  "speech.title": "speak; konuşsun",
  "genel.screen": "screen; monitor; ekran; monitör",
  "genel.position": "position; corner; konum; sağ",
  "genel.edge": "taskbar; üst",
  "ada.pages": "agenda; ajanda",
  "cal.title": "calendar; meeting; event; ics; ical; google calendar; outlook; icloud; takvim; toplantı; etkinlik",
  "genel.widgets.media": "music; spotify; müzik",
  "genel.widgets.weather": "weather; city; hava; hava durumu; şehir",
  "genel.widgets.focus": "pomodoro; focus; timer; odak",
  "asst.mascot": "assistant; ask; chat; asistan; sor; sohbet",
  "asst.mind": "claude; codex; ollama; chatgpt; ai; yapay zekâ; model",
  "asst.search": "google; duckduckgo; search engine; arama motoru",
  "genel.stale": "session; oturum",
  "listen.on": "microphone; mic; voice; dictation; mikrofon; sesli; dikte",
  "claude.connection": "claude; connect; hooks; bağla; hook",
  "agents.codex": "codex",
  "agents.cursor": "cursor",
  "agents.gemini": "gemini",
  "agents.qwen": "qwen",
  "agents.copilot": "copilot",
  "agents.antigravity": "antigravity",
  "agents.amp": "amp",
  "agents.opencode": "opencode",
  "prompts.key": "api key; api anahtarı",
  "prompts.provider": "openai; ollama; model",
  "guv.brakeTitle": "brake; auto mode; fren",
  "guv.brake.never": "bypass; yolo",
  "guv.ceilingTitle": "permission; auto approve; auto-approve; allow; izin; onay; otomatik onay; otomatik izin",
  "guv.holdTitle": "hold; timeout; basılı tut",
  "guv.guardRow": "click guard; tıklama koruması",
  "phone.title": "phone; telegram; remote; telefon; uzak",
  "tester.title": "risk",
  "rules.title": "rules; whitelist; allowlist; block; kural; beyaz liste; engelle; yasakla",
  "proj.title": "trusted; trust; project; güvenilen klasör; proje",
  "reasons.title": "deny reason; message; ret gerekçesi; mesaj",
  "del.title": "undo; deleted files; trash; restore; geri al; silinen dosya; çöp kutusu",
  "hist.keep": "history; log; logs; audit; geçmiş; günlük",
  "hist.recap": "weekly recap; haftalık özet",
  "hist.clear": "clear history; geçmişi temizle",
  "hist.exportCsv": "export; csv; dışa aktar; excel",
  "quiet.dnd": "do not disturb; dnd; silent; quiet; sessiz; rahatsız etme",
  "quiet.fullscreen": "full screen; tam ekran",
  "sounds.title": "sound; mute; ses; sesi kapat; sustur",
  "toasts.title": "notifications; turn off notifications; bildirim; bildirimleri kapat",
  "hk.cardTitle": "shortcut; hotkey; keyboard; kısayol; tuş; klavye",
  "about.privacy": "privacy; telemetry; network; internet; proxy; gizlilik; telemetri",
  "about.update": "update; version; güncelleme; güncelle; sürüm",
  "about.reopenWizard": "wizard; setup; sihirbaz; kurulum",
  "about.help.issue": "bug; report; contact; feedback; hata bildir; sorun; iletişim",
  "about.help.guide": "help; manual; yardım; kılavuz",
  "about.backup": "backup; yedek; yedekle",
  "about.reset": "reset; factory; sıfırla; fabrika ayarları",
  "about.license": "license; lisans",
  "about.help.remove": "uninstall; remove nobi; delete nobi; kaldır; nobi'yi kaldır; sil",
};

const SOUND_ROWS: readonly IndexRow[] = (
  ["approval", "danger", "finish", "error", "focus", "reminder", "hoot", "allow", "deny", "peek", "open", "close", "blip", "tick", "poke", "dizzy"] as const
).map((n) => ({ label: `snd.${n}`, hint: `snd.${n}Desc` }) as IndexRow);

const HOTKEY_ROWS: readonly IndexRow[] = (["toggle", "assistant", "deny", "allow", "stop", "dnd", "mascot", "listen"] as const).map(
  (n) => ({ label: `hk.${n}`, hint: `hk.${n}Desc` }) as IndexRow,
);

const TOAST_ROWS: readonly IndexRow[] = (["approval", "finished", "error", "waiting"] as const).map(
  (n) => ({ label: `toastEv.${n}`, hint: `toastEv.${n}Desc` }) as IndexRow,
);

export const SEARCH_INDEX: readonly IndexCard[] = [
  // General
  { tab: "genel", rows: [{ label: "now.pause", fk: () => `now:${t("now.pause")}` }, { label: "now.island", fk: () => `now:${t("now.island")}` }] },
  {
    tab: "genel",
    title: "genel.appearance",
    rows: [
      { label: "genel.langTitle", hint: "genel.langDesc" },
      { label: "genel.tone", hint: "genel.toneHint" },
    ],
  },
  { tab: "genel", title: "genel.startup", rows: [{ label: "genel.autostart", hint: "genel.autostartHint" }] },

  // Mascot
  {
    tab: "maskot",
    title: "genel.mascotTheme",
    desc: "genel.mascotThemeHint",
    rows: [{ label: "genel.mascots.animals" }, { label: "genel.mascots.others" }, { label: "outfit.title" }],
    names: () => [
      ...(Object.keys(MASCOT_THEMES) as MascotTheme[]).map((theme) => ({ label: mascotName(theme) })),
      ...OUTFITS.map((outfit) => ({ label: t(`outfit.${outfit}`) })),
    ],
  },
  {
    tab: "maskot",
    title: "genel.buddy.title",
    desc: "genel.buddy.desc",
    rows: [
      { label: "genel.buddy.show", hint: "genel.buddy.showHint" },
      { label: "genel.buddy.when", hint: "genel.buddy.whenHint" },
      { label: "genel.buddy.hide", hint: "genel.buddy.hideHint" },
      { label: "genel.buddy.edge", hint: "genel.buddy.edgeHint" },
      { label: "genel.buddy.size", hint: "genel.buddy.sizeHint" },
      { label: "genel.buddy.roam", hint: "genel.buddy.roamHint" },
      { label: "genel.buddy.reset", hint: "genel.buddy.resetHint" },
    ],
  },
  {
    tab: "maskot",
    title: "maskot.voice",
    desc: "maskot.voiceDesc",
    rows: [
      { label: "sounds.mascot", hint: "sounds.mascotHint" },
      { label: "speech.title", hint: "speech.hint" },
      { label: "speech.voice" },
    ],
  },
  { tab: "maskot", title: "maskot.onIsland", rows: [{ label: "genel.islandMascot", hint: "genel.islandMascotHint" }] },

  // The island
  {
    tab: "ada",
    title: "ada.place",
    desc: "genel.islandDesc",
    rows: [
      { label: "genel.screen", hint: "genel.screenHint" },
      { label: "genel.position", hint: "genel.positionHint" },
      { label: "genel.edge", hint: "genel.edgeHint" },
      { label: "ada.size", hint: "ada.sizeHint" },
    ],
  },
  {
    tab: "ada",
    title: "ada.behaviour",
    rows: [
      { label: "ada.idle", hint: "ada.idleHint" },
      { label: "ada.hover", hint: "ada.hoverHint" },
      { label: "genel.autoClose", hint: "genel.autoCloseHint" },
      { label: "genel.expandOnFinish", hint: "genel.expandOnFinishHint" },
      { label: "genel.editTicker", hint: "genel.editTickerHint" },
    ],
  },
  { tab: "ada", title: "genel.sessions", rows: [{ label: "genel.stale", hint: "genel.staleHint" }] },

  // The cards
  { tab: "kartlar", title: "genel.widgets.title", rows: [{ label: "ada.pages", hint: "ada.pagesHint" }] },
  { tab: "kartlar", title: "cal.title", rows: [{ label: "cal.address", fk: "cal:address" }] },
  { tab: "kartlar", title: "cards.media", rows: [{ label: "genel.widgets.media", hint: "genel.widgets.mediaHint" }] },
  {
    tab: "kartlar",
    title: "cards.weather",
    rows: [
      { label: "genel.widgets.weather", hint: "genel.widgets.weatherHint", fk: "islandWeatherCity" },
      { label: "ada.units", hint: "ada.unitsHint" },
    ],
  },
  {
    tab: "kartlar",
    title: "cards.focus",
    rows: [
      { label: "genel.widgets.focus", hint: "genel.widgets.focusHint" },
      { label: "ada.focusHush", hint: "ada.focusHushHint" },
    ],
  },

  // The assistant
  {
    tab: "asistan",
    title: "gpt.title",
    desc: "gpt.desc",
    rows: [{ label: "gpt.model", hint: "gpt.modelHint" }, { label: "gpt.usage", hint: "gpt.usageHint" }],
  },
  {
    tab: "asistan",
    title: "asst.mascot",
    desc: "asst.mascotDesc",
    rows: [
      { label: "asst.click", hint: "asst.clickHint" },
      { label: "asst.mind", hint: "asst.mindHint" },
      { label: "asst.thought", hint: "asst.thoughtHint" },
      { label: "asst.search", hint: "asst.searchHint" },
      { label: "asst.models", hint: "asst.modelsHint" },
    ],
  },
  {
    tab: "asistan",
    title: "asst.box",
    desc: "ada.assistantDesc",
    rows: [
      { label: "ada.assistantTo", hint: "ada.assistantToHint" },
      { label: "genel.assistant.apps", hint: "genel.assistant.appsHint" },
    ],
  },

  // Voice commands
  {
    tab: "sesli",
    title: "listen.card",
    desc: "listen.cardDesc",
    rows: [
      { label: "listen.on", hint: "listen.onHint" },
      { label: "listen.key", hint: "listen.keyHint" },
      { label: "listen.lang" },
      { label: "listen.forget" },
    ],
  },
  { tab: "sesli", title: "listen.say", desc: "listen.sayDesc" },

  // Claude Code
  { tab: "claude", title: "claude.connection", desc: "claude.connectionDesc" },
  { tab: "claude", title: "claude.eventsTitle", desc: "claude.eventsDesc", names: () => ALL_EVENTS.map((label) => ({ label, fk: `ev:${label}`, words: label === "StatusLine" ? "limit; usage; status line; durum satırı" : undefined })) },
  { tab: "claude", title: "claude.interactive", rows: [{ label: "claude.questions", hint: "claude.questionsHint" }] },

  // ChatGPT (the desktop app's Work and Codex sessions, and ChatGPT Web)
  { tab: "chatgpt", title: "agents.codex", desc: "agents.codexDesc" },
  { tab: "chatgpt", title: "agents.web.title", desc: "agents.web.desc" },

  // Cursor, the other agents, and any other tool
  { tab: "ajanlar", title: "agents.codexCard", desc: "agents.codexHere" },
  { tab: "ajanlar", title: "agents.cursor", desc: "agents.intro" },
  { tab: "ajanlar", title: "agents.gemini", desc: "agents.geminiDesc" },
  { tab: "ajanlar", title: "agents.qwen", desc: "agents.qwenDesc" },
  { tab: "ajanlar", title: "agents.copilot", desc: "agents.copilotDesc" },
  { tab: "ajanlar", title: "agents.antigravity", desc: "agents.antigravityDesc" },
  { tab: "ajanlar", title: "agents.amp", desc: "agents.ampDesc" },
  { tab: "ajanlar", title: "agents.opencode", desc: "agents.opencodeDesc" },
  { tab: "ajanlar", title: "agents.other.title", desc: "agents.other.desc" },

  // Prompt Studio
  {
    tab: "prompts",
    title: "prompts.setupTitle",
    rows: [{ label: "prompts.agent" }, { label: "prompts.provider" }, { label: "prompts.model" }, { label: "prompts.key" }],
  },
  { tab: "prompts", title: "prompts.draft", desc: "prompts.draftHint" },
  { tab: "prompts", title: "prompts.result" },
  { tab: "prompts", title: "prompts.privacyTitle" },

  // Safety
  { tab: "guvenlik", title: "guv.brakeTitle", desc: "guv.brakeDesc", rows: [{ label: "guv.brake.auto", hint: "guv.brake.autoHint" }, { label: "guv.brake.never", hint: "guv.brake.neverHint" }] },
  { tab: "guvenlik", title: "guv.ceilingTitle", desc: "guv.ceilingDesc" },
  {
    tab: "guvenlik",
    title: "guv.holdTitle",
    desc: "guv.holdDesc",
    rows: [{ label: "guv.holdHigh" }, { label: "guv.holdCritical" }],
  },
  {
    tab: "guvenlik",
    title: "guv.guardTitle",
    desc: "guv.guardDesc",
    rows: [{ label: "guv.guardRow", hint: "guv.guardRowHint" }],
  },
  {
    tab: "guvenlik",
    title: "guv.pkgTitle",
    desc: "guv.pkgDesc",
    rows: [{ label: "guv.pkgRow", hint: "guv.pkgRowHint" }],
  },
  {
    tab: "guvenlik",
    title: "phone.title",
    desc: "phone.desc",
    rows: [{ label: "phone.on", hint: "phone.onHint" }, { label: "phone.after", hint: "phone.afterHint" }],
  },
  { tab: "guvenlik", title: "guv.catTitle", desc: "guv.catDesc" },
  { tab: "guvenlik", title: "tester.title", desc: "tester.desc" },

  // Rules
  { tab: "kurallar", title: "rules.title", desc: "rules.cardDesc", rows: [{ label: "rules.templatesTitle" }] },
  { tab: "kurallar", title: "sug.title", desc: "sug.desc" },
  { tab: "kurallar", title: "grants.title", desc: "grants.desc" },
  { tab: "kurallar", title: "proj.title", desc: "proj.desc" },
  { tab: "kurallar", title: "reasons.title", desc: "reasons.desc" },

  // History
  {
    tab: "gecmis",
    title: "del.title",
    desc: "del.desc",
    rows: [{ label: "del.days", hint: "del.daysHint" }],
  },
  {
    tab: "gecmis",
    title: "hist.recording",
    desc: "hist.recordingDesc",
    rows: [
      { label: "hist.keep" },
      { label: "hist.recap", hint: "hist.recapHint" },
      { label: "hist.maxSize", hint: "hist.maxSizeHint" },
      { label: "hist.range", hint: "hist.rangeNote" },
      { label: "hist.clear", hint: "hist.clearHint", fk: "hist:clear" },
    ],
  },
  { tab: "gecmis", title: "hist.daily" },
  { tab: "gecmis", title: "hist.riskMix" },
  { tab: "gecmis", title: "hist.projects" },
  { tab: "gecmis", title: "hist.topFindings" },
  { tab: "gecmis", title: "hist.tools" },
  { tab: "gecmis", title: "hist.entries", desc: "hist.entriesDesc", rows: [{ label: "hist.exportCsv", hint: "hist.exportCsvTitle", fk: "hist-export:csv" }] },

  // Notifications
  {
    tab: "bildirimler",
    title: "quiet.title",
    desc: "quiet.desc",
    rows: [
      { label: "quiet.dnd", hint: "quiet.dndOffHint" },
      { label: "quiet.hours", hint: "quiet.hoursHint" },
      { label: "quiet.seen", hint: "quiet.seenHint" },
      { label: "quiet.fullscreen", hint: "quiet.fullscreenHint" },
    ],
  },
  { tab: "bildirimler", title: "sounds.title", desc: "sounds.desc", rows: [{ label: "sounds.volume" }, { label: "sounds.voiceRow" }, ...SOUND_ROWS, { label: "sounds.own", hint: "sounds.ownHint" }] },
  {
    tab: "bildirimler",
    title: "toasts.title",
    desc: "toasts.desc",
    rows: [...TOAST_ROWS, { label: "toasts.onlyHidden", hint: "toasts.onlyHiddenHint" }],
  },

  // Shortcuts
  { tab: "kisayollar", title: "hk.cardTitle", desc: "hk.desc", rows: HOTKEY_ROWS },
  { tab: "kisayollar", title: "keys.title", desc: "keys.desc" },

  // About
  {
    tab: "hakkinda",
    title: "about.privacy",
    rows: [
      { label: "about.net.ask", hint: "about.net.ask.what" },
      { label: "about.net.update", hint: "about.net.update.what" },
      { label: "about.net.weather", hint: "about.net.weather.what" },
      { label: "about.net.package", hint: "about.net.package.what" },
      { label: "about.net.phone", hint: "about.net.phone.what" },
      { label: "about.noTelemetry", hint: "about.noTelemetryText" },
      { label: "about.noSecrets", hint: "about.noSecretsText" },
    ],
  },
  { tab: "hakkinda", title: "about.update", desc: "about.updateDesc", rows: [{ label: "about.updateCheck" }, { label: "about.updateNotify", hint: "about.updateNotifyHint" }] },
  { tab: "hakkinda", title: "about.setup", desc: "about.setupDesc", rows: [{ label: "about.reopenWizard" }] },
  {
    tab: "hakkinda",
    title: "about.help",
    desc: "about.helpDesc",
    rows: [
      { label: "about.help.guide" },
      { label: "about.help.news" },
      { label: "about.help.issue" },
      { label: "about.help.site" },
      { label: "about.help.source" },
      { label: "about.help.remove" },
    ],
  },
  {
    tab: "hakkinda",
    title: "about.files",
    desc: "about.filesDesc",
    rows: [{ label: "about.log" }, { label: "about.data" }, { label: "about.settingsFile" }],
  },
  {
    tab: "hakkinda",
    title: "about.backup",
    desc: "about.backupDesc",
    rows: [{ label: "about.export" }, { label: "about.import" }, { label: "about.reset" }],
  },
  { tab: "hakkinda", title: "about.license", desc: "about.noticesDesc", rows: [{ label: "about.notices" }] },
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

/** Results that match only in the middle of a word are shown where there are no others: "dil" is no "şimdilik". */
const MIDDLE = 5;

/**
 * How well `words` match a place, best first: its name begins with the query (0) or has
 * every word (1); another word for it does (2); its extra text, a hint or a description,
 * helps (3); so does what surrounds it (4: `context`, the card and the tab), but even then
 * one word must stand in the name or its extra text, so a card's rows are not all listed
 * because the card's title matched. The same three once more for pieces of words
 * (`MIDDLE` and up). Null when they don't match.
 */
function rank(name: string, extra: string, others: string, context: string, words: readonly string[], phrase: string): number | null {
  if (name.startsWith(phrase)) return 0;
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
    if (where == null) continue;
    const title = c.title && t(c.title);
    const titleF = title ? fold(title) : "";
    const score = c.title ? rank(titleF, c.desc ? fold(t(c.desc)) : "", otherWords(WORDS[c.title]), fold(where), words, phrase) : null;
    if (score != null) hits.push({ kind: "card", tab: c.tab, tabTitle: where, card: title, score: score * 10 + KIND_ORDER.card });
    const addRow = (label: string, hint: string, others: string | undefined, fk: string | undefined, order: number) => {
      const rowScore = rank(fold(label), fold(hint), otherWords(others), `${titleF} ${fold(where)}`, words, phrase);
      if (rowScore != null) {
        hits.push({ kind: "row", tab: c.tab, tabTitle: where, card: title, row: label, score: rowScore * 10 + order, ...(fk ? { fk } : {}) });
      }
    };
    for (const r of c.rows ?? []) {
      addRow(t(r.label), r.hint ? t(r.hint) : "", WORDS[r.label], typeof r.fk === "function" ? r.fk() : r.fk, KIND_ORDER.row);
    }
    for (const { label, fk, words: others } of c.names?.() ?? []) addRow(label, "", others, fk, NAME_ORDER);
    for (const { label, fk, words: others } of (c.title && more[c.title]) || []) addRow(label, "", others, fk, EXTRA_ORDER);
  }
  // A stable sort keeps the window's own order among equals.
  hits.sort((a, b) => a.score - b.score);
  const whole = hits.filter((hit) => hit.score < MIDDLE * 10);
  return (whole.length ? whole : hits).slice(0, MAX_HITS);
}
