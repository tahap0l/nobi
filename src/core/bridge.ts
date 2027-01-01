// Thin wrapper over the Tauri commands/events. Every call is a no-op when the
// page is opened in a plain browser, so the UI can be iterated on with
// `npm run dev` alone.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { defineMessages, type Lang } from "../i18n/core";
import type { Aim, Pull, PullDraft, Stand, Ticked, Work } from "./finish";
import type { Enclosed } from "./enclosed";
import type { Made } from "./made";
import type { GivenBack, LaunchAgent, LaunchFile, LaunchPlace, LaunchWish, Worktree } from "./launcher";
import type { Hotkeys, MINDS, Settings, TalkLevel, UserRule } from "./settings-model";
import { prefersReducedMotion } from "./motion";
import type { IslandPlace } from "./place";
import type { Asked, Planned } from "./planned";
import type { Kept } from "./muse";
import type { PastFound, PastPiece, PastWord } from "./past";
import type { Kind } from "./occasion";
import type { Row } from "./muse-self";
import { asRecap } from "./recap";
import type { Rule } from "./repeat";
import type { Checks, Clashes, Given, Now, Ran, Turned } from "./result";
import type { Said, SaidAnswer } from "./said";
import type { CustomSounds } from "./sound";
import type { Rates } from "./rates";
import type { Seal } from "./letter";
import type { LiveSigning, LiveStanding, Way } from "./live";
import type { Tile } from "./shelf";
import type { SpeechVoice } from "./speech";
import type { Timer } from "./timers";
import type { Until, What } from "./until";
import type { Video } from "./video";

export const IS_TAURI =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const msg = defineMessages(
  { notInApp: "Bu, yalnız masaüstü uygulamasında çalışır." },
  { notInApp: "This only works in the desktop app." },
);

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!IS_TAURI) return null;
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    console.error(`[nobi] ${cmd} failed`, err);
    return null;
  }
}

/**
 * Same as `call`, but surfaces the error so the UI can show what went wrong.
 * In a plain browser (the preview, the website's demo) it fails with a readable
 * message in the page's language.
 */
async function callOrThrow<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!IS_TAURI) throw new Error(msg("notInApp"));
  return invoke<T>(cmd, args);
}

// ── Types (mirror the Rust structs, camelCase) ────────────────────────────────

/** The side of the screen the island hangs from; null while it floats. */
export type Cling = "top" | "bottom" | "left" | "right" | null;

/** How the island was let go of, in logical pixels (`Went` in src-tauri/src/carry.rs): how fast, a second, and how far from the press. */
export interface Went {
  speed: readonly [number, number];
  by: readonly [number, number];
}

/** How the island sits in its window, in the page's pixels (`Seat` in src-tauri/src/place.rs). */
export interface Seat {
  /** The folded pill's middle, and its upper edge. */
  x: number;
  y: number;
  cling: Cling;
  /** The island keeps between these. */
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface BootInfo {
  settings: Settings;
  /** The first of the user's languages that Nobi speaks, as Rust reads them. */
  systemLang: Lang;
  /** Hooks were installed before but are gone from ~/.claude/settings.json now. */
  hooksLost: boolean;
  /** They are there, from a Nobi that couldn't do with them what this one can: to be renewed. */
  hooksOld: boolean;
  /**
   * ~/.claude/settings.json is there but can't be read or parsed, so nobody
   * can tell whether the hooks are in it. Absent from older builds.
   */
  hooksUnreadable?: boolean;
  /**
   * Codex and Cursor connections the move from 2.x took out (its uninstaller,
   * which the Windows installer runs, removed their entries), for two weeks
   * after the move. Settings says so until they are connected again.
   */
  agentsLost: AgentProvider[];
  /** Nobody has used Nobi here before: the island shows what it is for (first.ts). */
  firstStart: boolean;
  /** Spoken commands were in use here until this start (leftover.rs). */
  voiceGone?: boolean;
  /** Logical screen rect of the monitor the island lives on. */
  screen: { x: number; y: number; width: number; height: number; scale: number };
  /** How the island sits in its window; `island-at` tells of another place. */
  seat?: Seat;
  version: string;
  hookPath: string;
  /** Which OS this is; a few labels differ ("Start with Windows" / "Start at login"). */
  platform: "windows" | "macos" | "linux";
  /** Whether "quiet in full screen" can work here (not on macOS yet). */
  fullscreenSupported: boolean;
  /** Whether this computer can tell that somebody is in a call. */
  callSupported: boolean;
  /** Rust moves the mascot's window itself while a mouse carries it, and its page goes on hearing of that (hold.rs). */
  carries: boolean;
  /** A Wayland session: the island isn't dragged there, and sees the windows of X11 programs alone. */
  wayland: boolean;
  /**
   * Whether the island may approve a request that needs a hold (HIGH,
   * CRITICAL): false where the click guard cannot tell a program's click from a
   * hand's (Linux). Rust then refuses any island allow for such a request
   * with `terminal_only`. Absent from older builds.
   */
  holdApprovals?: boolean;
  /** When Nobi ended by accident just before this start, in ms (accident.rs). */
  accident?: number | null;
  /**
   * Shortcuts that type a character on this keyboard (Windows: Ctrl+Alt is AltGr): what each
   * was, what it is now ("": the user's own, which stays and does nothing), and the character.
   */
  hotkeyLetters?: [was: string, now: string, letter: string][];
  /**
   * Which agents' hooks are in their files now; `hooks-changed` brings it again
   * after a connection changes. The island's empty view goes by this, not by
   * the stored `hooksInstalled` preference. Absent from older builds.
   */
  hooks?: HookConnections;
}

/** Which agents are connected to Nobi right now (lib.rs `HookConnections`): of those that came later only the ones that are. */
export interface HookConnections extends Partial<Record<AgentProvider, boolean>> {
  claude: boolean;
  codex: boolean;
  cursor: boolean;
  gemini: boolean;
  qwen: boolean;
  copilot: boolean;
  antigravity: boolean;
  amp: boolean;
  opencode: boolean;
}

/** That no agent can reach Nobi, and why (pipe.rs): two sentences in the user's language. */
export interface OutOfReach {
  says: string;
  why: string;
}

export interface HookStatus {
  installed: boolean;
  settingsPath: string;
  hookPath: string;
  hookReady: boolean;
  /** Events that currently have a Nobi entry in ~/.claude/settings.json. */
  events: string[];
  /** Some entry points at an old relay path, or one that is new is missing. */
  stale: boolean;
  /** Nobi's mod is switched off in Claude Code: messages to a session that waits don't go in by themselves. */
  modOff?: boolean;
  /**
   * The file is there but couldn't be read or parsed: `installed`, `events`
   * and `stale` then say nothing about it. Absent from older builds.
   */
  readError?: string | null;
  /** settings.json has someone else's status line; Nobi leaves it alone. */
  foreignStatusLine?: boolean;
  /** The user's own status line stays what the terminal shows: Nobi reads along in front of it, or would. */
  ownStatusLine?: boolean;
  /**
   * Windows only: no spelling of the relay's path runs in both Git Bash and
   * PowerShell, so the hooks run only where Claude Code uses Git Bash
   * (hooks.rs `git_bash_only`).
   */
  gitBashOnly?: boolean;
  /** Claude Code seems to be on this computer; false says no more than that a look didn't find it. */
  found?: boolean;
}

export interface HookPreview {
  diff: string;
  backup: string;
  settingsPath: string;
  /** Hand back to hooksApply so only the reviewed diff is ever written. */
  fingerprint: string;
  /** So many hooks come to a file that had none of Nobi's; 0 for any other change. */
  hooks: number;
  /** Nobi's plugin for Claude Code comes with them. */
  plugin: boolean;
  /** The file is Nobi's alone. */
  ownFile: boolean;
  /** Whatever in the file isn't Nobi's stays as it is. */
  kept: boolean;
}

/** The agents that Nobi knows by name (agent_hooks/table.rs). */
export type KnownAgent =
  | "codex" | "cursor" | "gemini" | "qwen" | "copilot" | "antigravity" | "amp" | "opencode"
  | "kilo" | "mimo" | "pi" | "grok" | "codebuddy" | "zcode" | "kimi" | "vibe" | "commandcode" | "goose"
  | "omp" | "dsh" | "hermes" | "cline" | "minimax" | "deepagents"
  | "qoder" | "kiro" | "devin" | "droid" | "auggie" | "crush" | "junie" | "trae";
/** …or a tool of the user's own, by the name they gave it (`Settings.otherAgents`). */
export type AgentProvider = KnownAgent | `other:${string}`;

export interface AgentHookStatus {
  provider: AgentProvider;
  installed: boolean;
  settingsPath: string;
  hookPath: string;
  hookReady: boolean;
  events: string[];
  stale: boolean;
  /** As in HookStatus: the agent's file is there but couldn't be read or parsed. */
  readError?: string | null;
  /** That file names Nobi's relay: the agent was connected. */
  mentionsUs?: boolean;
  /** The agent seems to be on this computer; false says no more than that a look didn't find it. */
  found?: boolean;
}

export type AgentHookPreview = HookPreview;

export interface HealthReport {
  installed: boolean;
  relayPath: string;
  relayExists: boolean;
  settingsPath: string;
  eventsInstalled: string[];
  eventsMissing: string[];
  stale: boolean;
  /** Ping through the real relay and pipe; null when it never arrived. */
  roundtripMs: number | null;
  /** The last event that came from the agent since Nobi started. */
  lastEvent: { event: string; at: number } | null;
  /** The physical-click guard could register for raw mouse input. */
  inputGuard: boolean;
  error: string | null;
}

export type RiskLevel = "low" | "medium" | "high" | "critical";

/** The phone requests may go to: the bot, the person it writes to, or the pairing under way. */
export interface PhoneStatus {
  bot: string | null;
  name: string | null;
  pairing: { bot: string; code: string; seconds: number } | null;
  /** What last went wrong with Telegram, as a code. */
  trouble: string | null;
}

export interface RiskFinding {
  category: string;
  level: RiskLevel;
  label: string;
  /** What there is to say about this one request: which package, how old it is. */
  detail?: string;
  excerpt: string;
}

/** Computed in Rust (src-tauri/src/risk.rs) for every permission request. */
export interface RiskAssessment {
  level: RiskLevel;
  /**
   * The engine's own level, before a rule re-scored the request. The allow
   * hotkey and a batch click only cover requests that are low by both. Absent
   * from older payloads: then `level` is the engine's level.
   */
  engineLevel?: RiskLevel;
  kind: "command" | "write" | "read" | "web" | "mcp" | "other";
  target: string;
  preview: string | null;
  previewBefore?: string | null;
  /**
   * A MultiEdit's edits one by one (absent when there are none). `preview` and
   * `previewBefore` then hold all of them joined, for older readers.
   */
  edits?: { before: string; after: string }[];
  findings: RiskFinding[];
  truncated: boolean;
}

export interface CategoryInfo {
  id: string;
  label: string;
  level: RiskLevel;
  group: "command" | "write" | "read" | "web" | "other";
  /** Cannot be switched off. */
  locked: boolean;
}

/** What the rules make of a request (src-tauri/src/rules.rs). */
export interface Evaluation {
  assessment: RiskAssessment;
  outcome: "ask" | "allow" | "deny";
  by: "rule" | "trusted" | "session" | null;
  rule: string | null;
  note: string | null;
  message: string | null;
  policy: "trusted" | "normal" | "strict";
  /** Whether "don't ask again in this session" could take effect for this request. */
  grantable: boolean;
}

export interface AuditEntry {
  /** ms since epoch */
  ts: number;
  id: string;
  session: string;
  project: string;
  cwd: string;
  tool: string;
  kind: string;
  target: string;
  /** The level the request was decided at. */
  level: RiskLevel;
  /** The risk engine's own level, only where a user rule changed it. */
  engineLevel?: RiskLevel;
  /** The findings as the card showed them, in the language of that day. */
  labels: string[];
  /**
   * The findings' category ids (`risk_categories`), one per label in the same
   * order. Absent when there were no findings, and in older entries.
   */
  categories?: string[];
  /**
   * `ran`: no request — Claude Code ran it without asking anybody (brake.rs). `phone`: none either — what its user has
   * done from there (phone/work.rs).
   */
  decision: "allow" | "deny" | "none" | "ran" | "phone";
  /**
   * user, hotkey, batch, rule, trusted, session, timeout, terminal, cursor,
   * app, paused, busy, unseen, resolved or undelivered (pipe.rs); for what ran
   * unasked: auto, bypass or listed.
   */
  by: string;
  /** Asked only because of the brake or a rule: the mode it would have run in (auto, bypass, listed). */
  stoppedIn?: string;
  rule: string;
  message: string;
  ms: number;
  /** Whose request it was, by its own name; absent in entries from before 4.6. */
  agent?: string;
}

export interface AuditFilter {
  text?: string;
  /** Minimum level. */
  level?: "" | RiskLevel;
  decision?: "" | "allow" | "deny" | "none" | "ran" | "phone";
  by?: string;
  project?: string;
  agent?: string;
  since?: number;
  until?: number;
  limit?: number;
  offset?: number;
}

export interface AuditPage {
  entries: AuditEntry[];
  total: number;
}

export interface AuditStats {
  total: number;
  allowed: number;
  denied: number;
  unanswered: number;
  automatic: number;
  low: number;
  medium: number;
  high: number;
  critical: number;
  topProjects: [string, number][];
  topTools: [string, number][];
  topLabels: [string, number][];
  /** Every agent that asked, by how often. */
  agents?: [string, number][];
  days: { date: string; allow: number; deny: number; none: number }[];
  medianMs: number;
  /** Requests that came only because the brake or a rule asked for them. */
  stopped: number;
  /** HIGH and CRITICAL calls that ran with nobody asked; in none of the counts above. */
  ran: number;
  /** A history file couldn't be read: the counts cover only what could be. */
  unreadable?: string;
}

/** What became of a shortcut (hotkeys.rs). */
export interface HotkeyStatus {
  action: keyof Hotkeys;
  accel: string;
  ok: boolean;
  /** A press of it reaches Nobi, whatever window is in front: only then does a page name it. */
  heard: boolean;
  error: string | null;
}

export type Decision = "allow" | "allow_confirmed" | "deny";

export interface DecisionOptions {
  /** Told to Claude when denying. */
  message?: string;
  /** Deny and end Claude's turn. */
  stop?: boolean;
  /** Don't ask again for this exact request in this session (≤ medium only). */
  remember?: boolean;
  via?: "user" | "hotkey";
  /**
   * The Allow button's rectangle (window CSS pixels). Rust requires the last
   * physical mouse press to have landed inside it.
   */
  anchor?: { x: number; y: number; w: number; h: number };
}

/** The user's answer to one of Claude's questions, or a verdict on its plan. */
export type InteractiveResponse =
  | { kind: "answers"; answers: Record<string, string> }
  /** `edits`: and its session may edit the project's files without asking, where the risk is low. */
  | { kind: "approvePlan"; edits: boolean }
  | { kind: "revise"; feedback: string };

export type Anchor = { x: number; y: number; w: number; h: number };

/** `focus`: a focus timer run ended (gated by Rust like the others: toasts on, not quiet). */
export type NotifyKind = "approval" | "finished" | "error" | "waiting" | "focus";
export type QuietReason = "dnd" | "hours" | "fullscreen" | "call" | null;

// ── Commands ──────────────────────────────────────────────────────────────────

/** The player that is meant, and what it plays (media.rs `Playing`). What it doesn't have isn't there. */
export interface IslandMedia {
  title: string;
  artist: string;
  album?: string;
  source: string;
  /** What people call it, and its picture. */
  player: string;
  icon?: string;
  playing: boolean;
  artwork: string | null;
  canPrevious: boolean;
  canToggle: boolean;
  canNext: boolean;
  /** Where the track was when it was read, and its length; null when unknown. */
  positionMs: number | null;
  durationMs: number | null;
  canSeek: boolean;
  /** Only where they can be changed. */
  shuffle?: boolean;
  repeat?: "off" | "one" | "all";
  /** How fast it plays, as far as it says. */
  rate?: number;
  canRate?: boolean;
  /** It has a picture that moves. */
  video?: boolean;
  /** macOS: the user refused Nobi the Automation permission for this player
   * (`source`): no track, and the card says where to allow it. */
  denied?: boolean;
  /** Everybody there, when there are several. */
  players?: MediaFace[];
  /** `media-changed` tells of what is new: nobody has to ask again and again. */
  watched: boolean;
  /** The music stops by itself: so many minutes after it was asked for, which is at this time; with 0, after this song. */
  stops?: { minutes: number; at?: number };
}

/** A player to choose from. */
export interface MediaFace {
  source: string;
  player: string;
  icon?: string;
  playing: boolean;
}

/** What a player can be told (media.rs `act`). "show" brings its window forward, "pick" makes it the one on the card;
 *  "out" is for Nobi's own window to watch in: the browser opens the page instead. */
export type MediaAction = "previous" | "next" | "play" | "pause" | "seek" | "shuffle-on" | "shuffle-off"
  | "repeat-off" | "repeat-one" | "repeat-all" | "rate" | "louder" | "show" | "pick" | "out";

/** What came of a command, and how things stand after it. */
export interface MediaTold {
  ok: boolean;
  now: IslandMedia | null;
  /** How loud its program is now, in percent, after "louder". */
  level?: number;
}

/** Who can answer when an AI is asked (mind.rs `Who`). */
export type Mind = Exclude<(typeof MINDS)[number], "auto" | "off">;

/** Who answers now (mind.rs `Answers`). */
export interface Answerer {
  who: Mind;
  /** What the user calls it: a server of the user's own by where it is. */
  name: string;
  /** The user has said yes to it. */
  agreed: boolean;
  /**
   * Where what it is asked stays: "here", on this computer; else a server of the user's own, by where it is. "" for those
   * who are out on the internet: what one of them was asked the next one may hear.
   */
  stays: string;
}

/** The models one of them has for the user (mind/models.rs `Choice`). */
export interface ModelChoice {
  /** `thinks` false: it can't be told how hard. */
  models: { id: string; name: string; thinks?: boolean }[];
  /** The one that answers as long as the user has chosen none; "": the user has to. */
  first: string;
}

/** A day of theirs that they mentioned (occasion.rs `Occasion`): "I have an exam on Friday". */
export interface Occasion {
  id: number;
  kind: Kind;
  /** Their own words for it. */
  said: string;
  /** "YYYY-MM-DD", and "HH:MM" where they said when. */
  date: string;
  time: string | null;
  /** They were wished luck. */
  wished: boolean;
}

/** What the mascot knows about the user, because they told it (me.rs `Me`). */
export interface Known {
  name: string;
  /** Month and day: "05-29". */
  birthday: string;
  /** What they call it, and the program that is. */
  words: Record<string, string>;
  /** What is ahead of them, the next one first; left out where nothing is. */
  ahead?: Occasion[];
}

/** What the mascot says by itself, and why (nudge.rs `Reason`). */
export type Nudge = "birthday" | "luck" | "morning" | "back" | "waits" | "rain" | "hello" | "went";

/** A page that an answer rests on (mind/heard.rs `Source`). */
export interface Source {
  title: string;
  url: string;
}

/** Why there is no answer, in the user's words (mind.rs `Sorry`). */
export interface Sorry {
  text: string;
  /** A button that helps: to sign in to ChatGPT, to see to its limits, to choose who answers, with a key or a model, or to ask somebody else. */
  help: "" | "signin" | "usage" | "key" | "other";
}

/** What a rejected call says, whichever way it says it; `text` is "" when it has no words for the user. */
export function sorryOf(err: unknown): Sorry {
  if (err && typeof err === "object" && "text" in err && "help" in err) return err as Sorry;
  const text = err instanceof Error ? err.message : String(err ?? "");
  return { text: text.replace(/^Error:\s*/, "").trim(), help: "" };
}

/** The user's ChatGPT account (chatgpt.rs `Account`). */
export interface ChatGptAccount {
  on: boolean;
  /** Whose it is, or was. */
  email: string;
  /** The user is at OpenAI's page in the browser. */
  signing: boolean;
}

/** A place in the picture that the bubble holds (point.rs `Place`), in parts of all of it. */
export interface Pointed {
  id: number;
  at: [left: number, top: number, right: number, bottom: number];
  /** So far off each of them may be. */
  off: [across: number, down: number];
  name: string;
}

/** What is known of an answer (mind.rs `News`). */
export interface MindNews {
  id: string;
  /** The answer so far; why there is none when it failed. */
  text: string;
  state: "thinks" | "searches" | "done" | "failed" | "stopped";
  help: Sorry["help"];
  /** The pages it rests on, once it is done. */
  sources: Source[];
}

/** What else there is to say about a question (mind.rs `How`). */
export interface AskHow {
  /** It may look things up on the web; never beside the user's own text, or somebody else's. */
  web: boolean;
  /** A picture that goes along, made small. */
  attached?: { mime: string; base64: string };
  /** A PDF the user gave the mascot, by its number: Rust reads it now. */
  given?: string;
  /** Instead of how much thought the user wants spent. */
  thought?: "quick";
  /** Asked of this one, this once: the user has pressed its name. */
  who?: Mind;
  /** It is only talked with, and answers for itself. */
  small?: boolean;
}

/** A page of the mascot's diary: the day (20261227), its words, and what they rest on. */
export interface DiaryPage {
  day: number;
  text: string;
  rows: readonly Row[];
}
/** All that its own mind has kept (muse.rs `Shown`), its times in ms, the pages with the latest first. */
export interface MuseBook {
  kept: Kept[];
  pages: DiaryPage[];
  lines: { at: number; text: string }[];
}

/** A place on the map, with what tells it from another of the same name (widgets.rs `Found`). */
export interface FoundPlace {
  name: string;
  admin1: string;
  country: string;
  /** "Europe/Istanbul" */
  timezone: string;
  latitude: number;
  longitude: number;
}

/** The forecast as it comes, and as it is at one moment (forecast.ts). */
export type { IslandForecast, IslandWeather } from "./forecast";

/** One thing the card or the bubble keeps of the weather, where it is used (widgets/weather.rs `Keep`). */
export type WeatherKeep =
  | { city: string }
  | { place: import("./island-widgets").WeatherPlace }
  | { places: import("./island-widgets").WeatherPlace[] }
  | { times: import("./outside").Outing[] }
  | { air: boolean };

export interface IslandStats {
  cpu: number;
  cores: number;
  cpuName: string;
  memUsed: number;
  memTotal: number;
  gpu: number | null;
}

/** A program, however many processes it is made of (programs.rs `Program`). */
export interface Program {
  id: number;
  name: string;
  /** What works most in it, where that goes by another name; else "". */
  busiest: string;
  /** Percent of the whole machine's processors. */
  cpu: number;
  memory: number;
  /** It has a window that can be brought to the front. */
  show: boolean;
  /** It can be asked to end. */
  quit: boolean;
}

/** Who took how much of the computer, over the last half minute somebody looked (programs.rs `Load`). */
export interface Load {
  /** How long it has been looked at. 0: this was the first look. */
  seconds: number;
  cores: number;
  cpu: number;
  /** All there is of it. */
  memory: number;
  programs: Program[];
  /** What each session's agent and everything it started use. */
  agents: { id: string; cpu: number; memory: number; busiest: string }[];
  /** What the system itself takes. */
  system: number;
  /** There is too little memory for what is open. */
  short: boolean;
  /** The computer holds itself back because it is hot, or to save its battery. */
  hot: boolean;
  saving: boolean;
}

/** What came of asking a program to end (programs.rs `End`): it is gone, its window still stands there, only its window went, or it can't be asked. */
export type End = "gone" | "asks" | "stays" | "no";

export interface Disk {
  /** "" for the one the user lives on. */
  name: string;
  free: number;
  total: number;
}

/** What the computer has left (machine.rs). */
export interface Machine {
  /** The one the user lives on first. */
  disks: Disk[];
  /** Going on like this, that one is full in so many days. */
  fullIn: number | null;
  battery: { level: number; plugged: boolean; minutes: number | null } | null;
  /** The network most goes through; null: there is no way out. What the system doesn't tell is null. */
  network: { name: string | null; wifi: boolean | null; online: boolean | null; down: number | null; up: number | null; air: string | null } | null;
}

/** What there is too little of just now (`machine-low`): the battery in percent while an agent works, the disk in bytes. */
export interface Low {
  battery: number | null;
  disk: number | null;
  /** Which of them is news. */
  news: "battery" | "disk" | null;
}

/** How loud the loudspeakers are, in percent, and whether they are silent all the same. */
export interface Sound {
  level: number;
  silent: boolean;
}

/** What keeps the computer awake (awake.rs): until then (ms), or without such an end; `agents`: for as long as one works. */
export interface Awake {
  until: number | null;
  agents: boolean;
}

/** The computer's own controls (controls.rs): what it hasn't got is null, false or empty, and has no button. */
export interface Controls {
  sound: Sound | null;
  /** Where the sound can come out. */
  outputs: { id: string; name: string; chosen: boolean }[];
  /** Every microphone is off. */
  micOff: boolean | null;
  /** The built-in screen's, in percent. */
  brightness: number | null;
  dark: boolean | null;
  lock: boolean;
  shot: boolean;
  /** It lets itself be kept awake, or hasn't been asked yet. */
  cup: boolean;
  awake: Awake | null;
  /** An agent at work keeps it awake; on a battery only where that was pressed there. */
  whileAgents: boolean;
}

/** What can be done about them (controls.rs `Deed`). */
export type ControlDeed =
  | { do: "sound"; to: number }
  | { do: "silent"; on: boolean }
  | { do: "output"; id: string }
  | { do: "mic"; off: boolean }
  | { do: "brightness"; to: number }
  | { do: "dark"; on: boolean }
  | { do: "lock" }
  | { do: "shot" }
  /** `for`: so many minutes; `agents`: while one works, now and from now on; `done`: until those who do now are done, this once; `off`: none of it. */
  | { do: "awake"; wish: "off" | "agents" | "always" | "done" | { for: number } };

/**
 * agenda.json was read but not whole (agenda.rs `Notice`): how many entries
 * were left out (null: the whole file) and where the file as it was is kept
 * (null: no copy yet, so nothing is saved over it). Never an item's text.
 */
export interface AgendaNotice {
  leftOut: number | null;
  copy: string | null;
}

export interface AgendaItem {
  id: string;
  text: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, or null for the whole day. */
  time: string | null;
  done: boolean;
  // Only where there is something to say (agenda.rs `Item`). What stands beside these is another
  // version's and stays: a note goes back to Rust with everything it came with.
  /** It comes again: `date` is the next time. */
  repeat?: Rule;
  /** So many minutes before its time it reminds. */
  early?: number;
  /** Put off: it reminds then instead, "YYYY-MM-DD HH:MM". */
  later?: string;
  /** The reminder of that moment was read. */
  seen?: string;
  /** Important: first in its day. */
  star?: boolean;
  /** The tick of a series: whose. */
  of?: string;
}

/** Something that is on in a calendar the user keeps elsewhere (agenda/calendars.rs `Event`). Others wrote it. */
export interface CalendarEvent {
  id: string;
  /** Which calendar it is of (`CalendarLook`). */
  calendar: string;
  title: string;
  /** "YYYY-MM-DD HH:MM", local; of whole days the midnight they begin with, and the one after the last. */
  start: string;
  end: string;
  allDay: boolean;
  place: string;
  /** What it is a meeting of: "Zoom", or the host of a firm's own server. */
  meet: string | null;
  /** Its calendar says that it takes no time. */
  free: boolean;
  /** So many minutes before it begins it reminds; null: the user wants no reminder of that calendar's events. */
  early: number | null;
  /** Joined, or its reminder put away. */
  over: boolean;
}

export interface CalendarLook {
  id: string;
  name: string;
  /** One of the day card's colours (src/ui/day.css). */
  color: number;
}

/** What the calendars have on some days. */
export interface CalendarDays {
  calendars: CalendarLook[];
  events: CalendarEvent[];
}

/** How a calendar stands, for Settings. */
export interface CalendarStanding extends CalendarLook {
  host: string;
  early: number | null;
  /** When the copy at hand came, in ms. */
  read: number | null;
  /** What went wrong the last time it was asked for (agenda/calendars/fetch.rs `Trouble`). */
  trouble: string | null;
  /** The events of the next two weeks. */
  ahead: number;
}

/** What the update check found (`update.rs`). `latest` is a version like `4.1.0`. */
/** What a command deleted, while it can be put back (undo.rs). Every text in it is the agent's. */
export interface DeletedFiles {
  id: string;
  /** ms since epoch. */
  at: number;
  session: string;
  project: string;
  command: string;
  /** What the command named, from the project's folder where it lies in it. */
  names: string[];
  /** So many more names. */
  more: number;
  files: number;
  /** So many of them weren't deleted: git threw away the changes in them. */
  changes: number;
  bytes: number;
}

/**
 * On a request that deletes something: how many files of it are kept, and in how
 * many more the changes git would throw away. Neither: nothing could be kept.
 */
export interface KeptNote {
  files: number;
  changes: number;
  /** git or a `find` decides which files go: the number is only about right. */
  about: boolean;
  /** Something else may go that isn't kept. */
  more: boolean;
}

/** Other settings are in force; `copy`: the name of the file with what they were before. */
export interface Replaced {
  settings: Settings;
  copy: string | null;
}

/** Something a settings file guards less than the present settings do (settings.rs `looser`). */
export interface Looser {
  what:
    | "brake" | "bypass" | "guard" | "hold" | "ceiling" | "categories" | "rules" | "lost" | "trusted" | "strict"
    | "undo" | "allowKey" | "packages" | "phone" | "phoneWork" | "events" | "history";
  names: string[];
}

/** What came of putting it back; `left`: something else is there by that name now. */
export interface TakenBack {
  files: number;
  left: number;
  /** The names of what was put next to it instead. */
  beside?: string[];
}

export interface UpdateCheck {
  status: "newer" | "current" | "unreachable";
  latest: string | null;
}

/** Where an update stands (`update.rs` `Standing`); `update-state` brings it again. */
export interface UpdateState {
  /** A version above the running one, once GitHub named it. */
  newer: string | null;
  /** Whether one click installs it over this copy. Otherwise the releases page does. */
  here: boolean;
  /** `waiting`: it is ready, and a request on the island is answered first. */
  step: "idle" | "download" | "waiting" | "install";
  /** How much of the download is here, once its size is known. */
  percent: number | null;
  /** Why the last try ended without an install. */
  failed: "unreachable" | "missing" | "signature" | "install" | null;
  /** The user put the island's note about this version away. */
  putAway: boolean;
  /** The version that was just installed: this is its first start. */
  updated: string | null;
}

/** Nothing newer is known of. */
export const NO_UPDATE: UpdateState = {
  newer: null,
  here: false,
  step: "idle",
  percent: null,
  failed: null,
  putAway: false,
  updated: null,
};

export const Bridge = {
  // ── Desktop mascot ────────────────────────────────────────────────────────
  /**
   * The island tells the desktop mascot its mood, its reactions, its colour and what is
   * in its hands. No page may emit events: Rust passes these on (buddy.rs `buddy_tell`).
   */
  toBuddy: (event: "buddy-mood" | "buddy-emote" | "buddy-accent" | "buddy-activity" | "buddy-pastime", payload: string | null) =>
    call<void>("buddy_tell", { event, payload }),
  /** A focus run is over, and the mascot has knitted a hat of this yarn meanwhile. */
  hatDone: (yarn: number) => call<void>("hat_done", { yarn }),
  // ── What the mascot knows about the user, and says by itself (me.rs, nudge.rs) ──
  meRead: () => call<Known>("me_read"),
  /** What to call them, their birthday ("05-29"), or which program a `word` of theirs is; "" forgets it. */
  meTell: (what: "name" | "birthday" | "word", value: string, word?: string) => call<Known>("me_tell", { what, value, word: word ?? null }),
  /** A day of theirs that they mentioned, in their own words. `wished`: they were wished luck already. */
  meAhead: ({ kind, said, date, time }: Omit<Occasion, "id" | "wished">, wished: boolean) => call<Known>("me_ahead", { kind, said, date, time, wished }),
  meAheadForget: (id: number) => call<Known>("me_ahead_forget", { id }),
  meForget: () => call<Known>("me_forget"),
  /** The island has found the words for what Rust has a moment for ("nudge"): `about` goes to the bubble. */
  nudgeSay: (reason: Nudge, about: string) => call<void>("nudge_say", { reason, about }),
  /** An agent has been waiting for minutes: the processes above it, where it asks in its own window. Null: nobody waits any more. */
  nudgeWaits: (chain: number[] | null) => call<void>("nudge_waits", { chain }),
  /** Who waits for the user in a window of its own, the longest first (ms since 1970), and whether the island has something more pressing: the mascot may go there and knock (knock.rs). */
  knockWaits: (waits: { session: string; since: number }[], pressing: boolean) => call<void>("knock_waits", { waits, pressing }),
  /** What a long run came to, sealed, for the mascot to bring at the next pause (letter.rs); null: nothing any more. */
  letterHas: (letter: { seal: Seal; sessions: string[]; since: number; about: string } | null) => call<void>("letter_has", { letter }),
  /** What a worktree of the project in `folder` would begin with; null where there can be none. */
  launchPlace: (folder: string) => call<LaunchPlace>("launch_place", { folder }),
  /** Starts an agent with a line that was typed to the mascot, as `launchSession` does: only ever at its user's press. Rejects with a sentence to show. */
  launchNote: (wish: LaunchWish) => callOrThrow<{ tree: string | null }>("launch_note", { wish }),
  // ── What starts later, and again (src-tauri/src/planned.rs, src/core/planned.ts) ──
  planned: () => call<Planned[]>("planned"),
  /**
   * Plans one, or changes one that is there; `files`: with what lies in the launcher. `masked`: what looked like a key
   * was left out. Rejects with one of `NOT_PLANNED`, or a sentence to show.
   */
  plannedPut: (asked: Asked, files: boolean) => callOrThrow<{ id: number; all: Planned[]; masked: boolean }>("planned_put", { asked, files }),
  plannedDrop: (id: number) => call<Planned[]>("planned_drop", { id }),
  /** One that comes again rests, or goes on from its next day. */
  plannedPause: (id: number, on: boolean) => call<Planned[]>("planned_pause", { id, on }),
  /** Now, whatever its time is. Rejects as `plannedPut` does. */
  plannedStart: (id: number) => callOrThrow<void>("planned_start", { id }),
  /** That session's page, on the island. */
  sessionShow: (session: string) => call<void>("session_show", { session }),
  /** Whether the user has read it, or it ran out. */
  nudgeHeard: (reason: Nudge, read: boolean) => call<void>("nudge_heard", { reason, read }),
  /** "Not this again", or yes and no to the mornings. */
  nudgeSet: (reason: Nudge, on: boolean) => call<void>("nudge_set", { reason, on }),
  /** Two or three words beside the mascot, without a bubble: it was touched, or something is so for once (chat.rs). */
  chatThought: (what: string) => call<boolean>("chat_thought", { what }),
  /** The bubble asks what goes on; the island's page hears "chat-facts-wanted" and answers with `chatFacts`. */
  chatFactsWanted: () => call<void>("chat_facts_wanted"),
  chatFacts: (facts: string) => call<void>("chat_facts", { facts }),
  // ── The mascot's own mind (muse.rs, src/core/muse.ts) ──
  /** Whether it may think now, and with whom; null: this is no moment for it. */
  museMay: () => call<Answerer & { speaks: boolean }>("muse_may"),
  /** Whether it has a day to look back on, and may do so now. */
  museNight: () => call<boolean>("muse_night"),
  /** Asks whoever thinks for it, for a page of its diary at `night`. Null: nobody could say anything, or something else came first. */
  museAsk: (night: boolean, text: string) => call<string>("muse_ask", { night, text }),
  museRead: () => call<MuseBook>("muse_read"),
  /** Something to remember: the user's own words, which `by` has heard, or something that happened. */
  museKeep: (kind: "said" | "was", text: string, by: string) => call<boolean>("muse_keep", { kind, text, by }),
  /** What was kept just now is taken back. */
  museUnkeep: (text: string) => call<void>("muse_unkeep", { text }),
  museUsed: (ids: number[], told: boolean) => call<void>("muse_used", { ids, told }),
  /** A day is over, and this is its page. */
  musePage: (page: DiaryPage | null) => call<void>("muse_page", { page }),
  /** It has something of its own to say; whether it says it is Rust's to decide. */
  museSay: (text: string) => call<boolean>("muse_say", { text }),
  museHeard: (read: boolean) => call<void>("muse_heard", { read }),
  /** How much the mascot says of its own accord. */
  /** The mascot has a name of its own from now on; "" drops it. */
  chatCalled: (name: string) => call<void>("chat_called", { name }),
  chatLevel: (level: TalkLevel) => call<void>("chat_level", { level }),
  buddyOpenIsland: () => call<void>("buddy_open_island"),
  /**
   * The mascot's page is listening: Rust asks the island ("buddy-ready") to
   * send its mood and colour, so the mascot never emits an event itself.
   */
  buddyReady: () => call<void>("buddy_ready"),
  /** Linux without a compositor: the parts of its window the mascot is drawn in, as `[x, y, width, height]` in physical pixels. */
  buddyShape: (rects: number[][]) => call<void>("buddy_shape", { rects }),
  /**
   * Which parts of its window a page draws, as `[x, y, width, height]` in its own pixels: beside them the mouse
   * goes to what lies under the window (beside.rs). Null: all of it takes the mouse.
   */
  windowParts: (parts: [number, number, number, number][] | null) => call<void>("window_parts", { parts, wide: window.innerWidth }),
  /** The pointer is where the page draws nothing. */
  windowBeside: () => call<void>("window_beside"),
  /**
   * The desktop mascot feels like moving, and `how` (at a walk without it). Rust picks where to, moves its window, and
   * says what to draw meanwhile: `pace` times as fast as at a walk. "peek" and "wake" go nowhere: it only asks whether
   * this is a moment to duck under its window's edge, or to wake from a nap by itself. Null: it stays. `to`: where it
   * heads, for one that is about something (`Heads` in src/baykus/aim.ts); no further than it may go anyway.
   */
  buddyStroll: (how?: string, to?: string) => call<{ side: number; ms: number; flies: boolean; pace: number }>("buddy_stroll", { how, to }),
  /** A hand is on it, or something happened: the stroll is over. */
  buddyHalt: () => call<void>("buddy_halt"),
  /** Where the mouse is from its face, in its own widths (right and up are +), whether somebody types, and whether its user wants quiet. */
  buddyCursor: () => call<[number, number, boolean, boolean]>("buddy_cursor"),
  /** Its menu, at the pointer: a right click on the mascot, on the desktop or on the island. `less`: the system asks for less movement (motion.ts). */
  buddyMenu: (less: boolean) => call<void>("buddy_menu", { less }),
  /** It has drawn itself out of sight: its window may go (presence.rs). */
  /** The door it holds open before an appointment was pressed (agenda/satchel.rs). */
  buddyDoor: () => call<void>("buddy_door"),
  buddyGone: () => call<void>("buddy_gone"),
  /**
   * The user carries it: its window goes with the pointer from now on. True: the page hears of the end (`buddy-dropped`,
   * `buddy-flies`); else it has to find out by itself, and say `buddyDropped`. `less` as for its menu; `grip`: where the
   * mouse has hold of it, in shares of its window; null: it is no mouse, but a finger or a pen.
   */
  buddyLift: (less: boolean, grip: readonly [number, number] | null) => call<boolean>("buddy_lift", { less, grip }),
  /** The page has seen the button come up that carries it, and how fast the mouse went then (a second). The system doesn't always say so (hold.rs). */
  buddyLetGo: (speed: readonly [number, number]) => call<void>("buddy_let_go", { speed }),
  /** Caught in the air, it was let go of without being carried anywhere: it falls on. */
  buddyFall: () => call<void>("buddy_fall"),
  /** The user let go of it. Past a side of the screen it now hides behind that: `past` says how far it was, in its window's widths. */
  buddyDropped: () => call<{ edge: "" | "left" | "right"; past: number; seat: boolean }>("buddy_dropped"),
  /**
   * On its own to behind the nearer edge, home, here beside the pointer, out of the island's way, to what it is to show, or back from there; to the
   * window that waits for its user, to knock, and off it once that is answered. At once if it keeps still (`less` as for its menu). Says what to draw on the way.
   */
  buddyTravel: (place: "edge" | "home" | "here" | "aside" | "show" | "back" | "knock" | "answered", less: boolean) =>
    call<{ side: number; ms: number; flies: boolean }>("buddy_travel", { place, less }),
  /** A press on it where it knocks: the window it stands on comes up. False: it is out for nobody. */
  buddyKnocked: () => call<boolean>("buddy_knocked"),
  /** A press on it with a letter in its hand: that opens. False: it has none. */
  buddyLetter: () => call<boolean>("buddy_letter"),
  // ── The mascot's bubble (src-tauri/src/talk.rs, mind.rs, timers.rs) ──────
  /** A click on the mascot: the bubble opens, or goes. */
  talkToggle: () => call<void>("talk_toggle"),
  /** The mouse is on the mascot: its bubble is made ready, out of sight. */
  talkSoon: () => call<void>("talk_soon"),
  /** The bubble's page is up and hears what it is told. */
  talkReady: () => call<void>("talk_ready"),
  /** How tall it is now, the free margin round it included. `wide`: there is a picture in it to be looked at. */
  talkFit: (height: number, wide: boolean) => call<void>("talk_fit", { height, wide }),
  talkClose: () => call<void>("talk_close"),
  /** It only said something, and the user wants to answer: now it needs the keyboard. */
  talkType: () => call<void>("talk_type"),
  /** Who answers when an AI is asked, and whether the user has said yes to that; null: nobody. */
  mindWho: () => call<Answerer>("mind_who"),
  /** Those who could answer at once: signed in, on this computer, with a key. Whoever has a yes stands first. */
  mindReady: () => call<Omit<Answerer, "agreed">[]>("mind_ready"),
  /** The pictures the system has for the AIs' and agents' programs that are installed here, by the program's name. */
  appPictures: () => call<Record<string, string>>("app_pictures"),
  /** The user has pressed one of them: it answers from now on. */
  mindChoose: (who: Mind) => call<void>("mind_choose", { who }),
  /** The models it has for the user. Rejects with a `Sorry`. */
  mindModels: (who: Mind) => callOrThrow<ModelChoice>("mind_models", { who }),
  /** Starts Ollama, which is on this computer and doesn't run. */
  ollamaStart: () => call<boolean>("ollama_start"),
  /** Asks. The answer comes as `mind` events with this id (`MindNews`). */
  mindAsk: (id: string, text: string, how: AskHow) => call<void>("mind_ask", { id, text, how }),
  mindStop: (id: string) => call<void>("mind_stop", { id }),
  // Keys of the user's own (mind/keys.rs). A key goes in here once and never comes back; each rejects with a `Sorry`.
  /** Keeps a key once its maker has taken it, and lets that maker answer. `address`: where the user's own server is ("own"). */
  keySave: (who: Mind, key: string, address: string) => callOrThrow<ModelChoice>("key_save", { who, key, address }),
  keyForget: (who: Mind) => callOrThrow<void>("key_forget", { who }),
  /** Asked only for the one the user is looking at: the system may ask the user for it. */
  keyThere: (who: Mind) => callOrThrow<boolean>("key_there", { who }),
  // Talking with it (live.rs). Each rejects with a word for why (`endOf` in live.ts).
  /** The wave was pressed: the bubble may have the microphone from now on, and somebody is there to be called. */
  liveOpen: () => callOrThrow<{ id: number; way: Way }>("live_open"),
  /** Has the web view's offer answered. */
  liveCall: (id: number, offer: string, prompt: string, voice: string) => callOrThrow<string>("live_call", { id, offer, prompt, voice }),
  /** The page is there, and so stands the talk. */
  liveStands: (id: number, state: string, works: boolean) => call<void>("live_stands", { id, state, works }),
  /** How loud the two are, for the mascot that talks along. */
  liveLoud: (id: number, user: number, voice: number) => call<void>("live_loud", { id, user, voice }),
  liveEnd: (id: number, why: string) => call<void>("live_end", { id, why }),
  /** "Continue with ChatGPT", for talking. `anew`: OpenAI no longer takes the sign-in there is. How far it is comes as `live-signing`. */
  liveSignIn: (anew: boolean) => call<void>("live_sign_in", { anew }),
  liveSignInStop: () => call<void>("live_sign_in_stop"),
  liveSigning: () => call<LiveSigning>("live_signing"),
  /** Who takes a call as things stand. Takes a moment: a Codex is started for it. */
  liveStanding: () => call<LiveStanding>("live_standing"),
  /** Signs out of what is Nobi's own. `program`: and the Codex that Nobi has fetched goes. False: it couldn't. */
  liveForget: (program: boolean) => call<boolean>("live_forget", { program }),
  /** The bubble opens, and the talk begins. */
  liveBegin: () => call<void>("live_begin"),
  // Speaking instead of typing (dictate.rs).
  /**
   * A box's microphone was pressed. `into`: which box, in its page's own word. Gives who listens: the system's own
   * dictation, which types by itself from now on, or OpenAI, for which the bubble records under `id`. Rejects with a
   * word for why not ("key": OpenAI was chosen and has no key; "nobody": nobody listens on this system) or with what
   * the system said.
   */
  dictateBegin: (into: string) => callOrThrow<{ by: "system" | "openai"; id: number }>("dictate_begin", { into }),
  /** Enough said for `id`: with `keep` it is written down, without it is thrown away. */
  dictateEnd: (id: number, keep: boolean) => call<void>("dictate_end", { id, keep }),
  /** The bubble hands over what it recorded for `id`, in base64, and of which kind it is. The words come as `dictated`. */
  dictateHeard: (id: number, sound: string, kind: string) => call<void>("dictate_heard", { id, sound, kind }),
  /** Which of the page's boxes has the keyboard ("" for none): the shortcut dictates there. */
  dictateAt: (into: string) => call<void>("dictate_at", { into }),
  /** "Try" on the page Voice: for a few seconds the settings window may hear the microphone; false closes it again. */
  liveTry: (on: boolean) => call<void>("live_try", { on }),
  /** The page Voice is on show, or no more: while it is, it is told how loud a talk is (`live-loud`). */
  liveWatch: (on: boolean) => call<void>("live_watch", { on }),
  /** Starts the program the user means; its own name, or null when there is none like it. */
  openApp: (name: string) => call<string>("open_app", { name }),
  /** Whether there is such a program: its own name, or null. Starts nothing. */
  appThere: (name: string) => call<string>("app_there", { name }),
  openSite: (url: string) => call<boolean>("open_site", { url }),
  /** Looks for it on the web, where the user looks for things (Settings). */
  openSearch: (text: string) => call<boolean>("open_search", { text }),
  // What the user gives the mascot (src-tauri/src/given.rs). A file that comes opens the bubble ("talk-open").
  /** A dialog to choose a file, instead of dropping one. */
  givenPick: () => call<void>("given_pick"),
  /** What was copied, on Linux, where a page isn't told of it: words, or a picture in base64. A file comes as one that was dropped. */
  givenPaste: () => call<{ text?: string; png?: string }>("given_paste"),
  /** The words in it. Rejects with "gone", "too_big", "unreadable" or "empty". */
  givenText: (id: string) => callOrThrow<{ text: string; cut: boolean }>("given_text", { id }),
  /** The same for a file that was pasted. Rejects with "other", too: it has no words. */
  givenWords: (name: string, base64: string) => callOrThrow<{ text: string; cut: boolean }>("given_words", { name, base64 }),
  /** The picture itself. Rejects as `givenText` does. */
  givenPicture: (id: string) => callOrThrow<ArrayBuffer>("given_picture", { id }),
  /** The text with "{{key-1}}" where a password or a key stood, and those; null when there are none. */
  /** `text` without what looks like a password in it; null: there is none. Rejects when nobody could look. */
  givenMasked: async (text: string) => (IS_TAURI ? callOrThrow<{ text: string; kept: string[] } | null>("given_masked", { text }) : null),
  givenForget: () => call<void>("given_forget"),
  // "Look at my screen" (src-tauri/src/look.rs). What was taken opens the bubble ("talk-open", "look": core/look.ts `Look`).
  /** Takes a picture of the display the mouse is on, or of that one. */
  lookNow: (display?: number) => call<boolean>("look_now", { display }),
  /** The picture itself. Rejects when another one has taken its place. */
  lookPicture: (id: number) => callOrThrow<ArrayBuffer>("look_picture", { id }),
  /** macOS: opens the page where the user allows it. */
  lookAllow: () => call<boolean>("look_allow"),
  /** It has been put away: Rust remembers nothing of it any more. */
  lookAway: (id: number) => call<void>("look_away", { id }),
  /**
   * The picture on the line is for the agent of this session: the island sends it with the line that stood beside it, or,
   * without one, lays it into the box on that session's page. False: nobody can tell that agent of it.
   */
  sessionGiven: (session: string, name: string, base64: string, line: string) => call<boolean>("session_given", { session, name, base64, line }),
  // The ring on the screen round what an answer speaks of (src-tauri/src/point.rs).
  /** Points at a place in the picture. Rejects with "changed" when something else stands there now, or "not". */
  pointAt: (place: Pointed) => callOrThrow<void>("point_at", { place }),
  pointAway: () => call<void>("point_away"),
  /** The ring's page is there (turn 0), or has drawn that one. */
  ringReady: (turn: number, name: [number, number, number, number] | null) => call<void>("ring_ready", { turn, name }),
  /** What a euro is worth in each currency; null when it doesn't come. */
  rates: () => call<Rates>("rates"),
  timers: () => call<Timer[]>("timers"),
  /** Waits for that from now on; rejects with `until_already`, `until_none` or `until_full`. */
  untilSet: (what: What) => callOrThrow<Until[]>("until_set", { what }),
  untils: () => call<Until[]>("untils"),
  untilStop: (id: number) => call<Until[]>("until_stop", { id }),
  /** Whether a program of that name runs. */
  untilRuns: (name: string) => call<boolean>("until_runs", { name }),
  /** An agent that was waited for is done: `how` is "", "asks" or "failed", `name` its session's. */
  untilOver: (id: number, how: string, name: string) => call<void>("until_over", { id, how, name }),
  timerSet: (text: string, ms: number) => callOrThrow<Timer[]>("timer_set", { text, ms }),
  timerStop: (id: string) => call<Timer[]>("timer_stop", { id }),
  /** Somebody has heard that it ran out: it rings no more. */
  timerOver: (id: string) => call<null>("timer_over", { id }),
  // ── The computer's own controls (src-tauri/src/controls.rs, awake.rs) ─────
  controls: () => call<Controls>("controls"),
  /** Does one thing; false when this computer didn't. */
  control: (deed: ControlDeed) => call<boolean>("control", { deed }),
  // ── What slows it down, and what it has left (src-tauri/src/programs.rs, machine.rs) ──
  programs: () => call<Load>("programs"),
  programShow: (id: number) => call<boolean>("program_show", { id }),
  /** Asks it to end, as its own ✕ would, and waits for a few seconds. */
  programQuit: (id: number) => call<End>("program_quit", { id }),
  machine: () => call<Machine>("machine"),

  /** What keeps the computer awake now; `awake-changed` brings it again. */
  awake: () => call<Awake | null>("awake"),
  // ── The user's ChatGPT account (src-tauri/src/chatgpt.rs) ─────────────────
  chatgptAccount: () => call<ChatGptAccount>("chatgpt_account"),
  /**
   * Opens OpenAI's page in the browser and ends when the user is back. Rejects with words for the
   * user, or with "" when it was called off. `another`: not the account Nobi knows.
   */
  chatgptSignIn: (another: boolean) => callOrThrow<ChatGptAccount>("chatgpt_sign_in", { another }),
  chatgptCancel: () => call<void>("chatgpt_cancel"),
  chatgptSignOut: () => call<ChatGptAccount>("chatgpt_sign_out"),
  /** OpenAI's page for what Nobi has used of the plan, and how much it may. */
  chatgptUsage: () => call<boolean>("chatgpt_usage"),
  // ── Assistant ─────────────────────────────────────────────────────────────
  /**
   * Opens an AI app with the prompt; `prefilled` says it went in the address,
   * `maySendOnOpen` that the app may send it as it opens (absent from older
   * builds: then any prefilled prompt may be on its way).
   */
  assistantOpen: (target: string, prompt: string) =>
    callOrThrow<{ prefilled: boolean; maySendOnOpen?: boolean; app: string | null }>("assistant_open", { target, prompt }),
  /** Targets that have a desktop app on this computer. */
  assistantApps: () => call<{ target: string; name: string }[]>("assistant_apps"),
  /** Answered by whoever answers (`mindWho`), in one piece. Rejects with a `Sorry`. */
  assistantAsk: (text: string) => callOrThrow<string>("assistant_ask", { text }),
  islandKeyboard: (on: boolean) => call<void>("island_keyboard", { on }),
  /** A press on a button that allows. False: the system kept it from the click guard, and the next one will be seen (pipe.rs). */
  pressBegins: () => call<boolean>("press_begins"),
  setAssistantTarget: (target: string) => call<void>("set_assistant_target", { target }),
  /** Grows (positive) or shrinks the desktop mascot by `step` percent. */
  buddyResizeBy: (step: number) => call<void>("buddy_resize_by", { step }),
  buddyResetPosition: () => call<void>("buddy_reset_position"),
  /** While a mascot's size slider is dragged: it shows the size at once; the settings follow when the slider rests. */
  tryMascotSize: (place: "desktop" | "island", percent: number) => call<void>("try_mascot_size", { place, percent }),
  /** Nobi is being met, on the island or in the setup: the mascot stays off the desktop until that is over. */
  welcoming: (on: boolean) => call<void>("welcoming", { on }),
  /** Sends the desktop mascot away: for so many minutes, until the "morning", until it is "called"; or "back". */
  buddyAway: (choice: "15" | "60" | "morning" | "called" | "back") => call<void>("buddy_away", { choice }),
  /**
   * Has the desktop mascot do what its menu offers: go behind the "edge" of the
   * screen, come "home", take a "nap". And what it is told: "hide" (until it is
   * called), "come", do a "trick", "dance".
   */
  buddyDo: (what: "edge" | "home" | "nap" | "hide" | "come" | "trick" | "dance") => call<void>("buddy_do", { what }),

  /**
   * The player that is playing (or paused). Read only while the music card is
   * on, unless `explicit`: the user typed /play, /next or /prev in the
   * assistant. Either way Rust only asks a player that already runs.
   */
  islandMedia: (includeArtwork = false, explicit = false) =>
    call<IslandMedia>("island_media", { includeArtwork, explicit }),
  /** `source`: which player; null leaves it to Rust who is meant. `value`: a place in ms, a speed, or percent louder. */
  islandMediaControl: (source: string | null, action: MediaAction, value?: number, explicit = false) =>
    call<MediaTold>("island_media_control", { source, action, value: value ?? null, explicit }),
  /** The music stops in so many minutes, after this song (0), or not (null). */
  islandMediaStop: (minutes: number | null) => call<IslandMedia>("island_media_stop", { minutes }),
  /** Plays it in Nobi's own window (src-tauri/src/cinema.rs), a player like the others from then on. False: it can't. */
  watchVideo: (video: Video) => call<boolean>("cinema_open", { video }),
  /** `cityId`: the city that is chosen, or another place on the card by where it is ("50.06,19.94"). */
  islandWeather: (cityId: string) => call<import("./forecast").IslandForecast>("island_weather", { cityId }),
  weatherAir: (cityId: string) => call<import("./air").IslandAir>("weather_air", { cityId }),
  weatherKeep: (keep: WeatherKeep) => call<void>("weather_keep", { keep }),
  /** Open-Meteo's page, in the browser: the credit its licence asks for is a link. */
  weatherSource: () => call<boolean>("weather_source"),
  /** Places Open-Meteo knows by a name, for the weather card; null: it didn't answer. */
  weatherFind: (name: string) => call<FoundPlace[]>("weather_find", { name }),
  islandStats: () => call<IslandStats>("island_stats"),
  machineLow: () => call<Low>("machine_low"),
  /** Which card is open ("" for none), one to put away, and the music card's own switch. */
  setIslandCard: ({ open, hide, media }: { open?: string; hide?: string; media?: boolean }) =>
    call<void>("set_island_card", { open, hide, media }),
  /**
   * The agenda. Rejects with `agenda_unreadable` when agenda.json is there but
   * cannot be read: that is not an empty day.
   */
  agendaList: () => callOrThrow<AgendaItem[]>("agenda_list"),
  agendaPut: (item: AgendaItem) => callOrThrow<AgendaItem[]>("agenda_put", { item }),
  agendaDelete: (id: string) => callOrThrow<AgendaItem[]>("agenda_delete", { id }),
  agendaNotice: () => call<AgendaNotice | null>("agenda_notice"),
  agendaNoticeDismiss: () => call<void>("agenda_notice_dismiss"),
  /** An answer to a note as it is now, whatever the page holds: "done", "open", "seen", "tomorrow", or so many minutes. */
  agendaAnswer: (id: string, answer: string) => callOrThrow<AgendaItem[]>("agenda_answer", { id, answer }),
  /** Everything earlier days left undone, moved to today. */
  agendaCarry: () => callOrThrow<AgendaItem[]>("agenda_carry"),
  /** Takes the last change back, if it was about that note. */
  agendaUndo: (id: string) => callOrThrow<AgendaItem[]>("agenda_undo", { id }),
  // ── The calendars the user keeps elsewhere (src-tauri/src/agenda/calendars.rs) ──
  /** What they have from one day on and before another. Somebody looks: what is old is read again, and `calendars-changed` says so. */
  calendarDays: (from: string, to: string) => call<CalendarDays>("calendar_days", { from, to }),
  /** Opens an event's meeting in the browser. */
  eventJoin: (id: string) => call<boolean>("event_join", { id }),
  /** Its reminder was read. */
  eventOver: (id: string) => call<void>("event_over", { id }),
  calendars: () => call<CalendarStanding[]>("calendars"),
  /** Those the desktop has itself (GNOME) and that are not here yet; each is added by its `address` like any other. */
  calendarsOffered: () => call<{ address: string; name: string }[]>("calendars_offered"),
  /** Reads the calendar at a secret address and keeps it. Rejects with a word for what went wrong. */
  calendarAdd: (address: string) => callOrThrow<CalendarStanding[]>("calendar_add", { address }),
  calendarChange: (id: string, name: string, color: number, early: number | null) =>
    callOrThrow<CalendarStanding[]>("calendar_change", { id, name, color, early }),
  calendarRemove: (id: string) => callOrThrow<CalendarStanding[]>("calendar_remove", { id }),
  boot: () => call<BootInfo>("boot"),

  /** `long`: for so many minutes, or until the "morning"; without it, until it is switched off. */
  setDnd: (on: boolean, long: string | null = null) => call<void>("set_dnd", { on, long }),
  /** The island's focus length; the whole settings object is the settings window's alone. */
  setFocusMinutes: (minutes: number) => call<void>("set_focus_minutes", { minutes }),
  /** Whether anybody is on watch: the brake stops nothing while the island is paused (brake.rs). */
  islandPaused: (paused: boolean) => call<void>("island_paused", { paused }),
  quietState: () => call<QuietReason>("quiet_state"),
  /**
   * The user's own sound files (`sounds.rs`). `announce` (the settings window,
   * after the user asks for the folder to be read again) tells the island to
   * read them too.
   */
  customSounds: (announce = false) => call<CustomSounds>("custom_sounds", { announce }),
  /** The voices that speak a language where the web view has none of its own (Linux); empty elsewhere. */
  speechVoices: (lang: string) => call<SpeechVoice[]>("speech_voices", { lang }),
  /** Reads a sentence aloud there. Pitch and rate: 1 is the voice's own. */
  speechSay: (text: string, lang: string, voice: string, pitch: number, rate: number, volume: number) =>
    call<void>("speech_say", { text, lang, voice, pitch, rate, volume }),

  /** Shrink the window down to the invisible wake strip (hidden) or back to full. */
  setCollapsed: (collapsed: boolean) => call<void>("set_collapsed", { collapsed }),
  // ── The island in a hand (src/island/carry.ts, src-tauri/src/carry.rs): `island-at` says where it is ──
  /** It is picked up, held so far from its middle and its upper edge. False where it can't be carried. */
  islandLift: (grip: readonly [number, number], finger: boolean, less: boolean) => call<boolean>("island_lift", { grip, finger, less }),
  /** The page has drawn that step: the window takes it. */
  islandDrawn: (step: number) => call<void>("island_drawn", { step }),
  /** The finger is so far from where it took hold of it, in CSS pixels. */
  islandGoes: (x: number, y: number) => call<void>("island_goes", { x, y }),
  /** Null: the system has taken the press away. */
  islandLetGo: (went: Went | null) => call<void>("island_let_go", { went }),
  /** To where it was picked up. */
  islandBack: () => call<void>("island_back"),
  /** To one of the eight places that have a name, or back to where it was last ("last"). */
  islandPut: (place: IslandPlace | "last") => call<void>("island_put", { place, less: prefersReducedMotion() }),
  /** Off the display it was put on, to the one these words mean. */
  islandScreen: (screen: Settings["screen"]) => call<void>("island_screen", { screen }),
  /** Its own menu, at the pointer; what is chosen there comes back as `island-do`, where it is the page's to do. */
  islandMenu: (open: boolean, less: boolean) => call<void>("island_menu", { open, less }),
  /** The programs that have a window open, for a rule of their own. */
  appsOpen: () => call<{ app: string; name: string }[]>("apps_open"),
  /** What it does over other windows: asked for on the island, once (news-view.ts). */
  islandOver: (over: Settings["islandOver"]) => call<void>("island_over", { over }),
  /** Pushes the island shape in window coordinates; Rust decides click-through. */
  setIslandRect: (x: number, y: number, width: number, height: number) =>
    /** True: the window is cut to it (Linux without a compositing manager). */
    call<boolean>("set_island_rect", { x, y, width, height }),
  /** How many of the display's pixels one of the page's takes (devicePixelRatio): zoom.rs. */
  pageScale: (ratio: number) => call<void>("page_scale", { ratio }),
  reposition: () => call<void>("reposition"),

  /** The user says what they had wanted instead of what the mascot did with a line (misread.rs). It stays on this computer. */
  misreadAdd: (line: string, language: string, got: string, wanted: string) => callOrThrow<void>("misread_add", { line, language, got, wanted }),
  // ── The user's own past sessions, on this computer (src-tauri/src/past.rs, src/core/past.ts) ──
  /** Looks for them, and tells of those there are so far ("past-found", with `run`). Rejects with a sentence to show. */
  pastSearch: (words: PastWord[], run: number) => callOrThrow<PastFound[]>("past_search", { words, run }),
  /** More of the place in one of them. */
  pastMore: (id: number) => call<PastPiece[]>("past_more", { id }),
  /** Takes one up again in the user's terminal, at their press. Rejects with a sentence to show. */
  pastOpen: (id: number) => callOrThrow<void>("past_open", { id }),
  /** None of them is shown any more: Rust forgets them. */
  pastStop: () => call<void>("past_stop"),
  /** Puts back what a command deleted; rejects with `undo_gone` when it is no longer kept. */
  /** `beside`: a file whose name another one has by now goes next to it. */
  undoRestore: (id: string, beside = false) => callOrThrow<TakenBack>("undo_restore", { id, beside }),
  /** Opens a session folder in VS Code (or Explorer / Finder). */
  openFolder: (path: string | null) => call<boolean>("open_folder", { path }),
  /** Raises the terminal/editor window of a session from its process chain. */
  /** Shows the tab or pane the session runs in, where its terminal can, and raises the window. */
  focusSession: (session: string, pids: number[]) => call<boolean>("focus_session", { session, pids }),
  /** "log" | "audit" | "settings" | "claude" | "sounds" | "data" — shown in Explorer / Finder. */
  openLocation: (what: string) => call<boolean>("open_location", { what }),
  /**
   * Asks GitHub for Nobi's latest release, only when the user clicks the button
   * (`update.rs`). Null outside the app.
   */
  updateCheck: () => call<UpdateCheck>("update_check"),
  /** Opens Nobi's releases page in the browser. */
  updateOpen: () => call<boolean>("update_open"),
  /** Where an update stands now; `update-state` tells of every change. */
  updateState: () => call<UpdateState>("update_state"),
  /**
   * Downloads the version the window showed, checks its signature, installs it
   * and starts it. Resolves to whether that began.
   */
  updateInstall: (version: string) => call<boolean>("update_install", { version }),
  /** The user put the island's note about the newer version away. */
  updatePutAway: () => call<void>("update_put_away"),

  quit: () => call<void>("quit_app"),
  /** Opens the settings window, optionally on a tab (genel, claude, prompts, guvenlik, kurallar, bildirimler, gecmis, hakkinda). */
  openSettingsWindow: (tab?: string) => call<void>("open_settings_window", { tab: tab ?? null }),
  /** The island has been opened: the settings window is made ready, out of sight. */
  settingsSoon: () => call<void>("settings_soon"),
  /** Native folder picker; null when cancelled. */
  /** The title bar of the settings goes with the page: light or dark, or as the system has it. */
  settingsTone: (tone: "day" | "night" | null) => call<void>("settings_tone", { tone }),
  pickFolder: (start?: string) => call<string | null>("pick_folder", { start: start ?? null }),
  closeSettingsWindow: () => call<void>("close_settings_window"),
  /** Whether the settings window is on screen (null outside the app). */
  settingsVisible: () => call<boolean>("settings_visible"),
  /** The settings page has drawn itself: whoever has been waiting for the window sees it now. `setup`: with the setup over it. */
  settingsReady: (setup: boolean) => call<void>("settings_ready", { setup }),

  /** Writes to nobi.log in Nobi's data folder, next to the Rust lines. */
  log: (message: string) => call<void>("log_line", { message }),

  // ── Claude Code hooks ─────────────────────────────────────────────────────
  hooksStatus: () => call<HookStatus>("hooks_status"),
  /** Diff to show before anything is written. `install: false` previews removal. */
  hooksPreview: (install: boolean) => callOrThrow<HookPreview>("hooks_preview", { install }),
  /** Writes ~/.claude/settings.json — only after an explicit click on a reviewed diff. */
  hooksApply: (install: boolean, fingerprint: string) =>
    callOrThrow<string>("hooks_apply", { install, fingerprint }),
  /** End-to-end check: settings.json entries, relay on disk, and a real ping. */
  hooksHealth: (provider?: AgentProvider) => call<HealthReport>("hooks_health", provider ? { provider } : undefined),
  /** Null as long as the agents reach Nobi; a change is told with the `out-of-reach` event. */
  outOfReach: () => call<OutOfReach>("out_of_reach"),
  agentHooksStatus: (provider: AgentProvider) => call<AgentHookStatus>("agent_hooks_status", { provider }),
  agentHooksPreview: (provider: AgentProvider, install: boolean) =>
    callOrThrow<AgentHookPreview>("agent_hooks_preview", { provider, install }),
  agentHooksApply: (provider: AgentProvider, install: boolean, fingerprint: string) =>
    callOrThrow<string>("agent_hooks_apply", { provider, install, fingerprint }),

  // ── Prompt review ────────────────────────────────────────────────────────
  /** Rewritten by whoever answers (`mindWho`) for `agent`. Rejects with a `Sorry`. */
  rewritePrompt: (text: string, agent: string) => callOrThrow<string>("rewrite_prompt", { text, agent }),

  // ── The phone (src-tauri/src/phone.rs) ────────────────────────────────────
  // A refusal is a code: shape, token, busy, blocked, offline, refused, store.
  phoneStatus: () => callOrThrow<PhoneStatus>("phone_status"),
  phoneConnect: (token: string) => callOrThrow<PhoneStatus>("phone_connect", { token }),
  phoneCancel: () => callOrThrow<PhoneStatus>("phone_cancel"),
  phoneDisconnect: () => callOrThrow<PhoneStatus>("phone_disconnect"),
  phoneTest: () => callOrThrow<void>("phone_test"),

  // ── Permission requests ───────────────────────────────────────────────────
  /**
   * Rejects with an error code when Rust refuses the decision:
   * `not_pending` (the relay gave up), `hold_required` (plain allow on high risk),
   * `input_not_physical` (no real mouse click behind it), `too_soon` (the card
   * had only just appeared), `hotkey_low_only`, `no_hotkey` (a "hotkey" decision
   * with no real key press behind it), `unknown_decision`.
   */
  approvalDecision: (requestId: string, decision: Decision, opts: DecisionOptions = {}) =>
    callOrThrow<void>("approval_decision", {
      requestId,
      decision,
      opts: {
        message: opts.message ?? null,
        stop: opts.stop ?? false,
        remember: opts.remember ?? false,
        via: opts.via ?? "user",
        anchor: opts.anchor ?? null,
      },
    }),
  /** Answers a question or a plan; `anchor` is the button pressed. */
  approvalRespond: (requestId: string, response: InteractiveResponse, anchor?: Anchor) =>
    callOrThrow<void>("approval_respond", { requestId, response, anchor: anchor ?? null }),
  /**
   * Allows, with one click, the waiting requests the batch row listed (`ids`);
   * Rust skips any that are no longer pending or not low by both levels.
   * Resolves to how many it allowed.
   */
  approvalAllowLow: (anchor: Anchor | undefined, ids: string[]) =>
    callOrThrow<number>("approval_allow_low", { anchor: anchor ?? null, ids }),
  /**
   * "The card is up or queued" — until this lands the relay only waits a moment.
   * A repeat (a reloaded island putting its cards back) changes nothing.
   * Resolves to false when Rust no longer waits for the request (this came too
   * late, or the request is over): the card has to go. Null in the browser.
   */
  approvalAck: (requestId: string) => call<boolean>("approval_ack", { requestId }),
  /**
   * Nobody will act on this here — Claude Code asks in the terminal right away.
   * `expired`: the card's countdown ran out on the island.
   */
  approvalDecline: (requestId: string, reason: "terminal" | "paused" | "busy" | "resolved" | "expired" = "terminal") =>
    call<void>("approval_decline", { requestId, reason }),

  // ── Risk & rules ──────────────────────────────────────────────────────────
  /** Scores and rule-checks a request; `draft` tests unsaved settings. */
  rulesTest: (tool: string, input: Record<string, unknown>, cwd: string, draft?: Settings) =>
    call<Evaluation>("rules_test", { tool, input, cwd, draft: draft ?? null }),
  riskCategories: () => call<CategoryInfo[]>("risk_categories"),

  // ── History ───────────────────────────────────────────────────────────────
  auditQuery: (filter: AuditFilter) => call<AuditPage>("audit_query", { filter }),
  auditStats: (days: number) =>
    call<AuditStats>("audit_stats", { days, tzOffsetMin: new Date().getTimezoneOffset() }),
  auditClear: () => callOrThrow<void>("audit_clear"),
  /** Every project in the history with its request count, most frequent first. */
  auditProjects: () => call<[string, number][]>("audit_projects"),
  /** Opens a save dialog; exports everything matching (no page cap). Resolves to the path, or null if cancelled. */
  auditExport: (filter: AuditFilter, format: "csv" | "json") =>
    callOrThrow<string | null>("audit_export", { filter, format, tzOffsetMin: new Date().getTimezoneOffset() }),

  // ── Settings file ─────────────────────────────────────────────────────────
  settingsExport: () => callOrThrow<string | null>("settings_export"),
  /** Null: no file was picked. `asks`: it guards less in these ways, and waits for `settingsImportGo`. */
  settingsImport: () => callOrThrow<{ done: Replaced } | { asks: { looser: Looser[] } } | null>("settings_import"),
  /** The file that waits is taken over: `all` of it, or without what guards less. */
  settingsImportGo: (all: boolean) => callOrThrow<Replaced>("settings_import_go", { all }),
  /** Back to the settings before the last import or reset. */
  settingsBack: () => callOrThrow<Replaced>("settings_back"),
  rulesExport: () => callOrThrow<string | null>("rules_export"),
  /** The rules of a picked file, not added yet: ids empty, the ones that loosen switched off. */
  rulesImportRead: () => callOrThrow<UserRule[] | null>("rules_import_read"),
  settingsReset: () => call<Replaced>("settings_reset"),

  // ── Notifications & hotkeys ───────────────────────────────────────────────
  /**
   * A desktop notification, if settings allow it right now. `islandVisible`:
   * the open island already shows this event (the compact pill does not count;
   * see `showsSession` in state.ts).
   */
  /** `cardOpens`: the island opens on the very thing now. */
  notify: (kind: NotifyKind, title: string, body: string, islandVisible: boolean, cardOpens = false) =>
    call<boolean>("notify", { kind, title, body, islandVisible, cardOpens }),
  /** What became of each shortcut; a change is told with the `hotkeys-changed` event. */
  hotkeysStatus: () => call<HotkeyStatus[]>("hotkeys_status"),
};

/**
 * Commands only the island calls (the window permissions let no other window
 * call them). Kept off `Bridge`, which the settings window takes whole as
 * its own api (and mocks in the browser preview).
 */
/** A session of Claude Code's that ran before Nobi did (standing.rs): what an event of it would say, and how it stands. */
export interface StandingSession {
  session_id: string;
  cwd: string;
  nobi_title: string;
  entrypoint: string;
  term_program: string;
  wt_session: string;
  vscode_pid: string;
  nobi_parents?: { pid: number; name: string }[];
  status: "busy" | "waiting" | "idle";
  /** Since when, in ms. */
  since: number | null;
}

/** A session somebody looks at, for what it left running (running.rs). */
export interface LookAt {
  session: string;
  /** What its agent says it has in the back; null from one that doesn't say. */
  tasks: { id: string; command: string }[] | null;
  /** Its turn is over. */
  over: boolean;
}

/** A command or a server that goes on after its agent's turn. */
export interface Left {
  /** Stands for its process; 0 where only the agent knows of it. */
  id: number;
  /** What the agent calls it, "" for what it doesn't know of. */
  task: string;
  command: string;
  /** Those that `localhost` leads to, the smallest first. */
  ports: number[];
  /** When it began, in ms; 0: nobody knows. */
  since: number;
  /** It can be ended from here. */
  stop: boolean;
}

/** One that is being stopped; `unread`: what it won't get to any more. */
export interface Stopping {
  session: string;
  unread: string[];
}

export type CompactWay = "asks" | "types" | "copies";

export const IslandBridge = {
  /** The sessions that run already; of `known`, which still do. */
  sessionsStanding: (known: { id: string; pid: number; at: number }[]) =>
    call<{ sessions: StandingSession[]; alive: string[] }>("sessions_standing", { known }),
  // The shelf (src-tauri/src/shelf.rs), whose things have a number each.
  shelfTiles: () => call<Tile[]>("shelf_tiles"),
  /** Those that aren't there any more. */
  shelfGone: () => call<string[]>("shelf_gone"),
  shelfPutAway: (ids: string[]) => call<void>("shelf_put_away", { ids }),
  /** The mascot's bubble opens with it. */
  shelfAsk: (id: string) => call<void>("shelf_ask", { id }),
  /** The mouse takes these out of the island. True once another program has taken them. */
  shelfDrag: (ids: string[]) => call<boolean>("shelf_drag", { ids }),
  /** Opens a file a session changed in the editor (or shows it in the file manager). */
  openChangedFile: (path: string) => invoke<boolean>("open_changed_file", { path }).catch(() => false),
  /** The agents on this computer that can be started from here; none where none was found. */
  launchAgents: () => call<LaunchAgent[]>("launch_agents"),
  /** The same, once the user's own shell was asked as well. */
  launchLook: () => call<LaunchAgent[]>("launch_look"),
  /** Opens its maker's page on how it is installed. */
  launchGet: (agent: string) => call<boolean>("launch_get", { agent }),
  /**
   * Opens the user's terminal with an agent, the prompt its first message when there is one, and says the name of
   * the worktree it got. Rejects with a sentence to show.
   */
  launchSession: (wish: LaunchWish) => callOrThrow<{ tree: string | null }>("launch_session", { wish }),
  /** The launcher is open now, or no longer: what is dropped on the island goes along with the message. Says what lies there. */
  launchFiles: (open: boolean) => call<LaunchFile[]>("launch_files", { open }),
  launchFilesPick: () => call<void>("launch_files_pick"),
  /** A pasted file, in base64. Without one Rust looks what was copied, and returns it where it is words. */
  launchFilesPaste: (name?: string, base64?: string) => call<string>("launch_files_paste", { name, base64 }),
  launchFilesDrop: (id: string) => call<void>("launch_files_drop", { id }),
  /** One that is planned is being changed: what goes along with it lies in the launcher from now on. */
  plannedFiles: (id: number) => call<void>("planned_files", { id }),
  /** The session of the run that began at `at`. */
  plannedHeard: (id: number, at: number, session: string) => call<void>("planned_heard", { id, at, session }),
  /** The turn of that run is over; `seal` is "" where nobody knows how, `failed`: nothing came of it. */
  plannedOver: (id: number, at: number, seal: Seal | "", failed: boolean, says: string) => call<void>("planned_over", { id, at, seal, failed, says }),
  /** The turn of a session is over that something waits for, since `at`; `done`: as it should be. */
  plannedAfter: (session: string, done: boolean, at: number) => call<void>("planned_after", { session, done, at }),
  /** The limit that one waits for is over at another time than was known. */
  plannedLimit: (id: number, at: number) => call<void>("planned_limit", { id, at }),
  /**
   * How a turn has ended, in one line, for the phone; Rust says whether it goes (phone.rs). `asks`: it has ended with a
   * question, which can be answered there by whoever works from there.
   */
  phoneDone: (line: string, session: string, asks: { project: string; agent: string; says: string } | null) =>
    call<void>("phone_done", { session, line, asks }),
  /** What Rust has asked for with `phone-asks`, for whoever works from the phone (island/phone.ts). */
  phoneTells: (ask: number, tells: unknown) => call<void>("phone_tells", { ask, tells }),
  /** The bounds the user gave the task of this session, and when it began (bounds.rs); null: none. */
  boundsOf: (session: string) => call<(import("./bounds").Bounds & { at: number }) | null>("bounds_of", { session }),
  /** Which of the files its turn changed lie outside of them; their names begin at `at`. */
  boundsCrossed: (session: string, at: string, files: string[]) => call<string[]>("bounds_crossed", { session, at, files }),
  /** What the user wants remembered of the project a folder is in (project_notes.rs). */
  projectNotes: (cwd: string) => call<{ text: string }>("project_notes", { cwd }),
  /** Writes it anew. `masked`: something in it looked like a key; `cut`: it was too long. */
  projectNotesSet: (cwd: string, text: string) => callOrThrow<{ text: string; masked: boolean; cut: boolean }>("project_notes_set", { cwd, text }),
  projectNotesExport: (cwd: string) => callOrThrow<string | null>("project_notes_export", { cwd }),
  /** A text without what looks like a key or a password in it; null when there is none (given.rs). */
  givenMasked: (text: string) => call<{ text: string; kept: string[] }>("given_masked", { text }),
  // ── What came of a turn (snap.rs, checks.rs, clash.rs) ──
  /** The folder is taken as it is, for a turn that begins. False: there is nothing to take. `late`: with a call that is on its way already. */
  turnBegins: (session: string, cwd: string, late: boolean) => call<boolean>("turn_begins", { session, cwd, late }),
  turnEnds: (session: string) => call<Turned>("turn_ends", { session }),
  /** Stands for the folder's content at this moment of the turn; null: nobody can tell. */
  turnMark: (session: string) => call<string | null>("turn_mark", { session }),
  /** Whether the folder still is as the turn left it. */
  turnNow: (session: string) => call<Now>("turn_now", { session }),
  /** Files as they were before the turn, or, with `again`, as it left them; never over what was written since. */
  turnRestore: (session: string, files: string[], again: boolean) => call<Given>("turn_restore", { session, files, again }),
  /** The same for one part of a file's change, the `part`th its diff shows. False: the file is another since. */
  turnRestorePart: (session: string, file: string, part: number, again: boolean) => call<boolean>("turn_restore_part", { session, file, part, again }),
  turnForget: (session: string) => call<void>("turn_forget", { session }),
  /** What a worktree has of its own, into the project's own folder; `back`: out of it again. Null: there is no such worktree. */
  treeBring: (cwd: string, back: boolean) => call<Given>("tree_bring", { cwd, back }),
  treeClashes: (cwd: string) => call<Clashes>("tree_clashes", { cwd }),
  checksOf: (cwd: string) => call<Checks>("checks_of", { cwd }),
  /** Rejects with a word for why not: "line", "shell", "program", "project", "many". */
  checkAdd: (cwd: string, line: string) => callOrThrow<Checks>("check_add", { cwd, line }),
  checkRemove: (cwd: string, id: string) => call<Checks>("check_remove", { cwd, id }),
  /** A check's button is there, or gone: a press on it has to be a person's. */
  checksWait: (on: boolean) => call<void>("checks_wait", { on }),
  checkRun: (session: string, ids: string[], anchor: Anchor) => callOrThrow<Ran[]>("check_run", { session, ids, anchor }),
  checkStop: (session: string) => call<void>("check_stop", { session }),

  // ── From a finished turn to a tidy desk (finish.rs). What rejects does so with a `Sorry` of core/finish.ts. ──
  /** Where the work stands; `task` and `agent`: what a new branch is called after. Null: there is no repository. */
  finishLook: (session: string, cwd: string, task: string, agent: string) => call<Stand>("finish_look", { session, cwd, task, agent }),
  /** What a commit could have, as it lies there now: a press commits that, and nothing that came since. */
  finishFiles: (session: string, cwd: string) => callOrThrow<Work>("finish_files", { session, cwd }),
  /** Nobody will press for what was shown. */
  finishClose: (session: string) => call<void>("finish_close", { session }),
  /** A button of these is there, or gone: a press on it has to be a person's. */
  finishWaits: (on: boolean) => call<void>("finish_waits", { on }),
  /** `branch`: one that is made for it. */
  finishCommit: (session: string, ticked: Ticked, branch: string | null, message: string, anchor: Anchor) =>
    callOrThrow<{ commit: string; files: number }>("finish_commit", { session, ticked, branch, message, anchor }),
  /** The message, by whoever answers (`mindWho`). `diff`: the changes go along, not only their names and lines. Rejects with a `Sorry` of this file. */
  finishWords: (session: string, ticked: Ticked, diff: boolean) => callOrThrow<string>("finish_words", { session, ticked, diff }),
  /**
   * The same step as a line for the user's terminal, which stands in `cwd`: a commit of these files, or with null the push.
   * Null: a name in it doesn't go into one.
   */
  finishLine: (cwd: string, place: string, ticked: string[] | null, branch: string | null, message: string) =>
    call<string>("finish_line", { cwd, place, ticked, branch, message }),
  /** Where a pull request of this branch would go: asks the server, through gh. */
  finishTarget: (cwd: string) => callOrThrow<Aim>("finish_target", { cwd }),
  /** `head`: the commit whose history was shown. `branch`: one that is made for it. */
  finishPush: (session: string, cwd: string, head: string, branch: string | null, anchor: Anchor) =>
    callOrThrow<void>("finish_push", { session, cwd, head, branch, anchor }),
  finishOpen: (cwd: string, head: string, draft: PullDraft, anchor: Anchor) => callOrThrow<Pull>("finish_open", { cwd, head, draft, anchor }),
  /** How the pull request of this branch stands now; `atOnce`: not only what was heard a moment ago. */
  finishPull: (cwd: string, atOnce: boolean) => call<Pull>("finish_pull", { cwd, atOnce }),
  /** Opens a page in the browser. False: there is none. */
  finishPage: (cwd: string, what: "pull" | "compare" | "check", check?: string) => call<boolean>("finish_page", { cwd, what, check }),
  /** The address of a check's page, or the pull request's, for a message to the agent. */
  finishAddress: (cwd: string, check?: string) => call<string>("finish_address", { cwd, check }),
  /** Nobody need look after this pull request any more. */
  finishForget: (cwd: string) => call<void>("finish_forget", { cwd }),
  /** Back to the branch everybody works on, and the merged one goes. Says which that is. */
  finishTidy: (session: string, cwd: string, anchor: Anchor) => callOrThrow<string>("finish_tidy", { session, cwd, anchor }),
  finishStop: (cwd: string) => call<void>("finish_stop", { cwd }),

  /** The worktree of Nobi's that a session's folder is in. */
  worktreeOf: (folder: string) => call<Worktree>("worktree_of", { folder }),
  /** What is in it that nothing else has: files in no commit, and commits on no other branch. */
  worktreeLook: (path: string) => call<{ files: number; commits: number }>("worktree_look", { path }),
  /** Takes one away; `sure`: the user has said yes to what goes with it (`GivenBack.print`). Rejects with a sentence to show. */
  worktreeGiveBack: (path: string, sure?: string) => callOrThrow<GivenBack>("worktree_give_back", { path, sure }),
  /** One that was to go once nobody works in it stays after all. */
  worktreeKeep: (path: string) => call<void>("worktree_keep", { path }),
  /**
   * Hands a message to a session's agent: typed into its terminal, or queued for its
   * next step (with the id to take it back by); or it stands in the terminal's own box
   * now, for the user to send (`filled`, after their Escape). Rejects with `not_listening` when it
   * can be neither, and with `too_many` while enough of them wait. `after`: for when the turn that runs is over, and until
   * then queued. `files`: of what lies in the session's box, what goes
   * along; `file_gone` where one of them is no longer there. Then the text for the clipboard comes from Rust (`copies`).
   */
  sessionTell: (session: string, text: string, files: string[] = [], after = false) =>
    callOrThrow<{ way: "typed" | "queued" | "filled" | "copies"; id: number | null; text?: string }>("session_tell", { session, text, files, after }),
  // What goes along with it (enclosed.rs). Each is known by its number; where it lies only Rust knows.
  /**
   * The page of this session is open now, or that of none: what is dropped on the island goes along with its message. Says
   * what lies in its box; null where its agent takes nothing.
   */
  sessionFiles: (session: string | null) => call<Enclosed[]>("session_files", { session }),
  sessionFilesPick: (session: string) => call<void>("session_files_pick", { session }),
  /** A pasted file, or a picture of the screen, in base64. Without one Rust looks what was copied, and returns it where it is words. */
  sessionFilesPaste: (session: string, name?: string, base64?: string) => call<{ words?: string; id?: string }>("session_files_paste", { session, name, base64 }),
  sessionFilesDrop: (session: string, id: string) => call<void>("session_files_drop", { session, id }),
  /** The picture as its user has marked it stands in its place; its new number. */
  sessionFilesMark: (session: string, id: string, base64: string, mime: string) => call<string>("session_files_mark", { session, id, base64, mime }),
  /** The picture itself. Rejects with `gone`, `large` or `broken` where a page can't show it. */
  sessionFilesPicture: (session: string, id: string) => callOrThrow<ArrayBuffer>("session_files_picture", { session, id }),
  // The pictures a session's turn has made (made.rs), by number: no page names a file.
  /** Those of the turn that is over, the last one first. */
  turnPictures: (session: string) => call<Made[]>("turn_pictures", { session }),
  /** One as it is, or as it was before the turn. Rejects with `gone`, `large` or `broken` where a page can't show it. */
  turnPicture: (session: string, id: string, before: boolean) => callOrThrow<ArrayBuffer>("turn_picture", { session, id, before }),
  /** Shows it in its folder; false when it is no longer there. */
  turnPictureShow: (session: string, id: string) => call<boolean>("turn_picture_show", { session, id }),
  /** Looks at the screen for it; what was seen comes as `session-look`. False: somebody else is looking just now. */
  sessionLook: (display?: number) => call<boolean>("session_look", { display }),
  /**
   * What would let a message go straight into a Claude Code that waits: `renew` the connection, `reload` the
   * session's plugins, or `restart` it. Null when it does, or when nothing the user can do would change it;
   * undefined where there is no Rust to ask.
   */
  sessionShut: async (session: string) => (IS_TAURI ? call<"renew" | "reload" | "restart">("session_shut", { session }) : undefined),
  /** What each of these sessions left running, in their order; null where there is no Rust to ask. */
  sessionsLeft: (sessions: LookAt[]) => call<Left[][]>("sessions_left", { sessions }),
  /** Opens the port of something a session left running in the browser; false when nothing listens there any more. */
  sessionLeftOpen: (session: string, id: number, port: number) =>
    call<boolean>("session_left_open", { session, id, port }),
  /** Ends it, and waits a few seconds for what comes of that. */
  sessionLeftStop: (session: string, left: Left) =>
    call<End>("session_left_stop", { session, id: left.id, task: left.task }),
  /**
   * Which way "Compact" goes for a session: its agent does it at once, it is typed into the terminal, or the
   * user pastes the command there. Undefined where there is no Rust to ask.
   */
  sessionCompacts: async (session: string) => (IS_TAURI ? call<CompactWay>("session_compacts", { session }) : undefined),
  /** `stands`: the command may stand in the terminal's box, not sent. `no`: it is the user's to type. */
  sessionCompact: (session: string) => call<"began" | "stands" | "no">("session_compact", { session }),
  /** Takes back a message its agent hasn't read; false when it has. */
  sessionUntell: (session: string, id: number) => call<boolean>("session_untell", { session, id }),
  /** A text that gives agents orders is fine: no session is held to it any more. */
  textFine: (id: string) => call<void>("text_fine", { id }),
  /** Stops a session's agent, or every one that works; `unread`: what they won't get to any more. */
  sessionStop: (session: string | null) => call<Stopping[]>("session_stop", { session }),
  /** "Other folder…": the system's folder picker; null when nothing was chosen. */
  launchPickFolder: (start: string | null) => call<string | null>("launch_pick_folder", { start }),
  /**
   * A card just became the front, clickable one. Rust refuses an allow
   * that comes too soon after this (`too_soon`), so a click meant for the card
   * before can never land on this one.
   */
  approvalShown: (requestId: string) => call<void>("approval_shown", { requestId }),
  /**
   * Every request still waiting for an answer, as the `hook` event carried it:
   * the island re-adds the cards when it (re)loads.
   */
  approvalPending: () => call<Record<string, unknown>[]>("approval_pending"),
  /** The first start's request, which nobody made (practice.rs). Resolves once it is over; rejects when it can't come now. */
  firstRequest: () => callOrThrow<void>("first_request"),
  /** It has been seen, or an agent's own came first: it never comes again. */
  firstSeen: () => call<void>("first_seen"),
  // What scripts and agents say (src-tauri/src/said.rs); `said` tells of every change.
  saidNow: () => call<Said[]>("said_now"),
  /** The user's answer. False: the question no longer waits. */
  saidAnswer: (id: number, answer: SaidAnswer) => call<boolean>("said_answer", { id, answer }),
  /** Puts a line away, or a question without an answer. */
  saidAway: (id: number) => call<void>("said_away", { id }),
  /** This page is there and works: the answer to `alive`, asked when a request was not taken (revive.rs). */
  alive: () => call<void>("alive"),
  /**
   * Why it is quiet right now; rejects when Rust could not be asked, so a failed
   * call is never mistaken for "not quiet" (the island's 60 s check).
   */
  quietNow: () => callOrThrow<QuietReason>("quiet_state"),
  /**
   * Last week's recap from the history (`island_recap`): null while the history
   * is off, outside the app, or when `dayStarts` aren't the week's eight local
   * midnights (recap.ts `lastWeek`).
   */
  recap: (dayStarts: number[], tzOffsetMin: number) =>
    call<unknown>("island_recap", { dayStarts, tzOffsetMin }).then(asRecap),
  /**
   * Asks where to keep the recap's picture and writes it there
   * (`island_recap_save`): the path, or null when the dialog was cancelled.
   * Rejects when the file could not be written or isn't a PNG.
   */
  saveRecapImage: (week: string, png: string) => callOrThrow<string | null>("island_recap_save", { week, png }),
};

export async function onEvent<T>(name: string, handler: (payload: T) => void) {
  if (!IS_TAURI) return () => {};
  return listen<T>(name, (e) => handler(e.payload));
}

/** How something stands in Rust, now and from then on. It is asked once a change would be heard; what is heard then is newer. */
export async function follow<T>(name: string, ask: () => Promise<T | null>, now: (value: T | null) => void): Promise<void> {
  let heard = false;
  await onEvent<T | null>(name, (value) => {
    heard = true;
    now(value);
  });
  void ask().then((value) => {
    if (!heard) now(value);
  });
}
