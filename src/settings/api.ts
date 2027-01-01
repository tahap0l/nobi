// The settings window talks to Rust through `api`, which is the real Bridge
// inside Nobi. In a plain browser under `npm run dev` it is swapped for an
// in-memory mock (dynamic import, so production builds never contain it).
//
// A few commands the settings window uses changed shape (hook previews that may
// have no backup, save errors that must be shown, the CSV separator, the rule
// pattern check…). They are declared here, for this window only, so the island's
// Bridge stays as it is and the mock in mock.ts implements exactly this surface.

import { invoke } from "@tauri-apps/api/core";
import {
  Bridge,
  IS_TAURI,
  onEvent,
  type AgentProvider,
  type AuditEntry as CoreAuditEntry,
  type AuditFilter,
  type AuditStats,
  type BootInfo as CoreBootInfo,
  type DeletedFiles,
  type HealthReport as CoreHealthReport,
  type HookPreview as CoreHookPreview,
  type HookStatus as CoreHookStatus,
  type KnownAgent,
  type Replaced,
  type RiskLevel,
} from "../core/bridge";
import type { Far } from "../core/far";
import type { PlanReading, PlanSource } from "../core/plans";
import type { RuleMode, Settings, UserRule } from "../core/settings-model";
import { localDayStarts } from "./days";
import { t } from "./i18n";

/**
 * A reviewed diff for ~/.claude/settings.json (or an agent's hooks.json). Rust
 * keeps exactly what was previewed under `fingerprint` and writes only that.
 * `backup` is null when there is no file yet, so nothing needs backing up.
 */
export type HookPreview = Omit<CoreHookPreview, "backup"> & { backup: string | null };

/** Who owns Claude Code's status line in settings.json. */
export type StatusLineOwner = "ours" | "shared" | "foreign" | "none";

/** `statusLine` is set by Rust for Claude Code; a foreign one is never "missing". */
export type HealthReport = Omit<CoreHealthReport, "statusLine"> & { statusLine?: StatusLineOwner };

/**
 * `settingsLoadError`: settings.json could not be used as it was at start —
 * Rust's own words (localised): what failed, which values kept their defaults
 * when only some could be read, where a copy of the file is, what to do.
 */
export type BootInfo = Omit<CoreBootInfo, "settingsLoadError" | "holdApprovals"> & {
  settingsLoadError?: string | null;
  /**
   * Whether the island may approve a request that needs a hold (HIGH and
   * CRITICAL). False on Linux, where those are approved in the terminal.
   * Absent from older builds.
   */
  holdApprovals?: boolean;
};

/**
 * A history entry as audit.rs writes it. `engineLevel`: the risk engine's own
 * level, present when a rule changed it. `categories`: the findings' ids,
 * in the order of `labels`, which are kept in the language of the day they were
 * recorded; entries from before ids were kept have labels only.
 */
export type HistoryEntry = CoreAuditEntry;

export interface HistoryPage {
  entries: HistoryEntry[];
  total: number;
  /** A history file is there but couldn't be read: the page holds only what could be (audit.rs). */
  unreadable?: string;
  /** The last decision couldn't be written to the history (cleared by the next that could). */
  writeError?: string;
}

/**
 * `gitBashOnly` (Windows only): no spelling of the relay's path runs in both
 * Git Bash and PowerShell, so the hooks are written for Git Bash and run only
 * where Claude Code uses it (hooks.rs `git_bash_only`).
 */
export type HookStatus = Omit<CoreHookStatus, "gitBashOnly"> & { gitBashOnly?: boolean };

/** Payload of the `settings-warning` event: something that did not apply (e.g. autostart). */
export interface SettingsWarning {
  code: string;
  detail?: string | null;
}

export type CsvSeparator = "," | ";";

/** A rule for what the user has answered the same way every time. */
export interface RuleSuggestion {
  id: string;
  rule: UserRule;
  times: number;
  /** Some of the requests it was made from, when they weren't all the same. */
  examples: string[];
}

/** A request a session may make again without asking (rules.rs `Grant`). In memory only: it ends with the session. */
export interface SessionGrant {
  id: string;
  tool: string;
  target: string;
  /** The folder it holds in; "" for a file, which says itself where it is. */
  folder: string;
  /** It is for editing any file in `folder`: no tool, no target. */
  edits: boolean;
  level: RiskLevel;
  /** It was asked for outside the sandbox. */
  unsandboxed: boolean;
  /** When it was given, milliseconds. */
  at: number;
}

/** How `nobi` is called on this computer (src-tauri/src/command.rs). */
export interface CommandHow {
  /** What a line begins with. */
  call: string;
  /** Nobi's program as a word of an agent's line, which keeps it. */
  program: string;
  /** The link that makes `nobi` enough; null where there is none to make. */
  link: { at: string; there: boolean } | null;
}

/** How the line to another machine stands (src-tauri/src/far/keeper.rs `Word`), and why there is none (far/child.rs `Why`). */
export const FAR_LINE = ["off", "calling", "on", "taken", "busy"] as const;
export const FAR_WHY = [
  "away", "unknown", "changed", "refused", "silent", "settings", "noRelay", "oldRelay", "stopped", "noEngine", "noSsh", "notLinux",
] as const;
export type FarWhy = (typeof FAR_WHY)[number];

/** A machine of the user's, or a container (src-tauri/src/far.rs `Row`). */
export interface FarRow extends Far {
  on: boolean;
  stands: (typeof FAR_LINE)[number] | FarWhy;
  /** The relay there is older than the ones that come with this Nobi. */
  old: boolean;
  /** Its agents that are connected. */
  agents: (KnownAgent | "claude")[];
  /** Something of Nobi's is there. */
  there: boolean;
}

/** One that could be picked; `folder`: what a dev container was made for. */
export interface FarOffer extends Far {
  folder: string | null;
}

/** An agent there, as `AgentHookStatus` says it of one here. */
export interface FarAgent {
  id: KnownAgent | "claude";
  found: boolean;
  installed: boolean;
  stale: boolean;
  settingsPath: string;
  events: string[];
  readError: string | null;
}

/** What a look at a machine comes to (far/setup.rs `Looked`). */
export interface FarLooked {
  /** Why nobody could look. */
  why: FarWhy | null;
  /** A Nobi runs there, whose business its agents are. */
  own: boolean;
  old: boolean;
  /** Something can be connected: a relay is there, or there is one to put there. */
  can: boolean;
  agents: FarAgent[];
}

/** `relay`: it goes along, to this place. */
export type FarPreview = HookPreview & { relay: { path: string; bytes: number } | null };

async function invokeOrThrow<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!IS_TAURI) throw new Error(t("common.onlyInApp"));
  return invoke<T>(cmd, args);
}

/** Like the Bridge's own calls: null outside Nobi, or when Rust fails (logged). */
async function invokeOrNull<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!IS_TAURI) return null;
  try {
    return await invoke<T>(cmd, args);
  } catch (err) {
    console.error(`[nobi] ${cmd} failed`, err);
    return null;
  }
}

/** The commands whose shape differs from the Bridge, or that only this window uses. */
const settingsCommands = {
  /** The island's launcher comes up with one that is planned, to be changed; null: with a new one. */
  plannedShow: (id: number | null) => invokeOrNull<void>("planned_show", { id }),
  /** Resolves to the settings Rust kept; rejects with `save_failed: …` or `settings_unreadable`. */
  saveSettings: (settings: Settings) => invokeOrThrow<Settings>("save_settings", { settings }),
  boot: () => Bridge.boot() as Promise<BootInfo | null>,
  hooksStatus: () => Bridge.hooksStatus() as Promise<HookStatus | null>,
  /** A page of the history; null outside Nobi or when Rust fails (logged). */
  auditQuery: (filter: AuditFilter) => Bridge.auditQuery(filter) as Promise<HistoryPage | null>,
  /**
   * Back to the defaults. Rust puts them in effect (and says so with
   * `settings-changed`) before it saves them, so a failed save rejects with
   * `save_failed: …` or `settings_unreadable` while the defaults already apply.
   */
  settingsReset: () => invokeOrThrow<Replaced>("settings_reset"),
  /**
   * Totals for the last `days` days in per-day buckets: `dayStarts` are
   * the local midnights, days + 1 of them, oldest first (days.ts). Rust buckets
   * by them when they are valid and by `tzOffsetMin` otherwise.
   */
  auditStats: (days: number, dayStarts: number[] = localDayStarts(days)) =>
    invokeOrNull<AuditStats>("audit_stats", { days, tzOffsetMin: new Date().getTimezoneOffset(), dayStarts }),
  /** Diff to show before anything is written. Rejects with `relay_missing` when installing without a relay. */
  hooksPreview: (install: boolean) => invokeOrThrow<HookPreview>("hooks_preview", { install }),
  /** Writes exactly the previewed content; resolves to the backup path (null: there was no file). */
  hooksApply: (install: boolean, fingerprint: string) =>
    invokeOrThrow<string | null>("hooks_apply", { install, fingerprint }),
  hooksHealth: (provider?: AgentProvider) => Bridge.hooksHealth(provider) as Promise<HealthReport | null>,
  agentHooksPreview: (provider: AgentProvider, install: boolean) =>
    invokeOrThrow<HookPreview>("agent_hooks_preview", { provider, install }),
  agentHooksApply: (provider: AgentProvider, install: boolean, fingerprint: string) =>
    invokeOrThrow<string | null>("agent_hooks_apply", { provider, install, fingerprint }),
  /** The system's file dialog, for the settings file of a tool Nobi has no name for. */
  agentFilePick: () => invokeOrNull<string>("agent_file_pick"),
  /** Opens a save dialog; exports everything matching. Resolves to the path, or null if cancelled. */
  auditExport: (filter: AuditFilter, format: "csv" | "json", separator: CsvSeparator = ",") =>
    invokeOrThrow<string | null>("audit_export", {
      filter,
      format,
      tzOffsetMin: new Date().getTimezoneOffset(),
      separator,
    }),
  /** What agents' commands deleted and Nobi keeps, newest first. */
  /** What the mascot remembers and has written (muse.rs); `what`: "kept" or "page", and which; null: all of them. */
  museForget: (what: "kept" | "page", id: number | null) => invokeOrThrow<void>("muse_forget", { what, id }),
  museShare: () => invokeOrThrow<void>("muse_share"),
  misreadCount: () => invokeOrNull<number>("misread_count"),
  misreadExport: () => invoke<string | null>("misread_export"),
  misreadForget: () => invoke<void>("misread_forget"),
  projectNotesCount: () => invokeOrNull<number>("project_notes_count"),
  projectNotesForget: () => invoke<void>("project_notes_forget"),
  /** What is left of a plan or on an account (plans.rs): what each said last; one is asked now; with a key for that alone; not any more. */
  plans: () => invokeOrNull<PlanReading[]>("plans"),
  planLook: (who: PlanSource) => invokeOrNull<PlanReading>("plan_look", { who }),
  planKeySave: (who: PlanSource, key: string) => invokeOrThrow<PlanReading>("plan_key_save", { who, key }),
  planForget: (who: PlanSource) => invokeOrNull<void>("plan_forget", { who }),
  /** Agents on other machines and in containers (far.rs): the user's machines. `looks`: somebody does, so those out of reach are called again. */
  farList: (looks: boolean) => invokeOrNull<FarRow[]>("far_list", { looks }),
  farOffered: () => invokeOrNull<FarOffer[]>("far_offered"),
  /** Looks at one, which is the user's from then on. */
  farLook: ({ kind, name }: Far) => invokeOrThrow<FarLooked>("far_look", { kind, name }),
  /** What connecting an agent there changes, or taking it out; null for all that is Nobi's. */
  farPreview: ({ kind, name }: Far, agent: string | null, install: boolean) =>
    invokeOrThrow<FarPreview>("far_preview", { kind, name, agent, install }),
  farApply: ({ kind, name }: Far, fingerprint: string) => invokeOrThrow<string | null>("far_apply", { kind, name, fingerprint }),
  /** A newer relay in the place of the one there. */
  farUpdate: ({ kind, name }: Far) => invokeOrThrow<void>("far_update", { kind, name }),
  farSwitch: ({ kind, name }: Far, on: boolean) => invokeOrThrow<void>("far_switch", { kind, name, on }),
  /** Off the list; what is there stays. */
  farForget: ({ kind, name }: Far) => invokeOrThrow<void>("far_forget", { kind, name }),
  /** The user's own ssh in a terminal, which asks there what it wouldn't be asked here. */
  farTerminal: ({ name }: Far) => invokeOrNull<boolean>("far_terminal", { name }),
  /** The agents that have sessions on this computer (past.rs). */
  pastAgents: () => invokeOrNull<string[]>("past_agents"),
  undoList: () => invokeOrNull<DeletedFiles[]>("undo_list"),
  /** Lets one delete go for good, or, with null, all of them. */
  undoForget: (id: string | null) => invokeOrThrow<void>("undo_forget", { id }),
  /** Rules the history suggests: what the user answers the same way every time (suggest.rs). */
  ruleSuggestions: () => invokeOrNull<RuleSuggestion[]>("rule_suggestions"),
  /** A suggested rule isn't wanted, now or later. */
  ruleSuggestionDrop: (id: string) => invokeOrNull<void>("rule_suggestion_drop", { id }),
  /** …and taken back. */
  ruleSuggestionKeep: (id: string) => invokeOrNull<void>("rule_suggestion_keep", { id }),
  /** While a shortcut is recorded, Nobi lets go of its own; Rust takes them again after a while, whatever becomes of the page. */
  hotkeysRest: (on: boolean) => invokeOrNull<void>("hotkeys_rest", { on }),
  /** What "don't ask again in this session" allows now, the newest first. */
  sessionGrants: () => invokeOrNull<SessionGrant[]>("session_grants"),
  commandHow: () => invokeOrNull<CommandHow>("command_how"),
  /** Makes the link, or takes it away; rejects with the system's own words. */
  commandLink: (on: boolean) => invokeOrThrow<CommandHow>("command_link", { on }),
  /** Takes one of them back; resolves to what is left. */
  sessionGrantTakeBack: (id: string) => invokeOrNull<SessionGrant[]>("session_grant_take_back", { id }),
  /** Whether the island is paused; a change is told with the `paused` event. */
  watchPaused: () => invokeOrNull<boolean>("watch_paused"),
  /** Pauses the island, or has it on watch again. */
  watchPause: (on: boolean) => invokeOrNull<void>("watch_pause", { on }),
  /** Opens the island, as from the tray. */
  showIsland: () => invokeOrNull<void>("show_island"),
  /** Compiles a rule pattern exactly as rules.rs would; rejects with the error text. */
  rulePatternCheck: (mode: RuleMode, pattern: string) => invokeOrThrow<void>("rule_pattern_check", { mode, pattern }),
};

/** Bridge commands the settings window uses as they are. */
type BridgeUsed = Pick<
  typeof Bridge,
  | "openLocation"
  | "weatherFind"
  | "updateCheck"
  | "updateInstall"
  | "updateOpen"
  | "updateState"
  | "rulesTest"
  | "pickFolder"
  | "settingsTone"
  | "auditProjects"
  | "settingsImport"
  | "settingsImportGo"
  | "settingsBack"
  | "settingsExport"
  | "rulesExport"
  | "rulesImportRead"
  | "riskCategories"
  | "rewritePrompt"
  | "quietState"
  | "customSounds"
  | "notify"
  | "hotkeysStatus"
  | "phoneStatus"
  | "phoneConnect"
  | "phoneCancel"
  | "phoneDisconnect"
  | "phoneTest"
  | "calendars"
  | "calendarsOffered"
  | "calendarAdd"
  | "calendarChange"
  | "calendarRemove"
  | "chatgptAccount"
  | "chatgptSignIn"
  | "chatgptCancel"
  | "chatgptSignOut"
  | "chatgptUsage"
  | "liveSignIn"
  | "liveSignInStop"
  | "liveSigning"
  | "liveStanding"
  | "liveForget"
  | "liveBegin"
  | "liveTry"
  | "liveWatch"
  | "liveEnd"
  | "mindWho"
  | "museRead"
  | "mindReady"
  | "mindChoose"
  | "mindModels"
  | "ollamaStart"
  | "keySave"
  | "keyForget"
  | "keyThere"
  | "closeSettingsWindow"
  | "settingsReady"
  | "settingsVisible"
  | "buddyResetPosition"
  | "islandPut"
  | "islandScreen"
  | "appsOpen"
  | "buddyAway"
  | "meForget"
  | "setDnd"
  | "welcoming"
  | "tryMascotSize"
  | "auditClear"
  | "agentHooksStatus"
  | "outOfReach"
  | "undoRestore"
  | "planned"
  | "plannedStart"
  | "plannedPause"
  | "plannedDrop"
  | "pastSearch"
  | "pastMore"
  | "pastOpen"
  | "pastStop"
>;

export type Api = BridgeUsed &
  typeof settingsCommands & {
    onEvent: typeof onEvent;
    /** True when running against the browser mock. */
    mock: boolean;
  };

export let api: Api = { ...Bridge, ...settingsCommands, onEvent, mock: false };

export async function initApi(): Promise<void> {
  if (import.meta.env.DEV && !IS_TAURI) {
    const { createMockApi } = await import("./mock");
    api = await createMockApi();
  }
}

// ── Errors ────────────────────────────────────────────────────────────────────

/** Error codes Rust answers with (`code` or `code: detail`); everything else is Rust's own text. */
const CODES = [
  "stale_preview",
  "relay_missing",
  "settings_unreadable",
  "save_failed",
  "not_nobi_settings",
  "not_nobi_rules",
  "undo_gone",
  "far_away",
  "far_denied",
  "far_full",
  "far_cannot_run",
  "far_failed",
  "far_own",
  "far_shared",
  "far_many",
] as const;
export type ErrCode = (typeof CODES)[number];

function rawText(err: unknown): string {
  const s = err instanceof Error ? err.message : String(err);
  return s.replace(/^Error:\s*/, "");
}

/** The code of a coded error, with what followed the colon. */
export function errCode(err: unknown): { code: ErrCode; detail: string } | null {
  const m = /^([a-z_]+)(?::\s*([\s\S]*))?$/.exec(rawText(err).trim());
  if (!m || !(CODES as readonly string[]).includes(m[1])) return null;
  return { code: m[1] as ErrCode, detail: (m[2] ?? "").trim() };
}

/**
 * Error text for the user: known codes in the UI language, anything else as
 * Rust wrote it (Rust localises its own messages), without the "Error: " a JS
 * Error adds.
 */
export function errText(err: unknown): string {
  const c = errCode(err);
  if (!c) return rawText(err);
  switch (c.code) {
    case "stale_preview":
      return t("err.stalePreview");
    case "relay_missing":
      return t("err.relayMissing");
    case "settings_unreadable":
      return t("err.settingsUnreadable");
    case "save_failed":
      return c.detail ? t("err.saveFailedDetail", { detail: c.detail }) : t("err.saveFailed");
    case "not_nobi_settings":
      return t("err.notNobi");
    case "not_nobi_rules":
      return t("err.notNobiRules");
    case "undo_gone":
      return t("err.undoGone");
    case "far_away":
      return t("far.s.away");
    case "far_own":
      return t("far.s.own");
    case "far_denied":
    case "far_full":
    case "far_cannot_run":
    case "far_failed":
    case "far_shared":
    case "far_many":
      return t(`err.${c.code}`);
  }
}
