// Claude Code hook events → sessions, the approval queue and the owl.
//
// Work events (tools, prompts) only update state; the island opens on its own
// for the moments that need a person: a permission request, a session failing or
// waiting for input — and, if asked for, finishing. While quiet (do-not-disturb,
// quiet hours, a full-screen app) nothing pops open or makes a sound; requests
// still queue and wait on the compact island.

import { activityOf } from "../core/activity";
import { readAnswer } from "../core/answer";
import { ended, leaves, newRounds, type Ended } from "../core/circles";
import {
  Bridge, IslandBridge, onEvent, type DeletedFiles, type KeptNote, type NotifyKind, type QuietReason, type RiskAssessment,
  type RiskLevel,
} from "../core/bridge";
import {
  fromEvent as limitFromEvent, restore as restoreSavedLimits, update as updateLimits, type PlanLimits,
} from "../core/limits";
import { pathKey, requestFileKey } from "../core/file-overlap";
import { hasWork, startTurn, summariseTurn } from "../core/session-summary";
import { Sound, type SoundName } from "../core/sound";
import { Speech } from "../core/speech";
import {
  DECISION_WINDOW_MS, LEVEL_ORDER, MAX_QUEUE, State, handBackTo, lastPathComponent, needsHold, sessionName, showsSession,
  type CallSignature, type Session,
} from "../core/state";
import { placed, t } from "../i18n/island";
import { circleText } from "../ui/circle-text";
import { LEVEL_LABEL } from "../ui/labels";
import { turnLine } from "../ui/turn-line";
import type { Island } from "./island";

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
  nobi_unasked?: { level: RiskLevel; label: string; target: string; mode: "auto" | "bypass" | "listed" };
  /** On a result or at the end of a turn: what the session's commands deleted, and Nobi keeps (undo.rs). */
  nobi_deleted?: DeletedFiles[];
  /** On a request that deletes something: whether what it deletes is kept. */
  nobi_undo?: KeptNote;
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
  /** Stands for the call's result: the same result, the same text (result.rs). */
  nobi_same?: string;
  /** Orders for the agent, in what it read (trap.rs). */
  nobi_trap?: { id?: string; kind?: string; excerpt?: string };
  /** The user stopped the call. */
  is_interrupt?: boolean;
  agent_id?: string;
  agent_type?: string;
  cwd?: string;
  message?: string;
  /** Notification only: permission_prompt, idle_prompt, agent_needs_input, quota_… */
  notification_type?: string;
  prompt?: string;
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
  /** Stop: the agent's last words, taken out of the event by the relay. */
  nobi_answer?: { text: string; cut: boolean };
  /** Set by Rust on a waiting request: a permission, or Claude's question or plan. */
  nobi_kind?: "permission" | "question" | "plan";
  /** PostToolUse of a file edit: what changed (the relay's summary). */
  nobi_change?: {
    file: string;
    added: number;
    removed: number;
    created: boolean;
    diff: string;
    cut: boolean;
  };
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
  const program = p.term_program ?? "";
  return TERM_PROGRAMS[program] ?? program;
}

/** An agent that waits for its user is news once it has done so for this long after its turn. */
const IDLE_NEWS_MS = 10_000;

/** Events the relay looks the branch up for: one without it means there is none (NAMING_EVENTS in hook/src/main.rs). */
const BRANCH_EVENTS = new Set(["SessionStart", "UserPromptSubmit", "PermissionRequest", "Notification", "Stop"]);

/** Two sessions in folders with the same name must still be told apart. */
function uniqueName(id: string, base: string): string {
  const taken = State.sessions.filter((s) => s.id !== id).map((s) => s.name);
  if (!taken.includes(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})`;
    if (!taken.includes(candidate)) return candidate;
  }
}

function sessionFor(p: HookPayload): Session {
  const cwd = p.cwd ?? "";
  const id = p.session_id || cwd || "oturum";
  const existing = State.session(id);
  const title = p.nobi_title?.trim() ?? "";
  const named = { title, root: p.nobi_root, cwd, agent: p.agent_name };
  const name = existing?.name ?? uniqueName(id, sessionName(named, t("session.generic")));
  const s = State.touch(id, cwd, name);
  // A title that comes later — a `/rename`, or the one Claude Code makes after
  // the first prompts — renames the session. An event without one changes nothing.
  if (title && title !== s.title) {
    if (existing) s.name = uniqueName(id, title);
    s.title = title;
  }
  if (p.nobi_parents?.length) s.parents = p.nobi_parents.map((x) => x.pid);
  const term = terminalName(p);
  if (term) s.terminal = term;
  if (p.agent_name) s.agent = p.agent_name;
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
 * A desktop notification. `shown`: the island already shows this event, which
 * the default "only when the island isn't showing it" leaves to the island.
 * Only the open island can (the compact pill at the top edge does not
 * count): a request's card is about to take it over, and a session's news shows
 * on the session list or that session's page (`showsSession`), not over the
 * assistant, the agenda or another card.
 */
function toast(kind: NotifyKind, title: string, body: string, shown = State.mode === "expanded") {
  void Bridge.notify(kind, title, body, shown);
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

function applyQuiet(p: HookPayload) {
  if (p.nobi_quiet !== undefined) State.quiet = p.nobi_quiet ?? null;
  Sound.quiet = State.isQuiet;
  Speech.setQuiet(State.isQuiet);
}

/** News: the mascot's call, and then in words where the user wants them. A request goes before other news. */
function announce(cue: SoundName, line: string, urgent = false) {
  Sound.play(cue);
  Speech.say(line, Sound.length(cue) + 0.15, urgent);
}

export function registerHookHandlers(island: Island) {
  void onEvent<HookPayload>("hook", (payload) => {
    handle(island, payload);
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
  void onEvent<McpChanged>("mcp-changed", (m) => {
    onMcpChanged(island, m);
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
      if (now >= a.expiresAt) {
        State.removeApproval(a.requestId);
        // The countdown ran out here: Rust hands it to the terminal right away and
        // records a timeout, rather than keep waiting on a card nobody sees.
        void Bridge.approvalDecline(a.requestId, "expired");
        if (State.cardWarning?.requestId === a.requestId) State.cardWarning = null;
        const s = State.session(a.sessionId);
        if (s && s.state === "approval" && !State.approvals.some((x) => x.sessionId === s.id)) {
          State.setState(s, "working");
        }
        // What asks now: the terminal, Cursor's own prompt or the Claude app's dialog.
        if (s) State.step(s, `${placed("step.timeout", handBackTo(s, a))} · ${a.tool}`);
        changed = true;
      }
    }
    if (State.pruneStale()) changed = true;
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
  handle(island, payload);
  State.notify();
}

function handle(island: Island, p: HookPayload) {
  const event = p.hook_event_name ?? "";
  applyQuiet(p);

  // A Monday's recap waits for the first moment of work (island.ts showRecap).
  if (event === "SessionStart" || event === "UserPromptSubmit") void island.showRecap(false);

  // Rust never sends a request of an agent Nobi only shows as one (pipe.rs
  // `left_to_agent`): if one came, it would still get no card.
  if (event === "PermissionRequest" && !p.nobi_agent) {
    onPermissionRequest(island, p);
    return;
  }
  if (event === "StatusLine") {
    onStatusLine(p);
    return;
  }
  if (State.paused) return;

  const known = !!State.session(p.session_id || p.cwd || "oturum");
  const s = sessionFor(p);
  const quiet = State.isQuiet;
  if (p.nobi_check) s.hears = true;
  if (event === "UserPromptSubmit" || event === "PreToolUse") s.stopped = false;
  for (const id of p.nobi_told ?? []) {
    const at = s.told.findIndex((x) => x.id === id);
    if (at < 0) continue;
    State.step(s, t("step.told", { text: s.told.splice(at, 1)[0].text }));
    // It was shown a way: what comes now is another try.
    startOver(s);
  }
  // Before the event itself: the end of a turn counts them.
  for (const d of p.nobi_deleted ?? []) {
    const name = State.addDelete(s, d);
    State.step(s, t(d.changes === d.files ? "step.thrown" : "step.deleted", { name, n: d.files }));
  }

  switch (event) {
    case "SessionStart":
      // Also sent on resume, /clear and auto-compaction: only a new session is news.
      if (known) break;
      State.setState(s, "idle");
      State.step(s, `${t("step.started")}${s.terminal ? ` · ${s.terminal}` : ""}`);
      if (!quiet) island.flash(t("fl.sessionStart", { name: s.name }), "info");
      break;

    case "UserPromptSubmit": {
      // A new prompt means the terminal moved on: its waiting cards are dead.
      const released = releaseApprovals(s.id);
      s.stopping = false;
      startOver(s);
      s.turn = startTurn(s, Date.now());
      s.lastTurn = null;
      s.answer = null;
      State.setState(s, "thinking");
      if (p.prompt ?? p.message) State.step(s, `» ${p.prompt ?? p.message}`);
      if (released) island.afterApprovalChange();
      break;
    }

    case "PreCompact":
      if (s.state !== "approval") State.setState(s, "thinking");
      State.step(s, t("step.compacting"));
      break;

    case "PostCompact":
      State.step(s, t("step.compacted"));
      break;

    case "PreToolUse": {
      const tool = p.tool_name ?? t("tool.generic");
      s.tools++;
      if (s.state !== "approval") State.setState(s, "working");
      State.step(s, stepLabel(tool, p.tool_input ?? {}), p.nobi_level);
      const kind = activityOf(tool, p.tool_input ?? {});
      if (kind) s.activity = { kind, doneAt: null };
      else if (s.activity) s.activity.doneAt ??= Date.now();
      break;
    }

    case "PostToolUse":
    case "PostToolUseFailure": {
      releaseApprovals(s.id, p);
      if (s.activity) s.activity.doneAt ??= Date.now();
      const c = event === "PostToolUse" ? p.nobi_change : undefined;
      if (c && c.file) {
        // The path is pinned to this event's cwd: a later `cd` must not change
        // what a relative path meant. No session id of its own, no comparing.
        const key = p.session_id ? pathKey(c.file, p.cwd) : null;
        State.addChange(s, { ...c, t: Date.now(), key });
        const what = c.created ? t("step.created", { file: lastPathComponent(c.file) }) : lastPathComponent(c.file);
        State.step(s, `✎ ${what} +${c.added} −${c.removed}`);
        if (State.settings.editTicker) island.tick(s.name, lastPathComponent(c.file), c);
      }
      if (p.nobi_unasked) onUnasked(island, s, p.nobi_unasked);
      if (p.nobi_trap) onTrap(island, s, p, p.nobi_trap);
      // OpenCode says what came of the call a stop cut short after the turn has ended:
      // nothing works any more, and nothing failed.
      if (!s.stopped) {
        if (!State.approvals.some((a) => a.sessionId === s.id)) State.setState(s, "working");
        if (event === "PostToolUseFailure") State.step(s, t("step.toolFailed"));
        lookForCircles(island, s, p);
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
        break; // the PermissionRequest card covers it
      }
      if (type.startsWith("quota") || lower.includes("rate limit") || lower.includes("usage limit")) {
        State.setState(s, "ratelimit");
        if (!quiet) island.flash(t("fl.rateLimit", { name: s.name }), "warn");
        announce("error", t("fl.rateLimit", { name: s.name }));
      } else if (type === "idle_prompt" && Date.now() - s.stateSince < IDLE_NEWS_MS && (s.state === "finished" || s.stopped)) {
        // Qwen Code says so the moment a turn ends, which has just been said.
        break;
      } else if (
        type === "idle_prompt" || type === "agent_needs_input" || type.startsWith("elicitation_dialog") ||
        (!type && (lower.includes("waiting for your input") || msg.endsWith("?")))
      ) {
        State.setState(s, "question");
        if (!quiet) island.flash(t("fl.waiting", { name: s.name }), "warn");
        announce("hoot", t("fl.waiting", { name: s.name }));
        toast("waiting", t("fl.waiting", { name: s.name }), msg || t("toast.waitingBody"), showsSession(State, s.id));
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

    case "Stop":
      releaseApprovals(s.id);
      s.stopping = false;
      startOver(s);
      if (s.stopped) break;
      if (p.nobi_goes_on) {
        State.setState(s, "thinking");
        island.afterApprovalChange();
        break;
      }
      if (p.nobi_stopped) {
        // The user knows: they did it. No news, and nothing to celebrate.
        s.stopped = true;
        s.answer = readAnswer(p.nobi_answer);
        State.setState(s, "idle");
        State.step(s, t("step.stopped"));
        island.afterApprovalChange();
        break;
      }
      State.setState(s, "finished");
      {
        const sum = summariseTurn(s.turn, s, Date.now());
        s.lastTurn = hasWork(sum) ? sum : null;
        s.answer = readAnswer(p.nobi_answer);
        State.step(s, s.lastTurn ? `${t("step.turnDone")} · ${turnLine(s.lastTurn)}` : t("step.turnDone"));
      }
      island.react("happy");
      announce("finish", t("fl.finished", { name: s.name }));
      // What it said is the news; without it, what it did.
      toast("finished", t("fl.finished", { name: s.name }), notifyText(s.answer?.line ?? State.lastStep(s)), showsSession(State, s.id));
      if (!quiet) {
        if (State.settings.expandOnFinish && !State.approvals.length) island.showSession(s.id);
        else island.flash(t("fl.finished", { name: s.name }), "ok");
      }
      island.afterApprovalChange();
      break;

    case "StopFailure":
      releaseApprovals(s.id);
      s.stopping = false;
      State.setState(s, "error");
      State.step(s, p.error ? `✗ ${p.error}` : t("step.error"));
      if (!quiet) island.flash(t("fl.failed", { name: s.name }), "error");
      announce("error", t("fl.failed", { name: s.name }));
      toast("error", t("fl.failed", { name: s.name }), p.error ?? t("toast.errorBody"), showsSession(State, s.id));
      island.afterApprovalChange();
      break;

    case "SubagentStart":
      if (p.agent_id) {
        s.subagents.add(p.agent_id);
        s.subagentAt = Date.now();
      }
      State.step(s, [t("step.subStart"), p.agent_type].filter(Boolean).join(" · "));
      break;

    case "SubagentStop":
      if (p.agent_id) s.subagents.delete(p.agent_id);
      State.step(s, [t("step.subStop"), p.agent_type].filter(Boolean).join(" · "));
      break;

    case "SessionEnd":
      releaseApprovals(s.id);
      if (p.nobi_unread?.length) island.flash(t("fl.unread", { name: s.name }), "warn");
      State.endSession(s.id);
      island.afterApprovalChange();
      break;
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

  // Paused means paused: hand it to the terminal at once instead of letting the
  // relay wait for a card nobody will see.
  if (State.paused || !p.risk) {
    void Bridge.approvalDecline(requestId, "paused");
    return false;
  }
  if (State.approvals.length >= MAX_QUEUE) {
    void Bridge.approvalDecline(requestId, "busy");
    return false;
  }

  const s = sessionFor(p);
  const now = Date.now();
  const kind = p.nobi_kind ?? "permission";
  const before = restored ? p.nobi_waited_ms : p.nobi_spent_ms;
  const waited = typeof before === "number" && before > 0 ? before : 0;
  State.approvals.push({
    kind,
    input: p.tool_input ?? {},
    requestId,
    sessionId: s.id,
    tool: p.tool_name ?? t("tool.generic"),
    risk: p.risk,
    note: p.rule_note ?? null,
    keeps: p.nobi_undo ?? null,
    policy: p.policy ?? "normal",
    grantable: p.grantable ?? withinCeiling(p.risk.level),
    hereOnly: p.nobi_here_only === true,
    signature: callSignature(p),
    receivedAt: now - waited,
    expiresAt: now + Math.max(1_000, DECISION_WINDOW_MS - waited),
    fileKey:
      kind === "permission"
        ? requestFileKey({ tool: p.tool_name, input: p.tool_input, cwd: p.cwd, realSession: !!p.session_id, risk: p.risk })
        : null,
  });
  // Queued is as good as shown: a person can act on it, so the long wait begins.
  // Rust gives a card only a moment to be acknowledged: one acknowledged later
  // than that was handed back already, and must not stay up as if it waited.
  void Bridge.approvalAck(requestId).then((waiting) => {
    if (waiting !== false) return;
    island.dropApproval(requestId, placed("out.fellBack", p.nobi_here_only ? "nowhere" : handBackTo(s)));
  });

  State.setState(s, "approval");
  const first = State.approvals.length === 1;
  const risky = needsHold(p.risk.level);
  if (first) {
    announce(
      risky ? "danger" : kind === "permission" ? "approval" : "hoot",
      t(risky ? "say.danger" : kind === "permission" ? "toast.approval" : kind === "plan" ? "toast.plan" : "toast.question", {
        name: s.name,
      }),
      true,
    );
    island.react(risky ? "surprised" : "hoot");
  } else {
    Sound.play("blip");
  }
  // A restored card was announced when it first arrived.
  if (!restored) {
    if (kind === "permission") {
      toast(
        "approval",
        `${risky ? "⚠ " : ""}${t("toast.approval", { name: s.name })}`,
        `${toolLabel(p.tool_name ?? "")}: ${notifyText(p.risk.target)}`,
      );
    } else {
      const title = t(kind === "question" ? "toast.question" : "toast.plan", { name: s.name });
      toast("waiting", title, kind === "question" ? firstQuestion(p.tool_input) : t("toast.planBody"));
    }
  }
  island.showApprovals();
  return true;
}

function firstQuestion(input: Record<string, unknown> | undefined): string {
  const qs = Array.isArray(input?.questions) ? (input?.questions as { question?: unknown }[]) : [];
  return typeof qs[0]?.question === "string" ? notifyText(qs[0].question) : "";
}

/** Claude Code's status line: context use and cost per session, plan limits for all. */
function onStatusLine(p: HookPayload) {
  const s = State.session(p.session_id ?? "");
  if (s) {
    s.usage = {
      model: p.model ?? "",
      context: typeof p.context_used === "number" ? p.context_used : null,
      costUsd: typeof p.cost_usd === "number" ? p.cost_usd : null,
      at: Date.now(),
    };
  }
  const now = Date.now();
  const limits = updateLimits(State.limits, limitFromEvent(p.five_hour, now), limitFromEvent(p.seven_day, now), now);
  if (limits !== State.limits) {
    State.limits = limits;
    keepLimits(limits, now);
  }
  State.notify();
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
function keepLimits(limits: PlanLimits | null, now: number) {
  if (!limits) return;
  const key = [limits.fiveHour, limits.sevenDay].map((w) => `${w?.used}:${w?.resetsAt}`).join("|");
  if (key === keptKey && now - keptAt < 600_000) return;
  keptKey = key;
  keptAt = now;
  try {
    localStorage.setItem(LIMITS_KEY, JSON.stringify(limits));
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
  State.limits = restoreSavedLimits(text, Date.now());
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

/** The turn is over, or goes on with something the user said: nothing counts any more. */
function startOver(s: Session) {
  s.rounds.clear();
  s.circle = null;
}

/** A call is over: whether its agent goes around in circles. */
function lookForCircles(island: Island, s: Session, p: HookPayload) {
  if (p.is_interrupt) return;
  // Subagents work side by side: four that read the same file go in no circle.
  const who = p.agent_id ?? "";
  const rounds = s.rounds.get(who) ?? newRounds();
  s.rounds.set(who, rounds);
  const { added = 0, removed = 0 } = p.nobi_change ?? {};
  const call: Ended = {
    tool: p.tool_name ?? "",
    input: p.tool_input ?? {},
    failed: p.hook_event_name === "PostToolUseFailure" || p.nobi_failed === true,
    changed: added + removed > 0,
    same: p.nobi_same ?? "",
    cut: p.nobi_truncated === true,
  };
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

/** News that wants a look, though nobody has to decide anything. */
function trouble(island: Island, s: Session, title: string, body: string) {
  if (!State.isQuiet) island.flash(title, "warn");
  announce("error", title);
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
