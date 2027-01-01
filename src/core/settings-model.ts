// Preferences, mirroring src-tauri/src/settings.rs (camelCase). Rust sanitises
// whatever it is sent and hands back what it kept.

import type { LangPref } from "../i18n/core";
import type { PlanSource } from "./plans";

export type RuleMode = "contains" | "prefix" | "exact" | "glob" | "regex";
export type RuleAction = "allow" | "deny" | "ask" | "low" | "medium" | "high" | "critical";

export interface UserRule {
  id: string;
  enabled: boolean;
  name: string;
  /** "*", a tool name, a comma list, or a prefix ending in "*" (mcp__github__*). */
  tool: string;
  pattern: string;
  mode: RuleMode;
  /** Empty for every project, otherwise a folder the session must be inside. */
  project: string;
  action: RuleAction;
  /** What Claude is told when this rule denies. */
  message: string;
}

export interface ProjectPolicy {
  path: string;
  mode: "trusted" | "normal" | "strict";
  note: string;
}

/** A tool the user added on the page Agents: what it is called on the island, and the settings file with its hooks. */
export interface OtherAgent {
  name: string;
  file: string;
}
/** How many of them there can be (settings.rs OTHER_AGENTS). */
export const OTHER_AGENTS = 12;

export interface Hotkeys {
  toggle: string;
  deny: string;
  /** LOW risk only (keystrokes can be synthesised), off by default. */
  allow: string;
  dnd: string;
  /** Open the assistant. */
  assistant: string;
  /** The same with a picture of the screen. */
  look: string;
  /** Begin a talk with the mascot out loud, or end it. */
  talk: string;
  /** Speak instead of typing, for as long as it is held. */
  dictate: string;
  /** Stop every agent that is working. */
  stop: string;
  /** Send the desktop mascot away, or call it back. */
  mascot: string;
  /** Open the assistant to start an agent. */
  launch: string;
}

/** The days what a command deleted may be kept for (settings.rs UNDO_DAYS); 0 is not at all. */
export const UNDO_DAYS = [0, 1, 7, 30] as const;

/** After how many seconds of silence a talk with the mascot may end (settings.rs TALK_SILENCE). */
export const TALK_SILENCE = [30, 60, 180, 300] as const;

/** The news that can be said in words (settings.rs SPEAK_NEWS); the first four were always said. */
export const SPEAK_NEWS = ["request", "question", "done", "failed", "timer", "meeting", "morning"] as const;
export type SpeakNews = (typeof SPEAK_NEWS)[number];
/** How fast it is said, as a factor of the voice's own pace (settings.rs SPEAK_RATE). */
export const SPEAK_RATE = { min: 0.5, max: 2 } as const;
/** How it sounds: as high and as fast as the mascot is, or as the voice is (settings.rs SPEAK_TONES). */
export const SPEAK_TONES = ["mascot", "plain"] as const;
/** Who listens when somebody speaks instead of typing (settings.rs DICTATE_BY). */
export const DICTATE_BY = ["system", "openai"] as const;

/** A microphone or a speaker the user has chosen: by the web view's id for it, and by its name for the day that id has changed. Both empty: the system's own. */
export interface AudioDevice {
  id: string;
  name: string;
}

/** Where the brake may stand, strictest first (settings.rs BRAKE). */
export const BRAKE = ["high", "critical", "off"] as const;
export type Brake = (typeof BRAKE)[number];

/** How far the desktop mascot may go on its own (stroll.rs ROAM). */
export const BUDDY_ROAM = ["still", "near", "far"] as const;
/** Whether it moves: unless the system asks for less movement, or whatever that asks (hold.rs MOTION). */
export const BUDDY_MOTION = ["auto", "on"] as const;
export const MASCOT_SHAPE = ["round", "flat"] as const;
/** Who answers when an AI is asked: whoever is there, one of them, or nobody (mind.rs). */
export const MINDS = ["auto", "chatgpt", "claude", "codex", "openai", "anthropic", "gemini", "openrouter", "own", "ollama", "off"] as const;
export const MIND_THOUGHTS = ["quick", "balanced", "thorough"] as const;
export const SEARCHES = ["google", "duckduckgo", "bing", "yandex", "ecosia", "startpage"] as const;

/** The pages of the island's dashboard, in its order (widgets.rs PAGES): any of them can be hidden. */
export const ISLAND_PAGES = ["media", "day", "weather", "focus", "system"] as const;
export type IslandPage = (typeof ISLAND_PAGES)[number];

/** What the folded island does while nothing goes on (settings.rs ISLAND_IDLE). */
export const ISLAND_IDLE = ["edge", "turns", "time", "date", "weather", "next", "limits"] as const;
/** What it does over other windows (settings.rs ISLAND_OVER). */
export const ISLAND_OVER = ["front", "aside", "needed"] as const;
/** What it does while a certain program is in front (settings.rs APP_HOW). */
export const APP_HOW = ["stay", "small", "hide"] as const;
/** The island's size in per cent (settings.rs ISLAND_SIZE). */
export const ISLAND_SIZE = { min: 80, max: 160 } as const;

/** Where the island is: the pill's distances from the start, the middle or the end of the display's room. */
export interface IslandSpot {
  /** The display it is on; empty: the one `screen` names. */
  on: string;
  cling: "top" | "bottom" | "left" | "right" | null;
  x: ["start" | "center" | "end", number];
  y: ["start" | "center" | "end", number];
}

/** How the island behaves while one program is in front. */
export interface AppRule {
  /** Its file name, without a folder. */
  app: string;
  /** What the user knows it by. */
  name: string;
  how: (typeof APP_HOW)[number];
}

export const TALK_LEVELS = ["silent", "little", "normal", "chatty"] as const;
export type TalkLevel = (typeof TALK_LEVELS)[number];
/** How often the mascot thinks for itself (`muse::OFTEN`). */
export const MUSE_OFTEN = ["little", "normal", "often"] as const;
export type MuseOften = (typeof MUSE_OFTEN)[number];

export interface Settings {
  // General
  /** "auto" follows the system's language, as far as Nobi speaks it. */
  language: LangPref;
  mascotTheme: import("./mascot-theme").MascotTheme;
  /** What it wears on its head: nothing, what the season asks for, or one piece (settings.rs OUTFITS and HATS). */
  mascotOutfit: import("./outfit").OutfitPref;
  /** And on its body: nothing, or one piece (settings.rs GARMENTS). */
  mascotGarment: import("./outfit").GarmentPref;
  /** What it is called (called.ts); "" is Nobi. */
  mascotName: string;
  /** What it knitted while the user focused, which it wears for the day (knitted.rs). */
  knitted: import("./pastime").Knitted;
  /** Light by day and dark by night: as the system says, by the clock, or always one of them (ui/tone.ts). */
  tone: "system" | "clock" | "day" | "night";
  /** With nothing going on, the folded island steps back into the screen's edge, or shows this. */
  islandIdle: (typeof ISLAND_IDLE)[number];
  /** It opens when the mouse rests on it, without a click. */
  islandHover: boolean;
  /** What it does over other windows: "front" stays there, "aside" steps back where it is in the way, "needed" shows only what waits for the user. */
  islandOver: (typeof ISLAND_OVER)[number];
  islandApps: AppRule[];
  /** Its size in per cent, on top of the system's text size (zoom.rs). */
  islandSize: number;
  islandMedia: boolean;
  islandWeatherCity: string;
  /** The user's own place, when `islandWeatherCity` is OWN_PLACE. */
  islandWeatherPlace: import("./island-widgets").WeatherPlace | null;
  /** The first-run welcome has been completed or skipped. */
  onboarded: boolean;
  /** What Nobi is used for (core/purpose.ts); "" until it is chosen. */
  purpose: import("./purpose").Purpose | "";
  /** Reminders stay until they are answered; false only until Rust has caught up on an older agenda. */
  agendaStays: boolean;
  autostart: boolean;
  screen: "primary" | "cursor";
  position: "center" | "left" | "right";
  /** The edge of the screen the island hangs from. */
  edge: "top" | "bottom";
  /** Where the user has put it (`Spot` in place.rs); null: where these two say. Kept by Rust. */
  islandSpot: IslandSpot | null;
  autoCloseInterval: number;
  staleMinutes: number;
  /** The island, the mascot and its bubble are left out of a shared screen, and of pictures of it. Windows and macOS. */
  notShared: boolean;
  /** A turn that ended in the window in front makes no sound and sends no notification. */
  quietWhenSeen: boolean;
  expandOnFinish: boolean;
  /** The folded island names each edited file, with its line counts, for a moment. */
  editTicker: boolean;
  /** Each project has a mascot of its own in the small heads of its sessions (core/heads.ts). */
  projectHeads: boolean;
  /** The desktop mascot, dragged anywhere on screen. */
  buddy: boolean;
  /** Where it was left (physical desktop pixels), kept by Rust; null = the corner. */
  buddyPos: [number, number] | null;
  /** The desktop mascot's size, percent of the default (60–200). */
  buddySize: number;
  /** How far it goes on its own: not at all, a few steps, or over the whole screen and back (stroll.rs). */
  buddyRoam: (typeof BUDDY_ROAM)[number];
  /** In the round (src/clay), or flat as it used to be drawn; where the computer can't do the one it is the other. */
  mascotShape: (typeof MASCOT_SHAPE)[number];
  /** Whether it moves while the system asks for less movement: "on" once the user has chosen that it does (lively.ts). */
  buddyMotion: (typeof BUDDY_MOTION)[number];
  /** Always there, or only while something is needed of the user and when something ends (presence.rs). */
  buddyWhen: "always" | "needed";
  /** What is still to come today is in a satchel on its back, and before an appointment it looks at its watch (satchel.ts). */
  buddySatchel: boolean;
  /** What a click on it does: open its bubble, or only poke it. */
  buddyClick: "talk" | "poke";
  /** Sent away for now: 0 = no, -1 = until it is called, or the Unix second it comes back at. Kept by Rust. */
  buddyAway: number;
  /** The side of the screen it hides behind. Kept by Rust. */
  buddyEdge: "" | "left" | "right";
  /**
   * What the mascot says by itself (nudge.rs): the day, every morning ("ask": it asks whether it should), what
   * happened while nobody was there, who waits, the rain when they go out, and luck on a day they told it about.
   */
  saysMorning: "ask" | "on" | "off";
  saysBack: boolean;
  saysWaits: boolean;
  saysRain: boolean;
  saysDays: boolean;
  /** How much the mascot says of its own accord (chat.rs `LEVELS`). It answers whatever stands here. */
  talkLevel: TalkLevel;
  /** It has a mind of its own (src/core/muse.ts): how often it thinks, whether it remembers, whether it keeps a diary. */
  muse: boolean;
  museOften: MuseOften;
  museKeeps: boolean;
  /** The pages of the island's dashboard that are not shown (ISLAND_PAGES). */
  islandHidden: string[];
  /** The card that is open under the sessions, or "" (the island keeps it). */
  islandPage: string;
  /** What the weather is told in: "auto" (the region's), "metric" or "imperial". */
  weatherUnits: "auto" | "metric" | "imperial";
  /** When the user is outside, up to four times, and other places than the city: both kept by the weather card. */
  weatherTimes: import("./outside").Outing[];
  weatherPlaces: import("./island-widgets").WeatherPlace[];
  /** The air and its pollen as well, on the large weather card. Kept by the card. */
  weatherAir: boolean;
  /** Where the assistant sends a prompt: "here" or an AI app. */
  assistantTarget: string;
  /** Open an AI app installed on this computer instead of its website. */
  assistantUseApps: boolean;
  /** Length of the island's focus timer, in minutes. */
  focusMinutes: number;
  /** While the focus timer runs, only what needs the user is told. */
  focusHush: boolean;
  /** The computer stays awake while an agent works (awake.rs): kept as it is pressed, on the system card or in the bubble. */
  awakeAgents: boolean;
  /** Size of the mascot inside the island, in percent (80–130). */
  islandMascotSize: number;
  // The mascot as an assistant
  /** Who answers when an AI is asked, whoever asks (mind.rs MINDS). */
  mind: (typeof MINDS)[number];
  /** Those the user has said yes to. Kept by Rust. */
  mindTold: string[];
  /** The model that answers, by who has it; the first that suits where none stands. */
  mindModels: Partial<Record<(typeof MINDS)[number], string>>;
  /** Where the user's own server is. Kept by Rust with the key that goes there. */
  mindAddress: string;
  /** How much thought goes into it. */
  mindThought: (typeof MIND_THOUGHTS)[number];
  /** Where the web is searched (open.rs SEARCHES). */
  search: (typeof SEARCHES)[number];
  // Claude Code
  hooksInstalled: boolean;
  hookEvents: string[];
  /** Tools with Claude Code's hooks that Nobi has no name for (agent_hooks.rs `Tool`). */
  otherAgents: OtherAgent[];
  /** Who is asked what is left of a plan or on an account (plans.rs). */
  limitsFrom: PlanSource[];
  /** Answer Claude's questions and approve its plans on the island. */
  islandQuestions: boolean;
  // Safety
  holdMs: number;
  holdCriticalMs: number;
  /**
   * The lowest level at which Claude Code is to ask about what it would run on its
   * own: in auto mode, or from its allow list (brake.rs).
   */
  brake: Brake;
  /** The same where the user told Claude Code never to ask (bypass permissions). */
  brakeBypass: Brake;
  /** Days to keep what an agent's command deletes, so that it can be put back (undo.rs); 0 keeps nothing. */
  undoDays: number;
  /** What the user wants remembered of a project may be kept (project_notes.rs). */
  projectNotes: boolean;
  /** The files in which the agents keep their sessions may be looked through when the user asks (past.rs). */
  pastSessions: boolean;
  /**
   * Approvals must come from a physical mouse click: clicks synthesised by another
   * program (SendInput, UI Automation) are refused. Off only for accessibility tools.
   */
  inputGuard: boolean;
  /** Ask GitHub once a day whether there is a newer Nobi, and say so on the island. Off by default. */
  updateNotify: boolean;
  /** Ask npm, PyPI and crates.io (and OSV) about the packages a request installs. Off by default. */
  packageCheck: boolean;
  /** Send requests nobody answers here to the connected phone. Connecting one switches it on. */
  phoneApprovals: boolean;
  /** How long a request waits here alone before it goes there, seconds (5–60). */
  phoneAfterSecs: number;
  /** How an agent's turn has ended goes there as well. */
  phoneDone: boolean;
  /** Its user works from there, too: sees the sessions, writes to them, starts one (island/phone.ts). Off at first. */
  phoneWork: boolean;
  autoAllowMax: "none" | "low" | "medium";
  disabledCategories: string[];
  rules: UserRule[];
  projects: ProjectPolicy[];
  denyReasons: string[];
  // Notifications
  soundEnabled: boolean;
  soundVolume: number;
  mutedSounds: string[];
  /** The mascot says the news in its own voice; off, short tones play. */
  mascotVoice: boolean;
  /** The mascot also says it in words, with the computer's own speech engine. Off by default. */
  speak: boolean;
  /** The voice it speaks with, by the engine's name for it; "" = the first that speaks the language. */
  speakVoice: string;
  /** A talk with the mascot ends when nobody has said anything for so many seconds. */
  talkSilence: number;
  /** Its voice then, by OpenAI's name for it, where that can be chosen; "" = the mascot's own. */
  talkVoice: string;
  /** The microphone it hears the user through, and the speaker it is heard from; empty: the system's. */
  talkMic: AudioDevice;
  talkSpeaker: AudioDevice;
  /** The language it talks in; "" = the one Nobi speaks. */
  talkLang: string;
  /** It stops when the user begins to speak. Off, it hears nothing while it speaks itself. */
  talkOver: boolean;
  /** What the two say stands in the bubble as text. */
  talkText: boolean;
  /** The news that is said in words (SPEAK_NEWS). */
  speakNews: string[];
  /** How fast, as a factor of the voice's own pace (SPEAK_RATE). */
  speakRate: number;
  /** How loud, 0 to 1: its own loudness, beside the tones'. */
  speakVolume: number;
  /** How it sounds (SPEAK_TONES). */
  speakTone: (typeof SPEAK_TONES)[number];
  /** Who listens when somebody speaks instead of typing (DICTATE_BY). */
  dictateBy: (typeof DICTATE_BY)[number];
  toastEnabled: boolean;
  /** approval | finished | error | waiting */
  toastEvents: string[];
  toastOnlyWhenHidden: boolean;
  dnd: boolean;
  /** When it ends by itself, in seconds since 1970; 0: when it is switched off. */
  dndUntil: number;
  quietEnabled: boolean;
  quietFrom: string;
  quietTo: string;
  quietFullscreen: boolean;
  /** Quiet while a program listens to the microphone. */
  quietCall: boolean;
  hotkeys: Hotkeys;
  // History
  auditEnabled: boolean;
  auditMaxMb: number;
  /** On a Monday, the island shows last week's numbers from the history once. */
  recapEnabled: boolean;
}

export const ALL_EVENTS = [
  "SessionStart",
  "SessionEnd",
  "UserPromptSubmit",
  "PreToolUse",
  "PostToolUse",
  "PostToolUseFailure",
  "PermissionRequest",
  "Notification",
  "Stop",
  "StopFailure",
  "SubagentStart",
  "SubagentStop",
  "PreCompact",
  "PostCompact",
  "StatusLine",
] as const;

/** A fresh install's events: every hook, but not the opt-in status line. */
export const DEFAULT_EVENTS: string[] = ALL_EVENTS.filter((e) => e !== "StatusLine");

/**
 * The hold times Rust keeps (settings.rs `sanitized`), in milliseconds: HIGH
 * between the first two, CRITICAL from HIGH's up to the last. The sliders reach
 * all of them, so an imported or hand-edited hold shows as it is.
 */
export const HOLD_MIN_MS = 400;
export const HOLD_MAX_MS = 10_000;
export const HOLD_CRITICAL_MAX_MS = 20_000;

/**
 * The deny reasons a fresh install starts with, per language. Rust picks the
 * list by the language it starts in (settings.rs); these copies only matter where
 * there is no Rust (the browser preview, the website's demo).
 */
export const DEFAULT_DENY_REASONS: Record<"tr" | "en", string[]> = {
  tr: [
    "Bunu yapma.",
    "Önce ne yapacağını açıkla, sonra tekrar sor.",
    "Başka, daha güvenli bir yol dene.",
    "Bu dosyaya/klasöre dokunma.",
  ],
  en: [
    "Don't do this.",
    "Explain what you are about to do first, then ask again.",
    "Try a different, safer approach.",
    "Don't touch this file or folder.",
  ],
};

export const DEFAULT_SETTINGS: Settings = {
  language: "auto",
  mascotTheme: "owl",
  mascotOutfit: "season",
  mascotGarment: "none",
  mascotName: "",
  knitted: { hats: 0, month: 0, yarn: 0, day: 0 },
  tone: "system",
  islandIdle: "edge",
  islandHover: false,
  islandOver: "aside",
  islandApps: [],
  islandSize: 100,
  islandMedia: false,
  islandWeatherCity: "",
  islandWeatherPlace: null,
  onboarded: false,
  purpose: "",
  agendaStays: true,
  autostart: false,
  screen: "primary",
  position: "center",
  edge: "top",
  islandSpot: null,
  quietWhenSeen: true,
  autoCloseInterval: 15,
  staleMinutes: 45,
  notShared: false,
  expandOnFinish: false,
  editTicker: true,
  projectHeads: false,
  buddy: true,
  buddyPos: null,
  buddySize: 100,
  buddyRoam: "near",
  mascotShape: "round",
  buddyMotion: "auto",
  buddyWhen: "always",
  buddySatchel: true,
  buddyClick: "talk",
  buddyAway: 0,
  buddyEdge: "",
  saysMorning: "ask",
  saysBack: true,
  saysWaits: true,
  saysRain: true,
  saysDays: true,
  talkLevel: "normal",
  muse: false,
  museOften: "normal",
  museKeeps: true,
  islandHidden: [],
  islandPage: "",
  weatherUnits: "auto",
  weatherTimes: [],
  weatherPlaces: [],
  weatherAir: false,
  assistantTarget: "code",
  assistantUseApps: true,
  focusMinutes: 25,
  focusHush: true,
  awakeAgents: false,
  islandMascotSize: 100,
  mind: "auto",
  mindTold: [],
  mindModels: {},
  mindAddress: "",
  mindThought: "balanced",
  search: "google",
  hooksInstalled: false,
  hookEvents: [...DEFAULT_EVENTS],
  otherAgents: [],
  limitsFrom: [],
  islandQuestions: true,
  holdMs: 1200,
  holdCriticalMs: 2400,
  brake: "high",
  brakeBypass: "critical",
  undoDays: 7,
  projectNotes: true,
  pastSessions: false,
  inputGuard: true,
  updateNotify: false,
  packageCheck: false,
  phoneApprovals: false,
  phoneAfterSecs: 20,
  phoneDone: false,
  phoneWork: false,
  autoAllowMax: "low",
  disabledCategories: [],
  rules: [],
  projects: [],
  denyReasons: [...DEFAULT_DENY_REASONS.tr],
  soundEnabled: true,
  soundVolume: 0.35,
  mutedSounds: [],
  mascotVoice: true,
  speak: false,
  speakVoice: "",
  talkSilence: 60,
  talkVoice: "",
  talkMic: { id: "", name: "" },
  talkSpeaker: { id: "", name: "" },
  talkLang: "",
  talkOver: true,
  talkText: true,
  speakNews: ["request", "question", "done", "failed"],
  speakRate: 1,
  speakVolume: 0.65,
  speakTone: "mascot",
  dictateBy: "system",
  toastEnabled: true,
  toastEvents: ["approval", "error", "waiting"],
  toastOnlyWhenHidden: true,
  dnd: false,
  dndUntil: 0,
  quietEnabled: false,
  quietFrom: "23:00",
  quietTo: "08:00",
  quietFullscreen: true,
  quietCall: true,
  hotkeys: { toggle: "Ctrl+Alt+N", deny: "Ctrl+Alt+D", allow: "", dnd: "", assistant: "Ctrl+Alt+Space", look: "", talk: "", dictate: "", stop: "", mascot: "", launch: "Ctrl+Alt+Shift+Space" },
  auditEnabled: true,
  auditMaxMb: 10,
  recapEnabled: true,
};

export function newRule(): UserRule {
  return {
    id: `r${Date.now().toString(16)}`,
    enabled: true,
    name: "",
    tool: "*",
    pattern: "",
    mode: "contains",
    project: "",
    action: "ask",
    message: "",
  };
}
