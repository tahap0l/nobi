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
import { mascotName } from "../ui/labels";
import { t, type MsgKey } from "./i18n";
import type { TabId } from "./nav";

/** A row on a card: its label and the hint under it. */
interface IndexRow {
  label: MsgKey;
  hint?: MsgKey;
}

/** A card on a tab: its title (the jump target), its description, its rows. */
export interface IndexCard {
  tab: TabId;
  title: MsgKey;
  desc?: MsgKey;
  rows?: readonly IndexRow[];
  /** What can be chosen on it and has a name of its own: the mascots. */
  names?: () => readonly string[];
}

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
    rows: [{ label: "genel.mascots.animals" }, { label: "genel.mascots.others" }],
    names: () => (Object.keys(MASCOT_THEMES) as MascotTheme[]).map(mascotName),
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
  {
    tab: "ada",
    title: "genel.widgets.title",
    rows: [
      { label: "ada.pages", hint: "ada.pagesHint" },
      { label: "genel.widgets.media", hint: "genel.widgets.mediaHint" },
      { label: "genel.widgets.weather", hint: "genel.widgets.weatherHint" },
      { label: "ada.units", hint: "ada.unitsHint" },
      { label: "genel.widgets.focus", hint: "genel.widgets.focusHint" },
      { label: "ada.focusHush", hint: "ada.focusHushHint" },
    ],
  },
  {
    tab: "ada",
    title: "genel.assistant.title",
    desc: "ada.assistantDesc",
    rows: [
      { label: "ada.assistantTo", hint: "ada.assistantToHint" },
      { label: "genel.assistant.apps", hint: "genel.assistant.appsHint" },
    ],
  },
  { tab: "ada", title: "genel.sessions", rows: [{ label: "genel.stale", hint: "genel.staleHint" }] },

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
  { tab: "claude", title: "claude.eventsTitle", desc: "claude.eventsDesc" },
  { tab: "claude", title: "claude.interactive", rows: [{ label: "claude.questions", hint: "claude.questionsHint" }] },

  // ChatGPT (the desktop app's Work and Codex sessions, and ChatGPT Web)
  { tab: "chatgpt", title: "agents.codex", desc: "agents.codexDesc" },
  { tab: "chatgpt", title: "agents.web.title", desc: "agents.web.desc" },

  // Cursor, the other agents, and any other tool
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
  { tab: "guvenlik", title: "guv.brakeTitle", desc: "guv.brakeDesc" },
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
      { label: "hist.clear", hint: "hist.clearHint" },
    ],
  },
  { tab: "gecmis", title: "hist.daily" },
  { tab: "gecmis", title: "hist.riskMix" },
  { tab: "gecmis", title: "hist.projects" },
  { tab: "gecmis", title: "hist.topFindings" },
  { tab: "gecmis", title: "hist.tools" },
  { tab: "gecmis", title: "hist.entries", desc: "hist.entriesDesc" },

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
  /** Lower is better. */
  score: number;
}

/** At most this many results. */
export const MAX_HITS = 30;

const has = (haystack: string, words: readonly string[]) => words.every((w) => haystack.includes(w));
const any = (haystack: string, words: readonly string[]) => words.some((w) => haystack.includes(w));

/**
 * How well `words` match a name: 0 when the name starts with the query, 1 when
 * it holds every word, 2 when its extra text (a hint, a description) does, 3
 * when they match only together with what surrounds it (`context`: the card
 * and the tab) — but even then one word must hit the name or its extra text,
 * so a card's rows are not all listed because the card's title matched — and
 * null when they don't match.
 */
function rank(name: string, extra: string, context: string, words: readonly string[], phrase: string): number | null {
  if (name.startsWith(phrase)) return 0;
  if (has(name, words)) return 1;
  if (has(`${name} ${extra}`, words)) return 2;
  if (any(`${name} ${extra}`, words) && has(`${name} ${extra} ${context}`, words)) return 3;
  return null;
}

/** Among results that match equally well: a tab, then a card, then a row; a name to choose comes last. */
const KIND_ORDER: Record<HitKind, number> = { tab: 0, card: 1, row: 2 };
const NAME_ORDER = 3;

/**
 * The tabs, cards and rows that match `query`: every word must appear (as a
 * piece of a word) in what the result shows or what surrounds it. The best
 * matches come first (a name that starts with the query, then one that holds
 * every word…), a tab before a card before a row among equals; at most MAX_HITS.
 */
export function searchSettings(query: string, tabs: readonly TabText[], index: readonly IndexCard[] = SEARCH_INDEX): Hit[] {
  const words = queryWords(query);
  if (!words.length) return [];
  const phrase = words.join(" ");
  const hits: Hit[] = [];
  const tabTitle = new Map(tabs.map((x) => [x.id, x.title]));

  for (const tab of tabs) {
    const score = rank(fold(tab.title), fold(tab.subtitle), "", words, phrase);
    if (score != null) hits.push({ kind: "tab", tab: tab.id, tabTitle: tab.title, score: score * 10 + KIND_ORDER.tab });
  }
  for (const c of index) {
    const where = tabTitle.get(c.tab);
    if (where == null) continue;
    const title = t(c.title);
    const titleF = fold(title);
    const score = rank(titleF, c.desc ? fold(t(c.desc)) : "", fold(where), words, phrase);
    if (score != null) hits.push({ kind: "card", tab: c.tab, tabTitle: where, card: title, score: score * 10 + KIND_ORDER.card });
    const addRow = (label: string, hint: string, order: number) => {
      const rowScore = rank(fold(label), fold(hint), `${titleF} ${fold(where)}`, words, phrase);
      if (rowScore != null) {
        hits.push({ kind: "row", tab: c.tab, tabTitle: where, card: title, row: label, score: rowScore * 10 + order });
      }
    };
    for (const r of c.rows ?? []) addRow(t(r.label), r.hint ? t(r.hint) : "", KIND_ORDER.row);
    for (const name of c.names?.() ?? []) addRow(name, "", NAME_ORDER);
  }
  // A stable sort keeps the window's own order among equals.
  return hits.sort((a, b) => a.score - b.score).slice(0, MAX_HITS);
}
