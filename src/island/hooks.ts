// Claude Code hook events → sessions, the approval queue and the owl.
//
// Work events (tools, prompts) only update state; the island opens on its own
// for the moments that need a person: a permission request, a session failing or
// waiting for input — and, if asked for, finishing. While quiet (do-not-disturb,
// quiet hours, a full-screen app) nothing pops open or makes a sound; requests
// still queue and wait on the compact island.

import { activityOf } from "../core/activity";
import { readAnswer } from "../core/answer";
import { asksYou } from "../core/attention";
import { ended, leaves, newRounds, type Ended } from "../core/circles";
import {
  Bridge, IslandBridge, onEvent, type DeletedFiles, type KeptNote, type NotifyKind, type QuietReason, type RiskAssessment,
  type RiskLevel,
} from "../core/bridge";
import {
  PLAN_NAMES, WINDOWS, WORTH_A_WORD, crossed, fromEvent as limitFromEvent, restore as restoreSavedLimits, update as updateLimits,
  type LimitWindow, type PlanLimits, type PlanName, type WindowKey,
} from "../core/limits";
import { farOf, inLine, lineIs, mayBeHeard, type Far } from "../core/far";
import { pathKey, requestFileKey } from "../core/file-overlap";
import type { ChecksOver } from "../core/finish";
import { First } from "../core/first";
import { Focus } from "../core/focus";
import { asksFor, reaches, saysOf, waitsForLeave, type Screen } from "../core/hands";
import { headlineOf } from "../core/headline";
import { sourcesOf, withMessage, withSources } from "../core/heard-from";
import { treeIn, treeName, type TreeName } from "../core/launcher";
import { backTasks } from "../core/left";
import { workday } from "../core/long-day";
import { isGoingOn, planStop, saysLimit, type ToldLimit } from "../core/plan-stop";
import { asRead, planName, type PlanReading } from "../core/plans";
import type { Counts } from "../core/result";
import { hasWork, startTurn, summariseTurn } from "../core/session-summary";
import { Sound, type SoundName } from "../core/sound";
import type { SpeakNews } from "../core/settings-model";
import { Speech } from "../core/speech";
import {
  DECISION_WINDOW_MS, LEVEL_ORDER, MAX_QUEUE, MOST_HERE_ONLY, State, handBackTo, outcomeStep, aloud, lastPathComponent, needsHold, sessionName, showsSession,
  type Approval, type CallSignature, type PlanStop, type SelfStarts, type Session,
} from "../core/state";
import { dateFormat, getLang } from "../i18n/core";
import { placed, t } from "../i18n/island";
import { circleText } from "../ui/circle-text";
import { spanOf } from "../ui/task-bounds";
import { LEVEL_LABEL } from "../ui/labels";
import { limitLine, limitText, resetNote } from "../ui/limit-text";
import { toldText } from "../ui/tell";
import { overLine, turnLine } from "../ui/turn-line";
import type { Island } from "./island";
import { look } from "./left";
import { boundsBegin, whenLate } from "./bounds";
import { turnOver } from "./chat-facts";
import { sessionOf } from "./finish";
import { runOver } from "./letters";
import { happens } from "./muse";
import { callBegins, callOver, turnBegins, turnEnds, turnGone } from "./results";

interface HookPayload {
  hook_event_name?: string;
  request_id?: string;
  session_id?: string;
  agent_name?: string;
  /** Set by the relay for an agent Nobi only shows (`nobi-hook --agent <name>`): never a card. */
  nobi_agent?: string;
  /**
   * The risk of a request such an agent asks in its own way (`PermissionElsewhere`),
   * and of a serious call Claude Code is about to run (`PreToolUse`): HIGH or CRITICAL.
   */
  nobi_level?: RiskLevel;
  /** On a result: nobody was asked about the call before it ran (brake.rs). */
  /** Which bound of its task a call crosses that nobody could be asked about before it. */
  nobi_crossed?: string;
  nobi_unasked?: { level: RiskLevel; label: string; target: string; mode: "auto" | "bypass" | "listed" };
  /** On a result or at the end of a turn: what the session's commands deleted, and Nobi keeps (undo.rs). */
  nobi_deleted?: DeletedFiles[];
  /** On a request that deletes something: whether what it deletes is kept. */
  nobi_undo?: KeptNote;
  /** On a Write: what becomes of its file (pipe.rs `fate_of`). */
  nobi_writes?: Approval["writes"];
  /** The relay waited for a word on this event: its session can be told things (tell.rs). */
  nobi_check?: boolean;
  /** The messages the agent read with this event. */
  nobi_told?: number[];
  /** Stop: it read one as its turn ended, and goes on with it. */
  nobi_goes_on?: boolean;
  /** Stop: the turn ended because the user stopped it here. */
  nobi_stopped?: boolean;
  /** SessionEnd: messages it never read. */
  nobi_unread?: { id: number; text: string }[];
  /** A call that failed, where its agent has no event of its own for that. */
  nobi_failed?: boolean;
  /** The numbers at the end of a command's output, where it ran tests (counted.rs). */
  nobi_tests?: Counts;
  /** Stands for the call's result: the same result, the same text (result.rs). */
  nobi_same?: string;
  /** Orders for the agent, in what it read (trap.rs). */
  nobi_trap?: { id?: string; kind?: string; excerpt?: string };
  /** What it read before the island was there to see it (trap.rs `remind`). */
  nobi_wary?: { at?: number; texts?: { id?: string; kind?: string }[] };
  /** The window its session runs in is in front. */
  nobi_seen?: boolean;
  /** On a call that clicks or types: whose screen it works (risk/screen.rs `hands_on`). */
  nobi_screen?: Screen;
  /** The user stopped the call. */
  is_interrupt?: boolean;
  agent_id?: string;
  agent_type?: string;
  cwd?: string;
  message?: string;
  /** Notification only: permission_prompt, idle_prompt, agent_needs_input, quota_… */
  notification_type?: string;
  prompt?: string;
  /** Claude Code's id for the turn: a prompt typed while it runs carries the running turn's. */
  prompt_id?: string;
  /** SessionStart: startup, resume, clear, compact, fork. */
  source?: string;
  /** PreCompact and PostCompact: `manual` when the user asked for it. */
  trigger?: string;
  /** Stop: what Claude Code still has at work for the session. */
  background_tasks?: { id?: string; type?: string; status?: string; command?: string; description?: string }[];
  /** PostModelRequest (Codex): `failed`, with the reason in `error`. */
  status?: string;
  /** StopFailure: the sentence the agent shows for it. */
  last_assistant_message?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_use_id?: string;
  error?: string;
  term_program?: string;
  wt_session?: string;
  vscode_pid?: string;
  /**
   * Which Claude Code sent it (CLAUDE_CODE_ENTRYPOINT): "cli", "claude-vscode",
   * or "claude-desktop" for the Code tab of the Claude desktop app.
   */
  entrypoint?: string;
  risk?: RiskAssessment;
  rule_note?: string | null;
  policy?: "trusted" | "normal" | "strict";
  /** Whether a session grant would be honoured for this request (set by Rust). */
  grantable?: boolean;
  /** Only the island asks about it (set by Rust): nobody to hand it back to. */
  nobi_here_only?: boolean;
  nobi_may_edit?: boolean;
  /** `PreToolUse`: the call is held before its agent has asked anything itself. */
  nobi_via?: string;
  /** Nobody made it (set by Rust alone, practice.rs). `keys`: nobody types elsewhere, so the island may have the keyboard. */
  nobi_practice?: { keys?: boolean };
  nobi_parents?: { pid: number; name: string }[];
  nobi_quiet?: QuietReason;
  /** The relay had to cut a field of this event. */
  nobi_truncated?: boolean;
  /**
   * Claude Code only: the session's `/rename` title, else the one Claude Code
   * gave it, and the folder it started in — both read by the relay from the
   * transcript, cleaned and capped there.
   */
  nobi_title?: string;
  nobi_root?: string;
  /** The git branch of the session's folder; only on the events of `BRANCH_EVENTS`. */
  nobi_branch?: string;
  /** The worktree that folder is, or lies in; on the same events. */
  nobi_tree?: TreeName;
  /** Stop: the agent's last words, taken out of the event by the relay. */
  nobi_answer?: { text: string; cut: boolean };
  /** Set by Rust on a waiting request: a permission, or Claude's question or plan. */
  nobi_kind?: "permission" | "question" | "plan";
  /** PostToolUse of a file edit: what changed (the relay's summary); a patch of Codex's changes several files. */
  nobi_changes?: {
    file: string;
    added: number;
    removed: number;
    created: boolean;
    diff: string;
    cut: boolean;
    /** The patch takes the file away. */
    gone?: boolean;
  }[];
  /**
   * Only on a request handed back by `approval_pending`, when Rust says
   * how long it has been waiting already: the card's countdown starts from there.
   */
  nobi_waited_ms?: number;
  /** What Rust spent looking its packages up before the card could come up: it comes off the countdown. */
  nobi_spent_ms?: number;
  /** StatusLine (Claude Code's status line, via the relay). */
  model?: string;
  context_used?: number | null;
  cost_usd?: number | null;
  five_hour?: { used: number | null; resets_at: number | null };
  seven_day?: { used: number | null; resets_at: number | null };
  /** The same of a Codex session, as its transcript has it. */
  nobi_usage?: Pick<HookPayload, "context_used" | "five_hour" | "seven_day">;
  /** StopFailure for a plan's limit: when it resets, and whether Claude Code goes on by itself then. */
  nobi_limit?: ToldLimit;
  /** PostToolUse of a command that goes on in the back: what Claude Code calls it. */
  nobi_task?: string;
}

/** Sent by Rust when a rule, a trusted project or a session grant decided. */
interface AutoDecision {
  sessionId: string;
  cwd: string;
  tool: string;
  target: string;
  level: RiskLevel;
  outcome: "allow" | "deny";
  by: "rule" | "trusted" | "session" | null;
  rule: string | null;
  note: string | null;
}

/** The user has answered something the same way often enough for a rule (suggest.rs). */
interface RuleSuggested {
  sessionId: string;
  cwd: string;
  /** What the rule would cover: the start of a command, a folder, a tool. */
  what: string;
}

/** What Claude Code itself says a session does (pulse.rs). */
interface Pulse {
  sessionId: string;
  /** `gone`: its program ended without a word. */
  says: "busy" | "waiting" | "idle" | "gone";
}

/** What the project of a session has run by itself, and wasn't seen to before (selfstart.rs). */
interface SelfStarting {
  sessionId: string;
  cwd: string;
  found: SelfStarts;
}

/** MCP servers of a session that just started and are something else than they were (mcp.rs). */
interface McpChanged {
  sessionId: string;
  cwd: string;
  servers: { name: string; before: string; after: string }[];
}

/**
 * Longest string prefix compared when the relay cut one side. It forwards a
 * permission request whole but caps the fields of display-only events at
 * 2 000 bytes — never fewer than 500 characters.
 */
const SIGNATURE_PREFIX = 400;

function clipped(value: unknown): unknown {
  if (typeof value === "string") return value.slice(0, SIGNATURE_PREFIX);
  if (Array.isArray(value)) return value.map(clipped);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clipped(v)]));
  }
  return value;
}

/** Lets a PostToolUse recognise the permission request it resolves. */
export function callSignature(p: HookPayload): CallSignature {
  const tool = p.tool_name ?? "";
  const input = p.tool_input ?? {};
  return {
    toolUseId: p.tool_use_id ?? "",
    content: `${tool}\u0000${JSON.stringify(input)}`,
    prefix: `${tool}\u0000${JSON.stringify(clipped(input))}`,
  };
}

/**
 * Whether `done` (a PostToolUse) is the call `request` asked about.
 *
 * Claude Code gives PreToolUse and PostToolUse a tool_use_id but PermissionRequest
 * none, so the id only decides when both sides carry one. Otherwise the tool and
 * its input do — whole, or by prefix when the relay cut the later event.
 */
export function sameCall(request: CallSignature, done: CallSignature, doneWasCut = false): boolean {
  if (request.toolUseId && done.toolUseId) return request.toolUseId === done.toolUseId;
  return doneWasCut ? request.prefix === done.prefix : request.content === done.content;
}

export { lastPathComponent };

/** Tool name → message key for the step line. */
const TOOL_KEYS: Record<string, Parameters<typeof t>[0]> = {
  Bash: "tool.run",
  PowerShell: "tool.run",
  Read: "tool.read",
  Write: "tool.write",
  Edit: "tool.edit",
  MultiEdit: "tool.edit",
  NotebookEdit: "tool.notebook",
  Glob: "tool.search",
  Grep: "tool.search",
  LS: "tool.list",
  WebSearch: "tool.webSearch",
  WebFetch: "tool.fetch",
  TodoWrite: "tool.plan",
  Task: "tool.agent",
  Agent: "tool.agent",
};

function toolLabel(tool: string): string {
  if (tool.startsWith("mcp__")) return `MCP · ${tool.split("__").pop() ?? tool}`;
  const key = TOOL_KEYS[tool];
  return key ? t(key) : tool;
}

function stepLabel(tool: string, input: Record<string, unknown>): string {
  const says = saysOf(input);
  if (says) return says;
  const label = toolLabel(tool);
  const str = (k: string) => (typeof input[k] === "string" ? (input[k] as string) : null);
  const cmd = str("command");
  if (cmd) return `${label} · ${cmd}`;
  const file = str("file_path") ?? str("path") ?? str("notebook_path");
  if (file) return `${label} · ${lastPathComponent(file)}`;
  const q = str("query") ?? str("pattern") ?? str("url") ?? str("description");
  if (q) return `${label} · ${q}`;
  return label;
}

/** TERM_PROGRAM values as macOS terminals set them, and how people call them. */
const TERM_PROGRAMS: Record<string, string> = {
  Apple_Terminal: "Terminal",
  "iTerm.app": "iTerm2",
  WezTerm: "WezTerm",
  ghostty: "Ghostty",
  WarpTerminal: "Warp",
  Hyper: "Hyper",
  Tabby: "Tabby",
};

function terminalName(p: HookPayload): string {
  // The Claude desktop app runs Claude Code itself, with the same hooks; its
  // sessions have no terminal, so the app is the place to go back to.
  if (p.entrypoint === "claude-desktop") return "Claude";
  if (p.entrypoint === "claude-vscode") return "VS Code";
  if (p.wt_session) return "Windows Terminal";
  if (p.vscode_pid || p.term_program === "vscode") return "VS Code";
  const names = (p.nobi_parents ?? []).map((x) => x.name.toLowerCase());
  if (names.includes("code.exe")) return "VS Code";
  if (names.includes("windowsterminal.exe")) return "Windows Terminal";
  if (names.some((n) => n.startsWith("cursor"))) return "Cursor";
  if (names.some((n) => /^grok[ -]build/.test(n))) return "Grok Build";
  const program = p.term_program ?? "";
  return TERM_PROGRAMS[program] ?? program;
}

/** An agent that waits for its user is news once it has done so for this long after its turn. */
const IDLE_NEWS_MS = 10_000;

/** Events the relay looks the branch up for: one without it means there is none (NAMING_EVENTS in hook/src/main.rs). */
const BRANCH_EVENTS = new Set(["SessionStart", "UserPromptSubmit", "PermissionRequest", "Notification", "Stop"]);

/** Two sessions in folders with the same name must still be told apart: the name, and which one of it. */
function uniqueName(id: string, base: string): { name: string; no: number } {
  const taken = State.sessions.filter((s) => s.id !== id).map((s) => s.name);
  if (!taken.includes(base)) return { name: base, no: 1 };
  for (let no = 2; ; no++) {
    const name = `${base} (${no})`;
    if (!taken.includes(name)) return { name, no };
  }
}

const idOf = (p: HookPayload) => p.session_id || p.cwd || "oturum";

/** Events a session may begin with. */
const OPENS = new Set(["SessionStart", "UserPromptSubmit", "PreToolUse", "PermissionElsewhere"]);
/** When sessions ended, by their ids: an event may still trail in for so long. */
const endedAt = new Map<string, number>();
const TRAILS_MS = 30_000;
/** A session that is started with its first prompt says both at once, and the two may change places on their way. */
const BEHIND_MS = 3_000;

function endSession(s: Session) {
  endedAt.set(s.id, Date.now());
  if (endedAt.size > 200) endedAt.delete(endedAt.keys().next().value!);
  turnGone(s);
  State.endSession(s.id);
}

/** Paused, nobody is told of anything. But what is over by the time Nobi watches again is over. */
function whilePaused(s: Session | undefined, event: string, p: HookPayload) {
  if (!s) return;
  switch (event) {
    case "SessionEnd":
      return endSession(s);
    case "UserPromptSubmit":
      if (taskNote(p.prompt ?? "") !== null || (p.prompt_id && p.prompt_id === s.promptId)) return;
      beginTurn(s);
      s.promptId = p.prompt_id ?? "";
      return State.setState(s, "thinking");
    case "Stop":
    case "StopFailure":
      if (event === "Stop" && backTasks(p.background_tasks).helpers) return;
      turnIsOver(s);
      s.tasks = backTasks(p.background_tasks).tasks ?? s.tasks;
      s.left = null;
      s.limit = p.error === "rate_limit" ? planStop(p.nobi_limit, State.limitsOf(s), Date.now()) : null;
      s.fresh = true;
      s.stopping = false;
      s.answer = readAnswer(p.nobi_answer);
      s.failure = event === "Stop" ? null : failureText(p.error, p.last_assistant_message);
      return State.setState(s, event === "Stop" ? (s.answer?.asks ? "question" : "finished") : p.error === "rate_limit" ? "ratelimit" : "error");
  }
}

/** Where the user stands as they write to an agent is where it works. What it looks at in between isn't. */
const PLACE_EVENTS = new Set(["SessionStart", "UserPromptSubmit"]);

/** It works in a worktree, or in another one than before, or has come out of it. */
function movesTo(s: Session, tree: TreeName | null, p: HookPayload) {
  if (!tree && !(p.nobi_branch !== undefined && PLACE_EVENTS.has(p.hook_event_name ?? ""))) return;
  if (tree?.of === s.tree?.of && tree?.name === s.tree?.name) return;
  s.tree = tree;
  if (!s.title) Object.assign(s, uniqueName(s.id, sessionName({ root: p.nobi_root, cwd: s.cwd, agent: s.agent, tree, far: s.far }, t("session.generic"))));
}

export function sessionFor(p: HookPayload): Session {
  const cwd = p.cwd ?? "";
  const id = idOf(p);
  const existing = State.session(id);
  const title = p.nobi_title?.trim() ?? "";
  const tree = treeIn(cwd) ?? (p.nobi_tree ? treeName(p.nobi_tree.of, p.nobi_tree.name) : null);
  const named = { title, root: p.nobi_root, cwd, agent: p.agent_name, tree, far: farOf(id) };
  const { name, no } = existing ?? uniqueName(id, sessionName(named, t("session.generic")));
  const s = State.touch(id, cwd, name);
  s.no = no;
  s.inView = p.nobi_seen === true;
  if (p.nobi_wary) onWary(s, p.nobi_wary);
  // A title that comes later — a `/rename`, or the one Claude Code makes after
  // the first prompts — renames the session. An event without one changes nothing.
  if (title && title !== s.title) {
    if (existing) Object.assign(s, uniqueName(id, sessionName(named, title)));
    s.title = title;
  }
  if (p.nobi_parents?.length) {
    s.parents = p.nobi_parents.map((x) => x.pid);
    s.agentPid = p.nobi_parents.find((x) => !SHELLS.test(x.name))?.pid ?? null;
  }
  const term = terminalName(p);
  if (term) s.terminal = term;
  if (p.agent_name) s.agent = p.agent_name;
  if (existing) movesTo(s, tree, p);
  else s.tree = tree;
  if (p.nobi_branch !== undefined || BRANCH_EVENTS.has(p.hook_event_name ?? "")) s.branch = p.nobi_branch ?? "";
  return s;
}

/**
 * Calls the island let run whose result (PostToolUse) is still to come. A
 * permission request carries no tool_use_id, so a result finds its card by
 * the tool and its input, and two identical requests can wait at once
 * (parallel subagents share their parent's session): the result of the one
 * the island allowed must not close the other.
 */
const expectedResults: { requestId: string; sessionId: string; signature: CallSignature }[] = [];
/** As many as the island keeps answers for (island.ts ANSWERED_KEPT). */
const EXPECTED_KEPT = 40;

/**
 * The island is letting `a` run: its result, when it comes, is its own. Called
 * as the answer goes out (an allow, a question answered, a plan approved) —
 * never for a deny, a hand-off or an expiry, which no result follows.
 */
export function expectResult(a: { requestId: string; sessionId: string; signature: CallSignature }): void {
  if (a.signature.toolUseId) return; // matched by its id
  expectedResults.push({ requestId: a.requestId, sessionId: a.sessionId, signature: a.signature });
  if (expectedResults.length > EXPECTED_KEPT) expectedResults.shift();
}

/** The answer to `requestId` never went out after all: no result will come for it. */
export function unexpectResult(requestId: string): void {
  const at = expectedResults.findIndex((e) => e.requestId === requestId);
  if (at >= 0) expectedResults.splice(at, 1);
}

/**
 * Drops cards the agent no longer waits on, and says whether any went. With
 * `done` — a tool's result — one card at most: the request it answers, unless
 * the island answered that one itself. Without, the turn moved on (a new
 * prompt, a stop, the end of the session): every card of the session.
 */
function releaseApprovals(sessionId: string, done?: HookPayload): boolean {
  if (!done) {
    for (let i = expectedResults.length - 1; i >= 0; i--) {
      if (expectedResults[i].sessionId === sessionId) expectedResults.splice(i, 1);
    }
    const mine = State.approvals.filter((a) => a.sessionId === sessionId);
    for (const a of mine) {
      State.removeApproval(a.requestId);
      void Bridge.approvalDecline(a.requestId, "resolved");
    }
    return mine.length > 0;
  }
  const match = callSignature(done);
  const cut = done.nobi_truncated === true;
  const ours = expectedResults.findIndex((e) => e.sessionId === sessionId && sameCall(e.signature, match, cut));
  if (ours >= 0) {
    expectedResults.splice(ours, 1);
    return false;
  }
  // One result answers one request: the first identical one, in arrival order.
  const a = State.approvals.find((x) => x.sessionId === sessionId && sameCall(x.signature, match, cut));
  if (!a) return false;
  State.removeApproval(a.requestId);
  void Bridge.approvalDecline(a.requestId, "resolved");
  return true;
}

/**
 * A request leaves the island without an answer: its agent asks in its own
 * window now and stands still until somebody answers there. Where only the
 * island asks, the call is dropped and the agent goes on.
 */
export function leaveToAgent(s: Session, a: Approval): void {
  if (s.state !== "approval" || State.approvals.some((x) => x !== a && x.sessionId === s.id)) return;
  State.setState(s, a.hereOnly ? "working" : "elsewhere");
  s.asked = a.hereOnly ? null : a.signature;
}

/**
 * A desktop notification. `shown`: the island already shows this event, which
 * the default "only when the island isn't showing it" leaves to the island.
 * Only the open island can (the compact pill at the top edge does not
 * count): a request's card is about to take it over, and a session's news shows
 * on the session list or that session's page (`showsSession`), not over the
 * assistant, the agenda or another card.
 */
function toast(kind: NotifyKind, title: string, body: string, shown = State.mode === "expanded", cardOpens = false) {
  if (!speaker.isHeard()) return;
  void Bridge.notify(kind, title, body, shown, cardOpens);
}

/**
 * A command or question for a notification body. It goes to Rust whole, so
 * that Rust masks secrets with the whole text in view and only then cuts it
 * (`notification_body` in lib.rs): a cut made here could end inside a
 * password, leaving Rust to guess at the rest. Capped at 4000 code points,
 * the most Rust reads, and never inside a surrogate pair, which Rust's JSON
 * reader refuses. 4000 code points take at most 8000 UTF-16 units, so the
 * first cut only keeps a huge command from becoming a huge array.
 */
export function notifyText(text: string): string {
  return Array.from(text.slice(0, 8000)).slice(0, 4000).join("");
}

/** Whose event is being handled: another machine isn't heard as often as it likes. */
const speaker = {
  far: null as Far | null,
  /** Of this event; null while nobody has asked. */
  may: null as boolean | null,
  isHeard(): boolean {
    this.may ??= !this.far || mayBeHeard(this.far, Date.now());
    return this.may;
  },
  is(far: Far | null, does: () => void) {
    [this.far, this.may] = [far, null];
    try {
      does();
    } finally {
      [this.far, this.may] = [null, null];
    }
  },
};

function applyQuiet(p: HookPayload) {
  if (p.nobi_quiet !== undefined) State.quiet = p.nobi_quiet ?? null;
  Sound.quiet = State.isQuiet;
  Speech.setQuiet(State.isQuiet);
}

/**
 * News of `s`: the mascot's call, and then in words where the user wants them. A request goes
 * before other news. Others may hear it: a session is called by its folder then, never by the
 * title, which is made from what the user wrote.
 */
function announce(cue: SoundName, line: string, s: Session | null, urgent = false, kind = NEWS[cue]) {
  if (!speaker.isHeard()) return;
  Sound.play(cue);
  Speech.say(s ? line.replace(s.name, () => aloud(s)) : line, Sound.length(cue) + 0.15, urgent, kind);
}

/** What news a cue brings, for whoever has chosen which of it is said in words (`speakNews`). */
const NEWS: Partial<Record<SoundName, SpeakNews>> = { approval: "request", danger: "request", hoot: "question", finish: "done", error: "failed" };

/** Sessions that finished within this long (ms) are told in one sentence. */
const TOGETHER_MS = 2_500;
/** Those that did so lately, and when. */
let done: { id: string; at: number }[] = [];

function announceDone(line: string, s: Session) {
  const now = Date.now();
  done = [...done.filter((d) => now - d.at < TOGETHER_MS && d.id !== s.id), { id: s.id, at: now }];
  if (done.length > 1) announce("finish", t("cp.done", { n: done.length }), null);
  else announce("finish", line, s);
}

/** So long (ms) before a request's time is up, the user is called once more. */
const LAST_CALL_MS = 20_000;

/**
 * Nobody has answered, and soon the island no longer takes one: it calls once more, and
 * with a notification even while the card is up, since that alone has reached nobody.
 * Not whoever has the pointer on it.
 */
export function lastCall(island: Pick<Island, "isUnderPointer" | "react">, now: number): boolean {
  const due = State.approvals.filter((a) => !a.lastCall && !a.practice && a.expiresAt - now <= LAST_CALL_MS);
  if (!due.length) return false;
  for (const a of due) a.lastCall = true;
  if (island.isUnderPointer && State.mode === "expanded") return true;
  const [a] = due;
  const s = State.session(a.sessionId) ?? null;
  const left = Math.max(1, Math.round((a.expiresAt - now) / 1000));
  const line = due.length > 1 ? t("lc.many", { n: due.length, s: left }) : t("lc.one", { name: s?.name ?? t("session.generic"), s: left });
  announce("approval", line, due.length > 1 ? null : s, true);
  island.react("hoot");
  if (a.kind === "permission") toast("approval", line, `${headlineOf(a)}: ${notifyText(a.said || a.risk.target)}`, false);
  else toast("waiting", line, a.kind === "question" ? firstQuestion(a.input) : t("toast.planBody"), false);
  return true;
}

export function registerHookHandlers(island: Island) {
  void onEvent<HookPayload>("hook", (payload) => {
    speaker.is(farOf(payload.session_id), () => handle(island, payload));
    State.notify();
  });
  void onEvent<AutoDecision>("auto-decision", (d) => {
    onAutoDecision(island, d);
    State.notify();
  });
  void onEvent<RuleSuggested>("rule-suggested", (r) => {
    onRuleSuggested(island, r);
    State.notify();
  });
  void onEvent<PlanReading>("plan-read", (r) => {
    onPlanRead(island, r);
    State.notify();
  });
  void onEvent<McpChanged>("mcp-changed", (m) => {
    onMcpChanged(island, m);
    State.notify();
  });
  void onEvent<SelfStarting>("self-starts", (m) => {
    onSelfStarts(island, m);
    State.notify();
  });
  // What the sessions of a machine do nobody knows while the line to it is down.
  void onEvent<{ kind: Far["kind"]; name: string; up: boolean }>("far-line", ({ up, ...far }) => {
    lineIs(far, up);
    State.notify();
  });
  tellsWhenLate(island);
  void onEvent<Pulse>("session-pulse", (m) => {
    onPulse(island, m);
    State.notify();
  });

  // Expire cards whose time is up, and forget dead sessions.
  let lastWall = Date.now();
  let lastMono = performance.now();
  window.setInterval(() => {
    const now = Date.now();
    const mono = performance.now();
    // Rust and the relay count their budget on a monotonic clock. When the wall
    // clock is set back, move the cards' deadlines with it so each card still
    // ends when Rust's wait does. (A jump forward, or a suspend, makes cards
    // expire early instead; Rust is told below, so the terminal asks at once.)
    const drift = now - lastWall - (mono - lastMono);
    if (drift < -2_000) for (const a of State.approvals) a.expiresAt += drift;
    lastWall = now;
    lastMono = mono;

    let changed = false;
    for (const a of [...State.approvals]) {
      if (now >= a.expiresAt && a.practice) {
        island.dropApproval(a.requestId, "");
      } else if (now >= a.expiresAt) {
        State.removeApproval(a.requestId);
        // The countdown ran out here: Rust hands it to the terminal right away and
        // records a timeout, rather than keep waiting on a card nobody sees.
        void Bridge.approvalDecline(a.requestId, "expired");
        if (State.cardWarning?.requestId === a.requestId) State.cardWarning = null;
        const s = State.session(a.sessionId);
        if (s) leaveToAgent(s, a);
        // What asks now: the terminal, Cursor's own prompt or the Claude app's dialog.
        if (s) State.step(s, ...outcomeStep(placed("step.timeout", handBackTo(s, a)), a));
        changed = true;
      }
    }
    if (lastCall(island, now)) State.notify();
    if (State.pruneStale()) changed = true;
    if (giveUp(island, now)) changed = true;
    if (changed) {
      island.afterApprovalChange();
      State.notify();
    }
  }, 1000);
}

/**
 * Re-adds the cards of requests that were still waiting when the island
 * (re)loaded — a reload must not leave a request on neither the island nor the
 * terminal. Resolves to how many came back.
 */
export async function restorePending(island: Island): Promise<number> {
  const list = await IslandBridge.approvalPending();
  let restored = 0;
  for (const raw of list ?? []) {
    const p = raw as HookPayload;
    if (!p || typeof p !== "object" || !p.request_id) continue;
    // Its quiet flag is from when it arrived; the island asked Rust afresh at boot.
    if (onPermissionRequest(island, p, true)) restored++;
  }
  if (restored) {
    void Bridge.log(`restored ${restored} waiting request(s) after a reload`);
    State.notify();
  }
  return restored;
}

/** Browser preview only (`npm run dev`): feeds a fake event through the real handler. */
export function injectHook(island: Island, payload: HookPayload) {
  speaker.is(farOf(payload.session_id), () => handle(island, payload));
  State.notify();
}

/** The yawn waits until the joy about a finished turn is over. */
const AFTER_JOY_MS = 7_500;

function handle(island: Island, p: HookPayload) {
  const event = p.hook_event_name ?? "";
  // Its session has gone with its card.
  if (p.nobi_practice && event !== "PermissionRequest") return;
  applyQuiet(p);
  if (event === "PreToolUse" || event === "UserPromptSubmit") workday.works(Date.now());
  if (event === "Stop" && workday.rests(Date.now())) {
    happens("hours");
    window.setTimeout(() => State.mood === "idle" && island.yawn(), AFTER_JOY_MS);
  }

  // A Monday's recap waits for the first moment of work (island.ts showRecap).
  if (event === "SessionStart" || event === "UserPromptSubmit") island.showNews() || void island.showRecap(false);

  // Rust never sends a request of an agent Nobi only shows as one (pipe.rs
  // `left_to_agent`): if one came, it would still get no card.
  if (event === "PermissionRequest" && !p.nobi_agent) {
    onPermissionRequest(island, p);
    return;
  }
  if (event === "StatusLine") {
    onUsage(island, p.session_id ?? "", "claude", p);
    return;
  }
  const id = idOf(p);
  if (State.paused) {
    whilePaused(State.session(id), event, p);
    return;
  }

  const known = !!State.session(id);
  // An agent's events don't always come in order: what trails in after the end
  // of a session doesn't bring it back.
  if (!known && !OPENS.has(event) && Date.now() - (endedAt.get(id) ?? -Infinity) < TRAILS_MS) return;
  const s = sessionFor(p);
  First.note("met");
  const quiet = State.isQuiet;
  if (p.nobi_check) s.hears = true;
  if (p.nobi_usage) onUsage(island, id, "codex", { ...p.nobi_usage, model: p.model });
  if (event === "UserPromptSubmit" || event === "PreToolUse") s.stopped = false;
  for (const id of p.nobi_told ?? []) {
    const at = s.told.findIndex((x) => x.id === id);
    if (at < 0) continue;
    State.step(s, t("step.told", { text: toldText(s.told.splice(at, 1)[0]) }));
    // It was shown a way: what comes now is another try.
    startOver(s);
  }
  // Before the event itself: the end of a turn counts them.
  for (const d of p.nobi_deleted ?? []) {
    const name = State.addDelete(s, d);
    State.step(s, t(d.changes === d.files ? "step.thrown" : "step.deleted", { name, n: d.files }), undefined, undefined, "gone");
  }

  switch (event) {
    case "SessionStart":
      // Also sent on resume, /clear and auto-compaction: only a new session is news.
      // One that is resumed stands at an empty prompt, whatever it was last seen doing.
      if (known) {
        // Said before the prompt it stands at, and heard behind it: nothing has come of that turn yet, and it isn't over.
        if (!s.over && !s.proof.begun && Date.now() - s.turn.at < BEHIND_MS) break;
        if (p.source && p.source !== "compact") {
          // What another process of it had in the back went with that.
          s.tasks = s.left = s.limit = null;
          if (s.over) break;
          releaseApprovals(s.id);
          turnIsOver(s);
          State.setState(s, "idle");
          island.afterApprovalChange();
        }
        break;
      }
      State.setState(s, "idle");
      State.step(s, `${t("step.started")}${s.terminal ? ` · ${s.terminal}` : ""}`);
      if (!quiet) island.flash(t("fl.sessionStart", { name: s.name }), "info");
      break;

    case "UserPromptSubmit": {
      // What Codex gives a helper to do is a prompt too, but nobody's here.
      if (p.agent_id) break;
      const said = p.prompt ?? p.message ?? "";
      const note = taskNote(said);
      if (note !== null) {
        // Nobody typed this: a helper is done, and the turn goes on with what it found.
        if (s.over) beginTurn(s);
        s.promptId = p.prompt_id ?? "";
        s.helpers = Math.max(0, s.helpers - 1);
        if (s.state !== "approval" && s.state !== "elsewhere") State.setState(s, "thinking");
        State.step(s, note || t("step.subStop"));
        break;
      }
      if (isGoingOn(said) || (s.limit && State.lastStep(s) === t("step.wentOn"))) {
        // Nor this: its plan's limit is over, and it goes on with what it was asked before. By itself, but where the
        // computer had slept: then somebody has pressed Enter there, and there is no other event for that.
        const pressed = s.limit?.wantsEnter;
        beginTurn(s);
        s.promptId = p.prompt_id ?? "";
        if (s.state !== "approval") State.setState(s, "thinking");
        if (!pressed) goesOnByItself(island, s);
        break;
      }
      // Typed while the agent works, or while it asks: it waits for the agent, and what
      // was asked is still open.
      if (!s.over && p.prompt_id && p.prompt_id === s.promptId) {
        State.step(s, `» ${said}`);
        break;
      }
      // A new prompt means the terminal moved on: its waiting cards are dead.
      const released = releaseApprovals(s.id);
      beginTurn(s);
      s.promptId = p.prompt_id ?? "";
      s.prompt = said;
      s.sources = withMessage(s.sources);
      State.setState(s, "thinking");
      if (said) State.step(s, `» ${said}`);
      if (released) island.afterApprovalChange();
      break;
    }

    case "PreCompact":
      // Gemini CLI says so before every step, whether it then compacts or not.
      if (s.agent === "Gemini" && p.trigger !== "manual") break;
      // Asked for at the prompt, it is no turn: nothing says when it is over but PostCompact.
      s.before = p.trigger === "manual" && s.over ? s.state : null;
      if (s.state !== "approval") State.setState(s, "thinking");
      State.step(s, t("step.compacting"));
      break;

    case "PostCompact":
      State.step(s, t("step.compacted"));
      // It is less full now, and nobody says how much until its next answer.
      if (s.usage) s.usage = { ...s.usage, context: null };
      if (s.before) {
        State.setState(s, s.before);
        s.before = null;
        s.knowsIdle = true;
      }
      break;

    case "PreToolUse": {
      const tool = p.tool_name ?? t("tool.generic");
      // A helper that goes on after the turn is no turn.
      if (s.over && p.agent_id) break;
      // A message that waited for the end of the last turn begins the next without an event of its own.
      if (s.over) beginTurn(s, true);
      callBegins(s);
      s.tools++;
      if (ASKS_THERE[s.agent] === tool) {
        // Its question has no other event, and only its own window can take the answer.
        const line = placed("fl.asksThere", handBackTo(s), { name: s.name });
        const question = firstQuestion(p.tool_input);
        State.setState(s, "elsewhere");
        s.asked = callSignature(p);
        State.step(s, question || line);
        if (!quiet) island.flash(line, "warn");
        announce("hoot", line, s);
        toast("waiting", line, question || t("toast.waitingBody"), showsSession(State, s.id));
        break;
      }
      if (s.state !== "approval" && !stillAsks(s, p)) State.setState(s, "working");
      const kind = activityOf(tool, p.tool_input ?? {});
      State.step(s, stepLabel(tool, p.tool_input ?? {}), p.nobi_level, undefined, kind);
      if (kind) s.activity = { kind, doneAt: null };
      else if (s.activity) s.activity.doneAt ??= Date.now();
      if (p.nobi_crossed) onCrossed(island, s, p.nobi_crossed);
      reaches(s, p.nobi_screen, false, Date.now());
      break;
    }

    case "PostToolUse":
    case "PostToolUseFailure": {
      releaseApprovals(s.id, p);
      if (event === "PostToolUse") s.sources = withSources(s.sources, sourcesOf(p.tool_name ?? "", p.tool_input, [p.cwd ?? s.cwd, s.root]));
      if (s.activity) s.activity.doneAt ??= Date.now();
      if (p.is_interrupt && !p.agent_id) {
        endedByHand(island, s);
        break;
      }
      const changes = (event === "PostToolUse" && p.nobi_changes?.filter((c) => c.file)) || [];
      for (const c of changes) {
        // The path is pinned to this event's cwd: a later `cd` must not change
        // what a relative path meant. No session id of its own, no comparing.
        const key = p.session_id ? pathKey(c.file, p.cwd) : null;
        State.addChange(s, { ...c, t: Date.now(), key });
        if (c.gone) {
          State.step(s, t("step.deleted", { name: lastPathComponent(c.file), n: 1 }), undefined, undefined, "gone");
          continue;
        }
        const what = c.created ? t("step.created", { file: lastPathComponent(c.file) }) : lastPathComponent(c.file);
        State.step(s, `✎ ${what} +${c.added} −${c.removed}`);
      }
      // One line ticks by at a time: the largest of them.
      const [most] = [...changes].sort((a, b) => b.added + b.removed - a.added - a.removed);
      if (most && State.settings.editTicker && !Focus.hushes) island.tick(s.name, lastPathComponent(most.file), most);
      if (p.nobi_task && !s.tasks?.some((task) => task.id === p.nobi_task)) {
        const { command, description } = p.tool_input ?? {};
        const said = { id: p.nobi_task, type: "shell", command, description };
        s.tasks = [...(s.tasks ?? []), ...(backTasks([said]).tasks ?? [])];
      }
      if (p.nobi_unasked) onUnasked(island, s, p.nobi_unasked);
      if (p.nobi_crossed) onCrossed(island, s, p.nobi_crossed);
      if (p.nobi_trap) onTrap(island, s, p, p.nobi_trap);
      // OpenCode says what came of the call a stop cut short after the turn has ended:
      // nothing works any more, and nothing failed.
      // Nor does a result that comes in after the turn's end begin it again.
      const late = s.over && (s.state === "finished" || s.state === "error" || s.state === "ratelimit" || asksYou(s) !== null);
      if (!s.stopped && !late) {
        if (!hasCard(s) && !stillAsks(s, p)) State.setState(s, "working");
        if (event === "PostToolUseFailure") State.step(s, t("step.toolFailed"));
        else reaches(s, p.nobi_screen, true, Date.now());
        callIsOver(island, s, p);
      }
      island.afterApprovalChange();
      break;
    }

    case "Notification": {
      const msg = (p.message ?? "").trim();
      const lower = msg.toLowerCase();
      // The type is what hook matchers filter on; the message text is the fallback.
      const type = p.notification_type ?? "";
      if (type === "permission_prompt" || (!type && lower.includes("permission"))) {
        // The request's card covers it. Without one the agent asks in its own window: news,
        // unless it was handed over from here.
        if (hasCard(s) || s.state === "elsewhere") break;
        State.setState(s, "elsewhere");
        waitsForLeave(s);
        const line = placed("fl.asksThere", handBackTo(s), { name: s.name });
        if (!quiet) island.flash(line, "warn");
        announce("hoot", line, s);
        toast("waiting", line, msg || t("toast.waitingBody"), showsSession(State, s.id));
        if (msg) State.step(s, msg);
        break;
      }
      if (type === "quota_auto_resume_fired") {
        // The limit is over, and it went on by itself.
        if (!hasCard(s)) State.setState(s, "working");
        goesOnByItself(island, s);
        break;
      }
      if (type === "quota_auto_resume_stale") {
        // The computer slept through the reset: it goes on once somebody presses Enter there.
        s.limit = { ...(s.limit ?? planStop(undefined, State.limitsOf(s), Date.now())), wantsEnter: true };
        State.setState(s, "elsewhere");
        waitsForLeave(s);
        const line = t("fl.limitEnter", { name: s.name });
        if (!quiet) island.flash(line, "warn");
        announce("hoot", line, s);
        toast("waiting", line, msg || t("toast.waitingBody"), showsSession(State, s.id));
        State.step(s, t("limit.enter"));
        break;
      }
      if (type === "quota_auto_resume_disabled") {
        // It has just said that it hit the limit once more: this only takes back that it goes on.
        if (s.limit) s.limit = { ...s.limit, goesOn: false, wantsEnter: false };
        State.step(s, t("step.goesOnNoMore"));
        break;
      }
      if (type.startsWith("quota") || lower.includes("rate limit") || lower.includes("usage limit")) {
        State.setState(s, "ratelimit");
        if (!quiet) island.flash(t("fl.rateLimit", { name: s.name }), "warn");
        announce("error", t("fl.rateLimit", { name: s.name }), s);
      } else if (type === "idle_prompt" && (s.knowsIdle || (s.over && s.state !== "idle" && Date.now() - s.stateSince < IDLE_NEWS_MS))) {
        // Qwen Code says so the moment a turn ends, which has just been said. And who
        // stopped the agent or compacted the context at its prompt needs no word of it.
        break;
      } else if (type === "idle_prompt" && s.over && !s.fresh && (s.state === "finished" || s.state === "error" || s.state === "ratelimit" || asksYou(s))) {
        // They have looked at what came of it: the next word is theirs, in their own time.
        break;
      } else if (
        type === "idle_prompt" || type === "agent_needs_input" || type.startsWith("elicitation_") ||
        (!type && (lower.includes("waiting for your input") || msg.endsWith("?")))
      ) {
        if (type === "elicitation_complete" || type === "elicitation_response") {
          // The form has been answered: it goes on.
          if (s.state === "question" && !s.over) State.setState(s, "working");
          break;
        }
        // Done stays done; this only reminds of it. Anything else is a question.
        if (!(type === "idle_prompt" && s.over && s.state !== "idle")) State.setState(s, "question");
        if (!quiet) island.flash(t("fl.waiting", { name: s.name }), "warn");
        announce("hoot", t("fl.waiting", { name: s.name }), s);
        const asked = asksYou(s);
        toast("waiting", t("fl.waiting", { name: s.name }), (asked && notifyText(asked)) || msg || t("toast.waitingBody"), showsSession(State, s.id));
      }
      if (msg) State.step(s, msg);
      break;
    }

    case "PermissionRequest":
    case "PermissionElsewhere": {
      // An agent Nobi only shows asks in its own way: the session says it waits
      // there, and nothing here answers it.
      State.setState(s, "question");
      State.step(s, t("step.asksElsewhere", { agent: s.agent || s.name, tool: p.tool_name ?? t("tool.generic") }));
      if (!quiet) island.flash(t("fl.waiting", { name: s.name }), "warn");
      toast(
        "waiting",
        t("fl.waiting", { name: s.name }),
        t("toast.asksElsewhere", { agent: s.agent || s.name }),
        showsSession(State, s.id),
      );
      break;
    }

    case "Stop": {
      const { helpers, tasks } = backTasks(p.background_tasks);
      const work = { helpers };
      // Codex names its helpers only as they come and go; the turn ends with the last of them (SubagentStop).
      if (s.agent === "Codex" && s.subagentAt >= s.turn.at) work.helpers = s.subagents.size;
      s.tasks = tasks ?? s.tasks;
      s.left = null;
      if (work.helpers && !s.stopped && !p.nobi_stopped && !p.nobi_goes_on) {
        // It has only stopped talking: its helpers work on, and one of them may be asking.
        // The turn is over when a Stop comes with none left.
        s.helpers = work.helpers;
        if (!hasCard(s) && s.state !== "elsewhere") State.setState(s, "working");
        State.step(s, t("step.helpers", { n: work.helpers }));
        island.afterApprovalChange();
        break;
      }
      releaseApprovals(s.id);
      s.stopping = false;
      s.helpers = 0;
      startOver(s);
      if (s.stopped) break;
      if (p.nobi_goes_on) {
        State.setState(s, "thinking");
        island.afterApprovalChange();
        break;
      }
      if (p.nobi_stopped) {
        // The user knows: they did it. No news, and nothing to celebrate.
        turnIsOver(s);
        s.stopped = true;
        s.knowsIdle = true;
        s.answer = readAnswer(p.nobi_answer);
        State.setState(s, "idle");
        State.step(s, t("step.stopped"));
        island.afterApprovalChange();
        break;
      }
      s.answer = readAnswer(p.nobi_answer);
      finish(island, s);
      break;
    }

    case "StopFailure":
      fail(island, s, failureText(p.error, p.last_assistant_message), p.error === "rate_limit" ? planStop(p.nobi_limit, State.limitsOf(s), Date.now()) : null);
      break;

    case "SubagentStart":
      if (p.agent_id) {
        s.subagents.add(p.agent_id);
        s.subagentAt = Date.now();
      }
      State.step(s, [t("step.subStart"), p.agent_type].filter(Boolean).join(" · "));
      break;

    case "SubagentStop":
      // One nobody heard start is the agent's own business (a compaction runs two).
      if (p.agent_id) s.rounds.delete(p.agent_id);
      if (p.agent_id && !s.subagents.delete(p.agent_id)) break;
      State.step(s, [t("step.subStop"), p.agent_type].filter(Boolean).join(" · "));
      if (s.agent === "Codex" && s.helpers && !s.subagents.size) finish(island, s);
      break;

    case "Interrupt":
      if (!p.agent_id) endedByHand(island, s);
      break;

    case "PostModelRequest":
      // Codex: the model's service refused. It may try again by itself, so this counts
      // only once nothing has followed for a while (`giveUp`).
      if (p.status === "failed" && !p.agent_id) s.failing = { at: Date.now(), why: failureText(undefined, p.error) };
      break;

    case "SessionEnd":
      releaseApprovals(s.id);
      if (p.nobi_unread?.length) island.flash(t("fl.unread", { name: s.name }), "warn");
      endSession(s);
      island.afterApprovalChange();
      break;
  }
}

/** Whether one of its requests waits on the island. */
function hasCard(s: Session): boolean {
  return State.approvals.some((a) => a.sessionId === s.id);
}

/**
 * Whether the agent still asks in its own window although something of its
 * session goes on: a helper's call says nothing about the question of
 * another. Only where Claude Code's own word will say when that is over
 * (`onPulse`); else whatever comes next has to do as a sign.
 */
function stillAsks(s: Session, p: HookPayload): boolean {
  if (s.state !== "elsewhere" || !s.watched) return false;
  return !(s.asked && sameCall(s.asked, callSignature(p), p.nobi_truncated === true));
}

/** The user has its page before them. */
function onItsPage(s: Session): boolean {
  return State.mode === "expanded" && State.view === "session" && State.detailId === s.id;
}

/** A prompt, or whatever else sets the agent to work again: everything counts from here. `late`: with a call that is on its way. */
function beginTurn(s: Session, late = false) {
  s.stopping = s.fresh = s.knowsIdle = false;
  s.over = false;
  s.helpers = 0;
  s.hands = null;
  startOver(s);
  s.turn = startTurn(s, Date.now());
  turnBegins(s, late);
  boundsBegin(s);
  s.lastTurn = null;
  s.answer = null;
  s.failure = null;
  s.failing = null;
  s.limit = null;
  s.before = null;
}

/**
 * The turn is over and came to something, or to a question: said once, and kept until it has been looked at. What ends with
 * a question isn't done, whatever else the agent has to tell.
 */
function finish(island: Island, s: Session) {
  const asks = s.answer?.asks;
  First.note("turned");
  if (!asks) turnOver(Date.now() - s.turn.at);
  turnIsOver(s);
  s.fresh = !onItsPage(s);
  State.setState(s, asks ? "question" : "finished");
  const sum = summariseTurn(s.turn, s, Date.now());
  s.lastTurn = hasWork(sum) ? sum : null;
  State.step(s, s.lastTurn ? `${t("step.turnDone")} · ${turnLine(s.lastTurn)}` : t("step.turnDone"));
  island.react(asks ? "hoot" : "happy");
  const line = overLine(s);
  // What got loose the agent doesn't speak of: whoever reads that it is done sees that too, a moment later.
  void look([s]);
  if (!known(s)) {
    if (asks) announce("hoot", line, s);
    else announceDone(line, s);
    // What it asks or said is the news; without it, what it did.
    toast(asks ? "waiting" : "finished", line, notifyText(asks ?? s.answer?.line ?? State.lastStep(s)), showsSession(State, s.id));
  }
  if (!State.isQuiet && !Focus.hushes) {
    if (State.settings.expandOnFinish && !s.inView && !State.approvals.length) {
      const { fresh } = s;
      island.showSession(s.id);
      // Its page came up by itself, and nobody may have been there to read what it asks.
      if (asks) s.fresh = fresh;
    } else island.flash(line, asks ? "warn" : "ok", undefined, false, s.id);
  }
  // After a page that came up by itself: whoever has that before them needs no letter.
  runOver(s, Date.now() - s.turn.at);
  island.afterApprovalChange();
}

/**
 * Nobody needs to be called: the user has the session's window before them and has just
 * read how its turn ended, or asked not to be disturbed while a focus timer runs. The
 * island's line and its mark on the session's row stay.
 */
const known = (s: Session): boolean => s.inView || Focus.hushes;

/** The user ended the turn in the agent's own window: they know, so nobody is told. */
function endedByHand(island: Island, s: Session) {
  if (s.over) return;
  releaseApprovals(s.id);
  s.stopping = false;
  startOver(s);
  turnIsOver(s);
  s.stopped = s.knowsIdle = true;
  State.setState(s, "idle");
  State.step(s, placed("step.stoppedThere", handBackTo(s)));
  island.afterApprovalChange();
}

/** The turn came to nothing, for this reason; `limit`: a plan's, which may let it go on by itself. */
function fail(island: Island, s: Session, why: string | null, limit: PlanStop | null = null) {
  releaseApprovals(s.id);
  s.stopping = false;
  turnIsOver(s);
  s.fresh = !onItsPage(s);
  s.failure = why;
  s.limit = limit;
  State.setState(s, limit ? "ratelimit" : "error");
  happens("failed");
  State.step(s, why ? `✗ ${why}` : t("step.error"));
  const line = overLine(s);
  if (!State.isQuiet) island.flash(line, limit?.goesOn ? "warn" : "error", undefined, false, s.id);
  // A focus timer doesn't hold this back: work has stopped.
  if (!s.inView) {
    announce("error", line, s);
    toast("error", line, why ? notifyText(why) : t("toast.errorBody"), showsSession(State, s.id));
  }
  // Out of its plan's limit it may go on by itself: that is no end.
  if (!limit) runOver(s, Date.now() - s.turn.at);
  island.afterApprovalChange();
}

/** The checks of a pull request that was opened from here are over: said once, by the switches of a turn that is done. */
export function checksOver(island: Pick<Island, "react" | "flash">, over: ChecksOver) {
  const s = sessionOf(over) ?? null;
  const project = lastPathComponent(over.home);
  const line = over.failed ? t("fin.failed", { project, n: over.number, name: over.name }) : t("fin.passed", { project, n: over.number });
  if (!over.failed) island.react("happy");
  if (!State.isQuiet && !Focus.hushes) island.flash(line, over.failed ? "error" : "ok", undefined, false, s?.id);
  if (Focus.hushes) return;
  // What a check is called somebody else has written: it is shown, and never said aloud.
  announce(over.failed ? "error" : "finish", over.failed ? t("fin.failed", { project, n: over.number, name: t("fin.checks") }) : line, null);
  toast(over.failed ? "error" : "finished", line, over.branch, !!s && onItsPage(s));
}

/** Its plan's limit is over and it went on by itself: said once, whichever of its two events comes first. */
function goesOnByItself(island: Island, s: Session) {
  const step = t("step.wentOn");
  if (State.lastStep(s) === step) return;
  State.step(s, step);
  if (!State.isQuiet) island.flash(t("fl.wentOn", { name: s.name }), "info");
}

/** How long a refused model request may take to be tried again. */
const TRY_AGAIN_MS = 12_000;

/** Ends the turns of those whose model refused and who have not tried again. True when there was one. */
export function giveUp(island: Island, now: number): boolean {
  const lost = State.sessions.filter((s) => s.failing && !s.over && now - s.failing.at >= TRY_AGAIN_MS);
  for (const s of lost) {
    // Anything it did since means that it goes on.
    const still = s.lastEventAt <= s.failing!.at + 500;
    const { why } = s.failing!;
    s.failing = null;
    if (still) fail(island, s, why, s.agent === "Codex" && saysLimit(why) ? planStop(undefined, State.limitsOf(s), now) : null);
  }
  return lost.length > 0;
}

/** What a hook is started through: the agent is the nearest process above it that isn't one of these. */
const SHELLS = /^(sh|bash|zsh|dash|fish|cmd|powershell|pwsh|env|nice|sudo|conhost)(\.exe)?$/i;

/** The tool some agents ask their user with, choices and all; a hook there can refuse it, never answer. */
const ASKS_THERE: Partial<Record<string, string>> = {
  Codex: "request_user_input", Grok: "ask_user_question", "Oh My Pi": "ask", "DeepSeek Harness": "ask_user_question", Hermes: "clarify",
  Cline: "ask_question", MiniMax: "ask_user", Antigravity: "ask_question",
};

function turnIsOver(s: Session) {
  if (!s.over) turnEnds(s);
  s.failing = null;
  s.hands = null;
  s.over = true;
  s.helpers = 0;
}

/**
 * When something it left in the back is done, Claude Code wakes its agent with
 * a prompt of its own making. What that says in one line ("" when it says
 * nothing), or null for a prompt somebody typed.
 */
export function taskNote(prompt: string): string | null {
  if (!prompt.trimStart().startsWith("<task-notification>")) return null;
  const said = /<summary>([\s\S]*?)(?:<\/summary>|$)/.exec(prompt)?.[1] ?? "";
  const plain = said.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&").trim();
  return plain && `• ${plain}`;
}

/** Claude Code's codes for a turn that failed (its hooks reference, StopFailure). */
const FAILURES = [
  "rate_limit", "authentication_failed", "oauth_org_not_allowed", "account_on_hold", "billing_error", "invalid_request",
  "model_not_found", "server_error", "max_output_tokens", "cloud_credential_error", "unknown",
] as const;

/**
 * Why a turn failed: what happened in our words, and the sentence the agent
 * showed for it. An agent without Claude Code's codes says it in its own.
 */
export function failureText(code: string | undefined, sentence: string | undefined): string | null {
  const said = (sentence ?? "").replace(/^\s*API Error:\s*/i, "").trim();
  const known = FAILURES.find((x) => x === code);
  if (!known) return said || code?.trim() || null;
  if (known === "unknown") return said || t("err.unknown");
  return said ? `${t(`err.${known}`)}: ${said}` : t(`err.${known}`);
}

/**
 * Claude Code's own word on a session (pulse.rs). It fills in what no hook
 * tells: that a question was answered in the terminal, that Escape ended the
 * turn, that the program died.
 */
export function onPulse(island: Island, m: Pulse) {
  const s = State.session(m.sessionId);
  if (!s || State.paused) return;
  s.watched = m.says !== "gone";
  const place = handBackTo(s);
  switch (m.says) {
    case "waiting":
      // A card of its own says it already.
      if (!hasCard(s) && (s.state === "working" || s.state === "thinking")) State.setState(s, "elsewhere");
      return;
    case "busy": {
      // It asked, and somebody answered in its window: the same question here is settled.
      const settled = State.approvals.filter((a) => a.sessionId === s.id && a.asksThere);
      for (const a of settled) {
        State.removeApproval(a.requestId);
        void Bridge.approvalDecline(a.requestId, "resolved");
        State.step(s, ...outcomeStep(placed("step.answered", place), a));
      }
      const asked = s.state === "approval" || s.state === "elsewhere" || (s.state === "question" && !s.over);
      if (asked && !hasCard(s)) State.setState(s, "working");
      s.limit = null;
      if (settled.length) island.afterApprovalChange();
      return;
    }
    case "idle": {
      // The end of a turn is told before this. One that wasn't was ended by hand.
      endedByHand(island, s);
      return;
    }
    case "gone": {
      const released = releaseApprovals(s.id);
      endSession(s);
      if (released) island.afterApprovalChange();
    }
  }
}

/** The browser preview has no Rust to say what is grantable: go by the ceiling alone. */
function withinCeiling(level: RiskLevel): boolean {
  const ceiling = State.settings.autoAllowMax;
  return ceiling !== "none" && LEVEL_ORDER[level] <= LEVEL_ORDER[ceiling];
}

/**
 * Queues a request's card. `restored`: the island (re)loaded while it waited
 * — it was announced the first time, so not again. It is acknowledged
 * again: Rust ignores a second acknowledgement, and starts the long wait on one
 * that never arrived. Says whether a card was added.
 */
function onPermissionRequest(island: Island, p: HookPayload, restored = false): boolean {
  const requestId = p.request_id ?? "";
  if (!requestId) return false;
  // Already on screen: its hook event and the boot's list of waiting requests
  // can both bring it. Checked before the queue is full, which would decline
  // a request whose card is still up.
  if (State.approvals.some((a) => a.requestId === requestId)) return false;
  const practice = !!p.nobi_practice;
  // An agent's own request comes before one that nobody made.
  if (!practice && First.due) island.agentAsks();
  if (practice && State.approvals.length) {
    void Bridge.approvalDecline(requestId, "resolved");
    return false;
  }

  // Paused means paused: hand it to the terminal at once instead of letting the
  // relay wait for a card nobody will see.
  if (State.paused || !p.risk) {
    void Bridge.approvalDecline(requestId, "paused");
    return false;
  }
  // Where nobody but the island asks, turning it away would be a refusal nobody made.
  // Those of other machines take none of this computer's places (flood.rs has theirs).
  const waiting = State.approvals.filter((a) => !State.session(a.sessionId)?.far).length;
  if (!farOf(p.session_id) && waiting >= (p.nobi_here_only ? MOST_HERE_ONLY : MAX_QUEUE)) {
    void Bridge.approvalDecline(requestId, "busy");
    // No room for its card, but it is said where it asks now.
    const s = sessionFor(p);
    const place = p.nobi_here_only ? "nowhere" : handBackTo(s);
    if (!hasCard(s)) {
      State.setState(s, place === "nowhere" ? "working" : "elsewhere");
      s.asked = place === "nowhere" ? null : callSignature(p);
    }
    State.step(s, `${placed("step.full", place)} · ${p.tool_name ?? t("tool.generic")}`, p.risk.level);
    State.notify();
    return false;
  }

  const s = sessionFor(p);
  if (!practice) First.note("met");
  const now = Date.now();
  const kind = p.nobi_kind ?? "permission";
  const said = asksFor(p.risk, p.tool_input ?? {});
  const before = restored ? p.nobi_waited_ms : p.nobi_spent_ms;
  const waited = typeof before === "number" && before > 0 ? before : 0;
  const asks: Approval = {
    kind,
    input: p.tool_input ?? {},
    requestId,
    sessionId: s.id,
    tool: p.tool_name ?? t("tool.generic"),
    said,
    risk: p.risk,
    note: p.rule_note ?? null,
    keeps: p.nobi_undo ?? null,
    writes: p.nobi_writes,
    mayEdit: p.nobi_may_edit === true,
    policy: p.policy ?? "normal",
    grantable: p.grantable ?? withinCeiling(p.risk.level),
    hereOnly: p.nobi_here_only === true,
    // Claude Code shows a request in its own window too, for as long as its hook runs. A call
    // held before it runs (`nobi_via`) hasn't been asked about anywhere else yet.
    asksThere: !p.agent_name && !p.nobi_via && !p.nobi_here_only,
    practice,
    signature: callSignature(p),
    receivedAt: now - waited,
    expiresAt: now + Math.max(1_000, DECISION_WINDOW_MS - waited),
    fileKey:
      kind === "permission"
        ? requestFileKey({ tool: p.tool_name, input: p.tool_input, cwd: p.cwd, realSession: !!p.session_id, risk: p.risk })
        : null,
  };
  State.approvals = inLine(State.approvals, asks);
  // Queued is as good as shown: a person can act on it, so the long wait begins.
  // Rust gives a card only a moment to be acknowledged: one acknowledged later
  // than that was handed back already, and must not stay up as if it waited.
  void Bridge.approvalAck(requestId).then((waiting) => {
    if (waiting !== false) return;
    if (!p.nobi_here_only) return island.dropApproval(requestId, placed("out.fellBack", handBackTo(s)));
    // Nobody but the island asks: the call was let go, and that is no small thing.
    island.dropApproval(requestId, t("out.tooLate"));
    island.flash(`${s.name}: ${t("out.tooLate")}`, "warn", 8_000);
  });

  State.setState(s, "approval");
  waitsForLeave(s);
  const first = State.approvals.length === 1;
  const risky = needsHold(p.risk.level);
  if (practice) {
    // Nobody is to be alarmed by it, nor told of it anywhere else.
    Sound.play("approval");
    island.react("surprised");
  } else if (first) {
    announce(
      risky ? "danger" : kind === "permission" ? "approval" : "hoot",
      t(risky ? "say.danger" : kind === "permission" ? "toast.approval" : kind === "plan" ? "toast.plan" : "toast.question", {
        name: s.name,
      }),
      s,
      true,
      // A plan waits for a yes, like a request: only a question is one.
      kind === "question" ? "question" : "request",
    );
    island.react(risky ? "surprised" : "hoot");
  } else {
    Sound.play("blip");
  }
  // A restored card was announced when it first arrived.
  if (!restored && !practice) {
    const shown = State.mode === "expanded";
    if (kind === "permission") {
      toast(
        "approval",
        `${risky ? "⚠ " : ""}${t("toast.approval", { name: s.name })}`,
        `${headlineOf({ risk: p.risk, writes: p.nobi_writes })}: ${notifyText(said || p.risk.target)}`,
        shown,
        true,
      );
    } else {
      const title = t(kind === "question" ? "toast.question" : "toast.plan", { name: s.name });
      toast("waiting", title, kind === "question" ? firstQuestion(p.tool_input) : t("toast.planBody"), shown, true);
    }
  }
  // The island opens for it whatever lies below: Nobi has just been started.
  island.showApprovals(practice);
  if (p.nobi_practice?.keys) island.takesKeys();
  return true;
}

function firstQuestion(input: Record<string, unknown> | undefined): string {
  const qs = Array.isArray(input?.questions) ? (input?.questions as { question?: unknown }[]) : [];
  // Some ask one thing at a time.
  const question = qs[0]?.question ?? input?.question;
  return typeof question === "string" ? notifyText(question) : "";
}

type Usage = Pick<HookPayload, "model" | "context_used" | "cost_usd" | "five_hour" | "seven_day">;

/**
 * What an agent says it has used: of its context, for one session, and of the plan, for all
 * that run on it. Claude Code says it with its status line, Codex with a turn's events.
 */
function onUsage(island: Island, sessionId: string, plan: PlanName, u: Usage) {
  const now = Date.now();
  const s = State.session(sessionId);
  if (s) {
    s.usage = {
      model: u.model ?? "",
      // A status line says 0 until there is an answer to go by, after a compaction as well.
      context: typeof u.context_used === "number" && u.context_used > 0 ? u.context_used : null,
      costUsd: typeof u.cost_usd === "number" ? u.cost_usd : null,
      at: now,
    };
  }
  const said = (window: Usage["five_hour"]) => limitFromEvent(window, now, sessionId);
  const before = State.plans[plan] ?? null;
  const limits = updateLimits(before, said(u.five_hour), said(u.seven_day), now);
  planIs(island, plan, limits, now);
  State.notify();
}

function planIs(island: Island, plan: PlanName, limits: PlanLimits | null, now: number) {
  const before = State.plans[plan] ?? null;
  if (limits === before) return;
  State.plans = { ...State.plans, [plan]: limits };
  keepLimits(now);
  for (const { key, window } of crossed(before, limits, now)) runsOut(island, plan, key, window);
}

/** One who was asked what is left has said it, or the user has switched it off (src-tauri/src/plans.rs). */
export function onPlanRead(island: Island, r: PlanReading) {
  const now = Date.now();
  const plan = planName(r.who);
  if (plan) planIs(island, plan, asRead(r, State.plans[plan] ?? null, now), now);
  if (r.trouble !== "away") State.purses = { ...State.purses, [r.who]: r.money };
}

/** A plan's window is nearly used up: said once at each of `WORTH_A_WORD`, the last with a notification. */
function runsOut(island: Island, plan: PlanName, key: WindowKey, window: LimitWindow) {
  if (!State.isQuiet) island.flash(limitLine({ plan, key, window }), "warn", 8_000);
  if (window.used < WORTH_A_WORD[1]) return;
  toast("error", t("toast.limit"), [limitText({ plan, key, window }), window.resetsAt ? resetNote(window.resetsAt) : ""].filter(Boolean).join(" · "));
}

/** Where the island keeps the last plan limits for its next start (not secret: two percentages). */
const LIMITS_KEY = "nobi.planLimits";
let keptKey = "";
let keptAt = 0;

/**
 * Saves the limits when a number changed, or every ten minutes so a window
 * without a reset time is dated right. Storage that is off or full only means
 * the next start waits for Claude Code's next status line.
 */
function keepLimits(now: number) {
  const { plans } = State;
  const windows = PLAN_NAMES.flatMap((plan) => WINDOWS.map((key) => plans[plan]?.[key]));
  const key = windows.map((w) => `${w?.used}:${w?.resetsAt}`).join("|");
  if (key === keptKey && now - keptAt < 600_000) return;
  keptKey = key;
  keptAt = now;
  try {
    localStorage.setItem(LIMITS_KEY, JSON.stringify(plans));
  } catch {
    /* off or full */
  }
}

/** The plan limits from the last run, while they still say something (`limits.ts` `restore`). */
export function restoreLimits(): void {
  let text: string | null = null;
  try {
    text = localStorage.getItem(LIMITS_KEY);
  } catch {
    /* off: start without them */
  }
  State.plans = restoreSavedLimits(text, Date.now());
}

export function onRuleSuggested(island: Island, r: RuleSuggested) {
  const text = t("fl.suggested", { what: r.what });
  State.step(sessionFor({ session_id: r.sessionId, cwd: r.cwd }), text);
  if (!State.isQuiet) island.flash(text, "info");
}

/** Said once, as the session starts; the server's next request says it again on its card, and needs a hold. */
export function onMcpChanged(island: Island, m: McpChanged) {
  if (State.paused || !m.servers.length) return;
  const s = sessionFor({ session_id: m.sessionId, cwd: m.cwd });
  for (const server of m.servers) State.step(s, t("step.mcpChanged", server));
  if (!State.isQuiet) island.flash(t("fl.mcpChanged", { names: m.servers.map((x) => x.name).join(", ") }), "warn");
}

export function onSelfStarts(island: Island, m: SelfStarting) {
  if (State.paused || !m.found.starts.length) return;
  const s = sessionFor({ session_id: m.sessionId, cwd: m.cwd });
  s.starts = m.found;
  const [{ what }] = m.found.starts;
  State.step(s, t("step.selfStart", { what }));
  if (!State.isQuiet) island.flash(t("fl.selfStart", { name: lastPathComponent(m.found.root) || s.name, what }), "warn", 8_000);
}

/** The turn is over, or goes on with something the user said: nothing counts any more. */
function startOver(s: Session) {
  s.rounds.clear();
  s.circle = null;
  s.late = null;
  s.crossed.clear();
}

/** A call is over: what it says of the turn, and whether its agent goes around in circles. */
function callIsOver(island: Island, s: Session, p: HookPayload) {
  if (p.is_interrupt) return;
  // Subagents work side by side: four that read the same file go in no circle.
  const who = p.agent_id ?? "";
  const rounds = s.rounds.get(who) ?? newRounds();
  s.rounds.set(who, rounds);
  const call: Ended = {
    tool: p.tool_name ?? "",
    input: p.tool_input ?? {},
    failed: p.hook_event_name === "PostToolUseFailure" || p.nobi_failed === true,
    changed: !!p.nobi_changes?.some((c) => c.added + c.removed > 0 || c.gone),
    same: p.nobi_same ?? "",
    cut: p.nobi_truncated === true,
  };
  callOver(s, { tool: call.tool, input: call.input, failed: call.failed, counts: p.nobi_tests, changed: call.changed });
  const circle = ended(rounds, call);
  if (!circle) {
    if (s.circle && leaves(s.circle, call)) s.circle = null;
    return;
  }
  s.circle = circle;
  const text = circleText(circle);
  State.step(s, `↻ ${text}`);
  trouble(island, s, t("fl.circle", { name: s.name }), text);
}

/** Nobi was started, or the session taken up again, after it had read such a text: it still counts. */
function onWary(s: Session, before: NonNullable<HookPayload["nobi_wary"]>) {
  const when = before.at ? dateFormat({ weekday: "long", hour: "2-digit", minute: "2-digit" }, getLang()).format(before.at * 1000) : "";
  for (const { id = "", kind } of before.texts ?? []) {
    if (!s.traps.some((trap) => trap.id === id)) {
      s.traps.push({ id, kind: kind === "hidden" ? "hidden" : "orders", excerpt: "", where: t("trap.before", { when }) });
    }
  }
}

/** Something its agent read gives it orders. Rust has warned the agent already. */
function onTrap(island: Island, s: Session, p: HookPayload, found: NonNullable<HookPayload["nobi_trap"]>) {
  const kind = found.kind === "hidden" ? "hidden" : "orders";
  const where = stepLabel(p.tool_name ?? t("tool.generic"), p.tool_input ?? {});
  s.traps.unshift({ id: found.id ?? "", kind, excerpt: found.excerpt ?? "", where });
  const text = t(kind === "hidden" ? "trap.hidden" : "trap.orders");
  State.step(s, `⚠ ${text} · ${where}`, "high");
  trouble(island, s, t("fl.trap", { name: s.name }), `${text} · ${where}`);
  island.react("surprised");
}

/** Tells when a task takes longer than it was given. */
export function tellsWhenLate(island: Island): void {
  whenLate((s, minutes) => {
    const text = t("bd.late", { time: spanOf(minutes) });
    State.step(s, `⏳ ${text}`);
    trouble(island, s, t("fl.late", { name: s.name, time: spanOf(minutes) }), text);
  });
}

/** What an agent does outside its task's bounds that can't be asked before it: said once for each bound. */
function onCrossed(island: Island, s: Session, why: string) {
  if (s.crossed.has(why)) return;
  s.crossed.add(why);
  State.step(s, `⚠ ${why}`);
  trouble(island, s, t("fl.crossed", { name: s.name }), why);
}

/** News that wants a look, though nobody has to decide anything. */
function trouble(island: Island, s: Session, title: string, body: string) {
  if (!State.isQuiet) island.flash(title, "warn");
  announce("error", title, s);
  toast("error", title, notifyText(body), showsSession(State, s.id));
}

/**
 * A call that ran with nobody asked: counted, and said out loud from HIGH on.
 * The brake is what stops the next one (Settings, Safety).
 */
function onUnasked(island: Island, s: Session, ran: NonNullable<HookPayload["nobi_unasked"]>) {
  s.unasked++;
  if (!needsHold(ran.level)) return;
  const level = LEVEL_LABEL[ran.level];
  State.step(s, t("step.unasked", { level, target: ran.target }), ran.level);
  if (!State.isQuiet) island.flash(t("fl.unasked", { level, target: ran.target }), "warn");
}

function onAutoDecision(island: Island, d: AutoDecision) {
  if (State.paused) return;
  const s = sessionFor({ session_id: d.sessionId, cwd: d.cwd });
  const who =
    d.by === "trusted"
      ? t("who.trusted")
      : d.by === "session"
        ? t("who.session")
        : d.rule
          ? t("who.ruleNamed", { rule: d.rule })
          : t("who.rule");
  if (d.outcome === "allow") {
    s.automatic++;
    s.approved++;
    State.step(s, t("step.autoAllow", { who, target: d.target }));
    if (!State.isQuiet && d.by === "rule") island.flash(t("fl.autoAllow", { who, target: d.target }), "ok");
  } else {
    s.automatic++;
    s.denied++;
    State.step(s, t("step.autoDeny", { who, target: d.target }));
    if (!State.isQuiet) island.flash(t("fl.autoDeny", { who, target: d.target }), "error");
    island.react("deny");
    Sound.play("deny");
  }
}
