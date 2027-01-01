// App state: Claude Code sessions, the approval queue and preferences.
//
// Every session is tracked on its own (keyed by session_id), so three parallel
// Claude Code windows show up as three rows rather than one blurred status.
// Permission requests queue up instead of bouncing to the terminal.

import { ACTIVITY_LINGERS_MS } from "./activity";
import { DANCE_MS } from "./anim";
import type { Answer } from "./answer";
import { asksYou } from "./attention";
import type { Circle, Rounds } from "./circles";
import type { OwlMood } from "../baykus/owl";
import type { Activity } from "../baykus/props";
import type { HandBackPlace } from "../i18n/island";
import type {
  CompactWay, DeletedFiles, HookConnections, HotkeyStatus, KeptNote, Left, OutOfReach, QuietReason, RiskAssessment, RiskLevel,
} from "./bridge";
import { farOf, type Far } from "./far";
import { First } from "./first";
import type { Hands } from "./hands";
import type { Source } from "./heard-from";
import type { TreeName } from "./launcher";
import type { BackTask } from "./left";
import { DEFAULT_SETTINGS, type Hotkeys, type Settings } from "./settings-model";
import type { Tick } from "./edit-ticker";
import { planOf, type PlanLimits, type Plans } from "./limits";
import type { Money, PlanSource } from "./plans";
import type { NewsLine } from "./news";
import { NOTHING_BELOW, type Below } from "../island/way";
import type { Recap } from "./recap";
import { reviewOf, testsIn, withNotes, type ReviewNote } from "./review";
import { atHand, questions, type Said } from "./said";
import { newProof, type TurnProof, type TurnResult } from "./result";
import { noteChange, startTurn, type Turn, type TurnSummary } from "./session-summary";

export type { Settings } from "./settings-model";

export type IslandMode = "hidden" | "compact" | "expanded";
export type IslandView = "greeting" | "overview" | "empty" | "approval" | "ask" | "session" | "picture" | "made" | "assistant" | "recap" | "news" | "first";

export type SessionState =
  | "idle"
  | "thinking"
  | "working"
  | "approval"
  /** Its agent asks in its own window (the terminal, Cursor, the Claude app): it stands still, and nothing here can answer. */
  | "elsewhere"
  | "question"
  | "finished"
  | "error"
  | "ratelimit";

/** What a step without a sign of its own is about. */
export type StepKind = Activity | "gone" | "back";

export interface Step {
  /** ms since epoch */
  t: number;
  text: string;
  /** More about it, on hover. */
  title?: string;
  /** How risky the call was, from HIGH on: the timeline marks it. */
  level?: RiskLevel;
  /** What the call looks like, where it is one, or that files went or came back: the timeline's sign for it. */
  kind?: StepKind;
}

/** A plan's limit that has stopped a session. */
export interface PlanStop {
  /** When it resets, in ms; null when nobody says. */
  at: number | null;
  /** Its agent waits for that, and goes on by itself. */
  goesOn: boolean;
  /** The computer slept through it: it goes on once somebody presses Enter there. */
  wantsEnter: boolean;
}

/** Text that gives an agent orders, in something it read (trap.rs). */
export interface Trap {
  /** Stands for the text, whichever session reads it. */
  id: string;
  /** `hidden`: written in characters that draw nothing. */
  kind: "orders" | "hidden";
  /** The words themselves, on one line. */
  excerpt: string;
  /** What it read, as the timeline names it. */
  where: string;
}

/** Programs a project's own files have an agent or an editor run, unasked. */
export interface SelfStarts {
  /** `session`: as one starts; `folder`: as the folder is opened in an editor; `server`: as a server the agent
   *  starts for itself; `work`: along with what an agent does; `unread`: nobody knows, the file is too large. */
  starts: { when: "session" | "folder" | "unread" | "server" | "work"; what: string; file: string }[];
  /** The project was known, and didn't have them. */
  new: boolean;
  /** The project's folder, whole. */
  root: string;
}

export interface Session {
  id: string;
  name: string;
  /** Which one of that name it is: 2 and up when there are others, and `name` ends in it. */
  no: number;
  /**
   * The title the name was taken from: the session's `/rename`, else the one
   * Claude Code gave it (the relay reads it from the transcript), or "".
   */
  title: string;
  cwd: string;
  accent: string;
  state: SessionState;
  /** Latest steps, newest last. */
  steps: Step[];
  startedAt: number;
  lastEventAt: number;
  /** When `state` last changed, for "finished 12 s ago" style labels. */
  stateSince: number;
  /** Parent-process chain from the relay, nearest first — for "go to window". */
  parents: number[];
  /** The process its agent is, from that chain; null while it isn't known. */
  agentPid: number | null;
  /** Terminal program the session runs in, when the relay could tell. */
  terminal: string;
  /**
   * The agent other than Claude Code that sent it ("Codex", "Cursor", or the
   * name a tool gave with `nobi-hook --agent <name>`), or "".
   */
  agent: string;
  /** What its tool call looks like, and when that was over (null while it runs). */
  activity: { kind: Activity; doneAt: number | null } | null;
  tools: number;
  subagents: Set<string>;
  /** When the last of them started. */
  subagentAt: number;
  /** Agents still at work for it after it stopped talking itself: its turn ends with the last of them. */
  helpers: number;
  /** What its agent says it has in the back (a dev server); null from one that doesn't say. */
  tasks: BackTask[] | null;
  /** What goes on of that, and of what the agent has lost sight of, as Nobi saw it last; null: nobody has looked. */
  left: Left[] | null;
  approved: number;
  denied: number;
  automatic: number;
  /** Commands, edits and requests to other services that ran with nobody asked (brake.rs). */
  unasked: number;
  /** Files its commands deleted, as far as Nobi keeps them (undo.rs). */
  deleted: number;
  /** Those deletes, newest first (kept short). */
  deletes: SessionDelete[];
  /** Files changed this session, newest first, with their edits. */
  changes: FileChange[];
  /** Those that didn't fit any more: by name, with what there was to look at in them, and the tests written there. */
  olderChanges: { files: Set<string>; notes: ReviewNote[]; tests: Set<string> };
  usage: SessionUsage | null;
  /** The turn being counted: since the last prompt, or since the session was first seen. */
  turn: Turn;
  /** What the last finished turn did; null while one runs, or when it did nothing to count. */
  lastTurn: TurnSummary | null;
  /** What of the running turn's commands is worth keeping until it is over (result.ts). */
  proof: TurnProof;
  /** What the session had cost as it began. */
  costFrom: number | null;
  /** Its agent has told of a command that failed: it would tell of the next one, too. */
  tellsFailures: boolean;
  /** What came of the last turn; null while one runs. */
  result: TurnResult | null;
  /** What the agent said at the end of it; null while one runs, or when it said nothing. */
  answer: Answer | null;
  /** Why the last turn failed, in words; null when it didn't. */
  failure: string | null;
  /** Its model's service refused a request, and nothing has followed yet. */
  failing: { at: number; why: string | null } | null;
  /** The plan's limit that has stopped it; null when none has. */
  limit: PlanStop | null;
  /** What the user last asked of it, as they typed it. */
  prompt: string;
  /** The pictures its last turn has made or changed, the last one first (made.rs). */
  pictures: import("./made").Made[];
  /** What it has read lately from outside its project (heard-from.ts). */
  sources: Source[];
  /** The folder it was first seen in: `cwd` goes along with every `cd`. */
  root: string;
  /** The running turn's id, where the agent gives one: a prompt with the same id was queued, it begins nothing. */
  promptId: string;
  /** The turn is over: whatever the agent does next is another. */
  over: boolean;
  /** Something came of its last turn, and the user hasn't looked at it since. */
  fresh: boolean;
  /** What it was doing before a compaction the user asked for; null at any other time. */
  before: SessionState | null;
  /** The user knows that it waits for them: they stopped it, or compacted its context at the prompt. */
  knowsIdle: boolean;
  /** Claude Code's own word on what it does is at hand (pulse.rs): the hook events needn't be guessed from. */
  watched: boolean;
  /** The call its agent asks about in its own window now, as far as Nobi knows it. */
  asked: CallSignature | null;
  /** The git branch its folder is on, "" outside a repository. */
  branch: string;
  /** The worktree it works in, beside its project's own folder; null in that. */
  tree: TreeName | null;
  /** The other machine it runs on, by its `id` (far.ts); null for this computer. */
  far: Far | null;
  /** Its agent's hooks take what the user tells it from here (tell.rs). */
  hears: boolean;
  /** What the user wrote to it and it hasn't read yet, oldest first. `files`: what goes along, by name; `after`: for the end of its turn. */
  told: { id: number; text: string; files?: string[]; after?: boolean }[];
  /** What stands in the box on its page. */
  draft: string;
  /** What lies in there and goes along with it (enclosed.rs). */
  files: import("./enclosed").Enclosed[];
  /** Those of them that are on their way with a message, by their numbers. */
  going: string[];
  /** What has to happen for a message to go straight in while it waits (claude_mod.rs `why_not`). */
  shut: "renew" | "reload" | "restart" | null;
  /** Which way "Compact" would go; null while nobody has asked. */
  compacts: CompactWay | null;
  /** The user stopped it, and it hasn't stopped yet. */
  stopping: boolean;
  /** Its last turn was ended from here: the agent's own word that it ended is no news. */
  stopped: boolean;
  /** Texts that gave its agent orders, newest first, until the user calls them fine. */
  traps: Trap[];
  /** What its project has run by itself, until the user has seen it (selfstart.rs). */
  starts: SelfStarts | null;
  /** Its window was in front when its last turn ended (focus.rs `in_front`). */
  inView: boolean;
  /** It goes around in circles, until it finds a way out or the user has seen it. */
  circle: Circle | null;
  /** What its task was given to keep to (island/bounds.ts); null: nothing, or nobody has looked. */
  bounds: import("./bounds").Bounds | null;
  /** It has taken longer than these minutes it was given; null: it hasn't, or the user has seen it. */
  late: number | null;
  /** The bounds its agent went past in this turn, where nobody could be asked before. */
  crossed: Set<string>;
  /** It clicks and types on the user's computer or in their browser this turn (hands.ts). */
  hands: Hands | null;
  /** What each of its agents did this turn: "" is its own, the others its subagents. */
  rounds: Map<string, Rounds>;
}

/** How much of a request's target a line of the timeline holds. */
const STEP_TARGET = 90;

/** What became of a request, for the timeline: with what it wanted, not only with which tool. */
export function outcomeStep(note: string, a: Approval): [text: string, level: undefined, whole: string] {
  // A question's or a plan's own words say what it was; the name of the tool that asks says nothing.
  if (a.kind !== "permission") return [note, undefined, note];
  // A click is told in the agent's own words: its arguments are a place on the screen, or what is typed.
  const target = (a.said || a.risk.target).replace(/\s+/g, " ").trim();
  const short = target.length > STEP_TARGET ? `${target.slice(0, STEP_TARGET)}…` : target;
  return [`${note} · ${short || a.tool}`, undefined, `${note} · ${target || a.tool}`];
}

/** `shop · fix-login` without its worktree, which stands beside it. */
function withoutTree(name: string, tree?: TreeName | null): string {
  const tail = tree ? ` · ${tree.name}` : "";
  return tail && name.endsWith(tail) ? name.slice(0, -tail.length) : name;
}

/** A session's name without what tells it from its namesakes: the number, and the worktree it works in. */
export function plainName(s: Session): string {
  const tail = ` (${s.no})`;
  return withoutFar(withoutTree(s.no > 1 && s.name.endsWith(tail) ? s.name.slice(0, -tail.length) : s.name, s.tree), s.far);
}

/** One on another machine is called after that first, wherever there is only its name to go by. Beside the machine's own sign it isn't. */
const ofFar = (far: Far | null | undefined, name: string): string => (far ? `${far.name} · ${name}` : name);
const withoutFar = (name: string, far: Far | null): string => (far && name.startsWith(ofFar(far, "")) ? name.slice(ofFar(far, "").length) : name);

/** What identifies the tool call behind a request, to recognise the event that resolves it. */
export interface CallSignature {
  /** Claude Code's id for the call; empty when the event carries none. */
  toolUseId: string;
  /** Tool name and input, whole. */
  content: string;
  /** Tool name and input with every string clipped, for when the relay cut one side. */
  prefix: string;
}

/** A file a session changed, newest first in `Session.changes`. */
export interface FileChange {
  file: string;
  added: number;
  removed: number;
  created: boolean;
  /** Its last change took it away. */
  gone?: boolean;
  /** Unified-diff lines, possibly cut (`cut`). */
  diff: string;
  cut: boolean;
  t: number;
  /**
   * The file as one comparable absolute path, worked out against the cwd of
   * the event that reported it (file-overlap.ts `pathKey`). Absent when that
   * could not be told, or the event named no session of its own.
   */
  key?: string | null;
  /** The line counts of `diff` alone; `added` / `removed` add up over the session. */
  last?: { added: number; removed: number };
  /** The edits before `diff`, newest first (kept short). */
  earlier?: Edit[];
  /** Edits older than the ones kept. */
  dropped?: number;
}

/** One edit of a file: what the agent changed with one call. */
export interface Edit {
  t: number;
  diff: string;
  cut: boolean;
  added: number;
  removed: number;
  created: boolean;
}

/** What a command of the session deleted, and what came of taking it back. */
export interface SessionDelete {
  id: string;
  /** What it named: a file or a folder, and how many more. */
  name: string;
  command: string;
  files: number;
  /** It deleted none of them: git threw away the changes in them. */
  changes: boolean;
  /**
   * `asked`: Rust is at it. `back`: all of it is there again. `part`: `left`
   * files have something else in their place and are still kept. `gone`: no
   * longer kept.
   */
  state: "kept" | "asked" | "back" | "part" | "gone" | "failed";
  back: number;
  left: number;
}

/** What Claude Code's status line last said about a session. */
export interface SessionUsage {
  model: string;
  /** Context window used, percent; null early in a session. */
  context: number | null;
  costUsd: number | null;
  at: number;
}

export interface Approval {
  /** A permission request, or one of Claude's own questions or plans. */
  kind: "permission" | "question" | "plan";
  /** The tool input, for a question's options or a plan's text. */
  input: Record<string, unknown>;
  requestId: string;
  sessionId: string;
  tool: string;
  /** What its agent says the call does, where it says so (hands.ts `asksFor`). */
  said?: string;
  risk: RiskAssessment;
  /** Why the rules sent it to a person (a rule wanting to allow, a strict project…). */
  note: string | null;
  /** Whether what it deletes is kept; null when it deletes nothing Nobi can name. */
  keeps: KeptNote | null;
  /** What a Write does to its file (pipe.rs `fate_of`): so many lines, in the place of `was`; null, it makes the file. */
  writes?: { lines: number; was: number | null };
  policy: "trusted" | "normal" | "strict";
  /** Whether "don't ask again in this session" can take effect, as Rust decided. */
  grantable: boolean;
  /**
   * Nobody else asks about it: the agent has no question of its own, and its hook
   * waits for the island. Without an answer the call isn't run.
   */
  hereOnly: boolean;
  /** Its agent shows the same question in its own window meanwhile: an answer there settles it here. */
  asksThere: boolean;
  /** Lives and dies with the card, so nothing is kept for answered requests. */
  signature: CallSignature;
  receivedAt: number;
  /** When the relay gives up and the terminal takes over. */
  expiresAt: number;
  /** A plan: its session could be let edit the project's files without asking. */
  mayEdit?: boolean;
  /** Its time is nearly up, and the user has been called once more. */
  lastCall?: boolean;
  /** Nobody made it: it shows what a request looks like, and nothing runs (practice.rs). */
  practice?: boolean;
  /**
   * The file a write asks for, as one comparable absolute path from the
   * request's own cwd (file-overlap.ts `requestFileKey`); absent or null when
   * there is nothing reliable to compare.
   */
  fileKey?: string | null;
}

/** `said`: a script's or an agent's own words (said.ts), in a colour nothing of Nobi's has. */
export type FlashTone = "ok" | "warn" | "error" | "info" | "said";

interface Flash {
  text: string;
  tone: FlashTone;
  until: number;
  /** Meant for the user, who has done or asked for something: it has to be read. Else it is news of an agent's. */
  word: boolean;
  /** The session it is about: its small head stands beside it. */
  who?: string;
}

/** Matches the Rust side: the relay waits 110 s, Rust answers within 108 s. */
export const DECISION_WINDOW_MS = 108_000;
/** More than this many waiting requests and the rest go straight to the terminal: nobody gets through more in the time they wait. */
export const MAX_QUEUE = 12;
/** Calls of an agent that has no question of its own wait here all the same, up to this many. */
export const MOST_HERE_ONLY = 40;
/** Files kept per session in the change list, with their edits: a large task changes dozens. */
const MAX_CHANGES = 60;
/** What there is to look at in files that are no longer among them. */
const MAX_OLDER_NOTES = 40;
/** Edits of one file kept before its newest. */
const MAX_EARLIER = 11;
/** Deletes shown per session; Settings, History has them all. */
const MAX_DELETES = 4;
const MAX_STEPS = 40;

/** How long a session's "finished" or "error" shows on the mascot. */
const MOOD_FLASH_MS = 6_000;
/**
 * A working, thinking or waiting session with no event for this long no longer
 * keeps the mascot busy (the overview calls it "no recent events"): a closed
 * terminal must not keep the island animating until the session is pruned.
 */
export const SESSION_QUIET_MS = 3 * 60_000;
/** Calm for this long and the mascot falls asleep (the frame loop then stops). */
const IDLE_SLEEP_MS = 180_000;
/** …and nothing heard from any session for this long: nobody dozes off over a turn that has just ended. */
const NEWS_AWAKE_MS = 60_000;

const ACCENTS = ["#60A5FA", "#34D399", "#F472B6", "#FBBF24", "#A78BFA", "#22D3EE", "#FB923C", "#A3E635"];

export const LEVEL_ORDER: Record<RiskLevel, number> = { low: 0, medium: 1, high: 2, critical: 3 };

export function needsHold(level: RiskLevel): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER.high;
}

/**
 * Whether a waiting request is low risk in every sense: as the engine scored it
 * and as the rules left it. Only these may go through the allow hotkey or a
 * batch click (Rust checks the same); a batch takes fewer (`isBatchable`).
 */
export function isPlainLow(a: Approval): boolean {
  return a.kind === "permission" && a.risk.level === "low" && (a.risk.engineLevel ?? a.risk.level) === "low";
}

/**
 * Whether one batch click may allow a waiting request: low in every sense, and
 * shown whole in the batch row. A file write is not — its row would show the
 * path, never what goes into the file — so it is answered on its own card,
 * which shows the content, and nor is one from another machine, whose card
 * says so (Rust checks the same, `pipe::Waiting::batchable`).
 * The allow hotkey still covers it: it answers the card on screen.
 */
export function isBatchable(a: Approval): boolean {
  return isPlainLow(a) && a.risk.kind !== "write" && !farOf(a.sessionId);
}

/**
 * A request this island cannot allow at all: it needs a hold, and
 * the platform cannot vouch for one. Rust refuses any allow for it with
 * `terminal_only`; the card offers the hand-off and Deny instead.
 */
export function terminalOnly(a: Approval): boolean {
  return a.kind === "permission" && needsHold(a.risk.level) && !State.holdApprovals;
}

/**
 * Where a request goes when the island hands it back: Cursor shows its own
 * prompt (the relay answers "ask"), a session of the Claude desktop app
 * asks in the app's window, anything else in its terminal — or nowhere, when only
 * the island asks. The card's button and the note the hand-off leaves on the
 * session both follow this.
 */
export function handBackTo(s: Session | undefined, a?: Approval): HandBackPlace {
  if (a?.hereOnly) return "nowhere";
  if (s?.agent === "Cursor") return "cursor";
  if (s?.terminal === "Claude") return "app";
  return "terminal";
}

/** A path's last part: the file or folder it names. */
export function lastPathComponent(p: string): string {
  const cleaned = p.replace(/[\\/]+$/, "");
  const idx = Math.max(cleaned.lastIndexOf("\\"), cleaned.lastIndexOf("/"));
  return idx >= 0 ? cleaned.slice(idx + 1) : cleaned;
}

/** What a session's name is made from: the relay's event. */
export interface NameSource {
  /** The session's `/rename` or Claude Code's title for it (the relay, from the transcript). */
  title?: string;
  /** The folder the session started in (the relay, from the transcript). */
  root?: string;
  cwd?: string;
  /** An agent other than Claude Code. */
  agent?: string;
  tree?: TreeName | null;
  /** The other machine it runs on. */
  far?: Far | null;
}

/**
 * A session's name: its title, else the folder it started in — the agent may
 * have moved into a subfolder since — or its project's and its worktree's, under
 * the agent's own name for any agent but Claude Code.
 */
export function sessionName(from: NameSource, generic: string): string {
  const title = from.title?.trim();
  if (title) return ofFar(from.far, title);
  const folder = from.tree ? `${from.tree.of} · ${from.tree.name}` : lastPathComponent(from.root || from.cwd || "") || generic;
  return ofFar(from.far, from.agent ? `${from.agent} · ${folder}` : folder);
}

/** So long may a name be when it is said: what happened comes after it. */
const SAID_NAME = 60;

/**
 * What a session is called in the hearing of others: by its project, never by a title, nor by a worktree, which is
 * called after what its agent was asked.
 */
export function aloud(s: Pick<Session, "title" | "cwd" | "name"> & { tree?: TreeName | null; far?: Far | null }): string {
  const name = (s.title && ofFar(s.far, s.tree?.of ?? lastPathComponent(s.cwd))) || withoutTree(s.name.replace(s.tree ? / \(\d+\)$/ : "", ""), s.tree);
  return Array.from(name).slice(0, SAID_NAME).join("");
}

/**
 * Whether the island shows session `id`'s news right now, so that a desktop
 * notification about it would only say it twice. Only the open island counts
 * — the compact pill never does — and only on the session list or that
 * session's own page: the assistant, the agenda and widgets, the greeting,
 * the recap and an approval card (it shows its own request alone) do not.
 */
export function showsSession(shown: { mode: IslandMode; view: IslandView; detailId: string | null }, id: string): boolean {
  if (shown.mode !== "expanded") return false;
  return shown.view === "overview" || (shown.view === "session" && shown.detailId === id);
}

type Listener = () => void;

/**
 * How many helpers work for this one. Subagents share their parent's session, so what it is heard doing is theirs. One left
 * over from an earlier turn (its end was never heard of) does not count.
 */
const helpersOf = (s: Session): number => (s.subagentAt >= s.turn.at ? s.subagents.size : 0);

class AppState {
  mode: IslandMode = "hidden";
  view: IslandView = "overview";
  paused = false;
  /** Why it is quiet, as Rust last reported with an event. */
  quiet: QuietReason = null;
  /** Session shown in the detail view. */
  detailId: string | null = null;
  /** The picture on its way to an agent that is open large (ui/picture.ts). */
  picture: import("./enclosed").OpenPicture | null = null;
  /** The one an agent has made that is open large (ui/made.ts). */
  made: import("./made").OpenMade | null = null;

  sessions: Session[] = [];
  approvals: Approval[] = [];
  /** What is left of the plans the agents run on, as they last said. */
  plans: Plans = {};
  /** What is left on the accounts the user has switched on, or was spent there (plans.ts). */
  purses: Partial<Record<PlanSource, Money[]>> = {};
  /** The plan of one session's agent. */
  limitsOf(s: Session): PlanLimits | null {
    const plan = planOf(s.agent);
    return plan ? (this.plans[plan] ?? null) : null;
  }
  /** The weekly recap on screen: its week (`starts`: the eight local midnights) and numbers. */
  recap: { week: string; starts: number[]; data: Recap } | null = null;
  /** A talk with the mascot out loud (live.rs), and how it stands; null while there is none. */
  talk: { id: number; state: "opens" | "on" | "muted"; works: boolean } | null = null;
  flash: Flash | null = null;
  /** What lies below the folded island, as Rust sees it (way.ts). */
  way: Below = NOTHING_BELOW;
  /** The edit the folded island is naming right now (edit-ticker.ts). */
  tick: Tick | null = null;
  /** The open card under the sessions has their place as well (dock.ts). */
  cardLarge = false;
  /** A card waits until the user has paused in what they are writing (island.ts `holdCard`). */
  cardHeld = false;
  /** What is told of a new version, once: the view `news` (news.ts). */
  news: readonly NewsLine[] = [];
  /** The sessions that stay however quiet they are: what began by itself is there when its user comes back (island/planned.ts). */
  stays: ReadonlySet<string> = new Set();
  /** What scripts and agents have said and asked (said.ts), as Rust last told it. */
  said: readonly Said[] = [];
  /** The questions the user has set aside, the one they have turned to, and the last line they have seen. */
  askLater = new Set<number>();
  askId: number | null = null;
  saidSeen = 0;
  /** A warning shown inside the card of one request (e.g. a refused synthetic click). */
  cardWarning: { requestId: string; text: string } | null = null;
  /** What the last press on a card was made with (`PointerEvent.pointerType`). */
  pressedWith = "";

  settings: Settings = { ...DEFAULT_SETTINGS };
  version = "";
  /**
   * Whether this platform can vouch that a hold on Allow was a hand (boot's
   * `holdApprovals`). Where it cannot — Linux, where a program can click
   * through the real mouse — a request that needs a hold (HIGH, CRITICAL)
   * offers no Allow on the island: it is decided where the hand-off sends it.
   */
  holdApprovals = true;
  /**
   * Which agents are connected (boot, then `hooks-changed`); null from a Rust
   * that doesn't say, and in the browser preview.
   */
  hooks: HookConnections | null = null;
  /** Claude Code's connection was made by an older Nobi, and has to be renewed once. */
  hooksOld = false;
  /** Spoken commands were in use here until this start, and the news say that they have gone. */
  voiceGone = false;
  /** No agent can reach Nobi, and why, in Rust's words (`out-of-reach`); null: they can. */
  outOfReach: OutOfReach | null = null;

  /** What became of the shortcuts (`hotkeys-changed`); null where nobody says, in the browser preview. */
  hotkeys: HotkeyStatus[] | null = null;

  /** The shortcut for `action`; "" when there is none, or its press wouldn't reach Nobi: another program has it. */
  shortcut(action: keyof Hotkeys): string {
    const status = this.hotkeys?.find((it) => it.action === action);
    return status && !status.heard ? "" : this.settings.hotkeys[action];
  }

  /**
   * Whether any agent is connected, so a session can show up here. The stored
   * `hooksInstalled` preference only stands in where Rust doesn't say: it is
   * Claude Code's alone, and a save can bring back a value from before boot.
   */
  get hooked(): boolean {
    const h = this.hooks;
    return h ? Object.values(h).some(Boolean) : this.settings.hooksInstalled;
  }

  /** Cursor in window-logical pixels. */
  mouse = { x: 0, y: 0 };
  lastActivity = performance.now();

  private listeners = new Set<Listener>();
  private accentCursor = 0;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Marks the UI dirty; the island re-renders on the next frame. */
  notify() {
    for (const fn of this.listeners) fn();
  }

  /** Whether the picture that was opened is still one of its session's. */
  get madeOpen(): boolean {
    const { made } = this;
    return !!made && !!this.session(made.session)?.pictures.some(({ id }) => id === made.id);
  }

  get isQuiet(): boolean {
    return this.settings.dnd || this.quiet !== null;
  }

  // ── Sessions ──────────────────────────────────────────────────────────────

  session(id: string): Session | undefined {
    return this.sessions.find((s) => s.id === id);
  }

  /** Finds or creates the session an event belongs to. */
  touch(id: string, cwd: string, name: string): Session {
    const now = Date.now();
    let s = this.session(id);
    if (!s) {
      s = {
        id,
        name,
        no: 1,
        title: "",
        cwd,
        accent: this.nextAccent(cwd),
        state: "idle",
        steps: [],
        startedAt: now,
        lastEventAt: now,
        stateSince: now,
        parents: [],
        agentPid: null,
        terminal: "",
        agent: "",
        tools: 0,
        subagents: new Set(),
        subagentAt: 0,
        helpers: 0,
        tasks: null,
        left: null,
        approved: 0,
        denied: 0,
        automatic: 0,
        unasked: 0,
        deleted: 0,
        deletes: [],
        changes: [],
        olderChanges: { files: new Set(), notes: [], tests: new Set() },
        usage: null,
        turn: startTurn({ tools: 0, approved: 0, denied: 0, automatic: 0, unasked: 0, deleted: 0 }, now),
        lastTurn: null,
        proof: newProof(),
        costFrom: null,
        tellsFailures: false,
        result: null,
        activity: null,
        answer: null,
        failure: null,
        failing: null,
        limit: null,
        prompt: "",
        pictures: [],
        sources: [],
        root: cwd,
        promptId: "",
        over: true,
        fresh: false,
        before: null,
        knowsIdle: false,
        watched: false,
        asked: null,
        branch: "",
        tree: null,
        far: farOf(id),
        hears: false,
        told: [],
        draft: "",
        files: [],
        going: [],
        shut: null,
        compacts: null,
        stopping: false,
        stopped: false,
        traps: [],
        starts: null,
        inView: false,
        circle: null,
        bounds: null,
        late: null,
        crossed: new Set(),
        hands: null,
        rounds: new Map(),
      };
      this.sessions.push(s);
    }
    if (cwd) s.cwd = cwd;
    if (name) s.name = name;
    s.lastEventAt = now;
    return s;
  }

  setState(s: Session, state: SessionState) {
    if (state !== "elsewhere") s.asked = null;
    if (s.state === state) return;
    s.state = state;
    s.stateSince = Date.now();
  }

  /** `whole`: what the step says in full, where its line is cut. `kind`: what the call looks like. */
  step(s: Session, text: string, level?: RiskLevel, whole?: string, kind?: StepKind | null) {
    const t = text.replace(/\s+/g, " ").trim();
    if (!t) return;
    s.steps.push({
      t: Date.now(), text: t, ...(whole && whole !== t ? { title: whole } : {}), ...(level && needsHold(level) ? { level } : {}), ...(kind ? { kind } : {}),
    });
    if (s.steps.length > MAX_STEPS) s.steps.shift();
  }

  lastStep(s: Session): string {
    return s.steps[s.steps.length - 1]?.text ?? "";
  }

  endSession(id: string) {
    this.sessions = this.sessions.filter((s) => s.id !== id);
    if (this.detailId === id) this.detailId = null;
    if (this.picture?.session === id) this.picture = null;
    if (this.made?.session === id) this.made = null;
  }

  /** Drops sessions that went quiet without a SessionEnd (closed terminals). */
  pruneStale() {
    const cutoff = Date.now() - this.settings.staleMinutes * 60_000;
    const before = this.sessions.length;
    this.sessions = this.sessions.filter(
      (s) => s.lastEventAt > cutoff || this.stays.has(s.id) || this.approvals.some((a) => a.sessionId === s.id),
    );
    if (this.detailId && !this.session(this.detailId)) this.detailId = null;
    if (this.picture && !this.session(this.picture.session)) this.picture = null;
    if (this.made && !this.session(this.made.session)) this.made = null;
    return this.sessions.length !== before;
  }

  private nextAccent(cwd: string): string {
    // The same project keeps its colour across restarts when it can.
    let hash = 0;
    for (let i = 0; i < cwd.length; i++) hash = (hash * 31 + cwd.charCodeAt(i)) | 0;
    const preferred = ACCENTS[Math.abs(hash) % ACCENTS.length];
    if (!cwd || !this.sessions.some((s) => s.accent === preferred)) return preferred;
    const free = ACCENTS.find((c) => !this.sessions.some((s) => s.accent === c));
    return free ?? ACCENTS[this.accentCursor++ % ACCENTS.length];
  }

  // ── Approvals ─────────────────────────────────────────────────────────────

  get currentApproval(): Approval | null {
    return this.approvals[0] ?? null;
  }

  /** Records a file change on a session, newest first; one row per file. */
  addChange(s: Session, c: FileChange) {
    // This edit's own lines: the row below adds them up over the session.
    noteChange(s.turn, c.key ?? c.file, c.added, c.removed);
    const prev = s.changes.find((x) => x.file === c.file);
    c = { ...c, last: { added: c.added, removed: c.removed } };
    if (prev) {
      const { t, diff, cut, last, earlier = [], dropped = 0 } = prev;
      const all = [{ t, diff, cut, added: last?.added ?? 0, removed: last?.removed ?? 0, created: prev.created && !earlier.length }, ...earlier];
      c = {
        ...c,
        added: c.added + prev.added,
        removed: c.removed + prev.removed,
        created: prev.created || c.created,
        earlier: all.slice(0, MAX_EARLIER),
        dropped: dropped + Math.max(0, all.length - MAX_EARLIER),
      };
    }
    const all = [c, ...s.changes.filter((x) => x.file !== c.file)];
    s.changes = all.slice(0, MAX_CHANGES);
    s.olderChanges.files.delete(c.file);
    // The list ends somewhere, and what is wrong with a file at its end doesn't.
    for (const gone of all.slice(MAX_CHANGES)) {
      s.olderChanges.files.add(gone.file);
      for (const name of testsIn(gone)) s.olderChanges.tests.add(name);
      s.olderChanges.notes = withNotes(s.olderChanges.notes, reviewOf([gone])).slice(0, MAX_OLDER_NOTES);
    }
  }

  /** Records what a command of the session deleted, newest first. */
  addDelete(s: Session, d: DeletedFiles) {
    const others = d.names.length - 1 + d.more;
    const name = others > 0 ? `${d.names[0]} +${others}` : (d.names[0] ?? "");
    const changes = d.changes === d.files;
    s.deleted += d.files - d.changes;
    s.deletes = [
      { id: d.id, name, command: d.command, files: d.files, changes, state: "kept" as const, back: 0, left: 0 },
      ...s.deletes.filter((x) => x.id !== d.id),
    ].slice(0, MAX_DELETES);
    return name;
  }

  /**
   * Waiting low-risk permission requests: what one batch click may allow. Low
   * as the engine scored it too — a rule that re-scored a request down to low
   * does not make it batchable — and never a file write (`isBatchable`).
   */
  get lowApprovals(): Approval[] {
    return this.approvals.filter(isBatchable);
  }

  removeApproval(requestId: string) {
    this.approvals = this.approvals.filter((a) => a.requestId !== requestId);
  }

  /** The question on its card: the one the user has turned to, else the oldest they haven't set aside. */
  get asked(): Said | null {
    return questions(this.said).find((s) => s.id === this.askId) ?? this.waitingAsk;
  }

  /** A script's or an agent's question that the user hasn't answered or set aside. */
  get waitingAsk(): Said | null {
    return atHand(this.said, this.askLater);
  }

  // ── Derived ───────────────────────────────────────────────────────────────

  /**
   * The main owl's mood, from everything that is going on. Part of it depends on
   * the clock (a finish shows for a few seconds, calm turns into sleep), so it
   * can change with nothing happening: `moodChangeIn` says when to look again.
   */
  get mood(): OwlMood {
    const a = this.currentApproval;
    // Claude asking something itself (a question, a plan) is a question, not a
    // request for leave.
    if (a) return a.kind !== "permission" ? "question" : needsHold(a.risk.level) ? "danger" : "approval";
    // Paused: nobody is on watch, whatever the sessions were last seen doing.
    if (this.paused) return "sleeping";
    if (this.waitingAsk) return "question";
    const now = Date.now();
    const recent = (s: Session) => now - s.stateSince < MOOD_FLASH_MS;
    const live = (s: Session) => now - s.lastEventAt < SESSION_QUIET_MS;
    if (this.sessions.some((s) => s.state === "error" && recent(s))) return "error";
    // One that goes on by itself once its plan's limit resets asks nothing of anybody.
    // Nor does a question at the end of a turn, once it has been read.
    const asks = (s: Session) => (s.state === "question" && (s.fresh || !asksYou(s))) || s.state === "elsewhere" || (s.state === "ratelimit" && !s.limit?.goesOn);
    if (this.sessions.some((s) => asks(s) && live(s))) return "question";
    if (this.sessions.some((s) => s.state === "finished" && recent(s))) return "finished";
    if (this.sessions.some((s) => s.state === "working" && live(s))) return "working";
    if (this.sessions.some((s) => s.state === "thinking" && live(s))) return "thinking";
    if (this.settings.dnd) return "sleeping";
    return this.awakeFor(now) > 0 ? "idle" : "sleeping";
  }

  /** Not paused, and not told to leave the user alone. */
  get onWatch(): boolean {
    return !this.paused && !this.settings.dnd;
  }

  /** How long the mascot stays awake if nothing else happens, ms; 0 and less: it sleeps. */
  private awakeFor(now: number): number {
    const heard = this.sessions.reduce((last, s) => Math.max(last, s.lastEventAt), 0);
    return Math.max(this.lastActivity + IDLE_SLEEP_MS - performance.now(), heard + NEWS_AWAKE_MS - now);
  }

  /**
   * What the mascot is seen doing while the mood is `working`: what the session
   * heard from last does. It goes on for a moment after the tool is done, so
   * that a run of quick calls does not have it putting things down every time.
   */
  get activity(): Activity | null {
    return this.activityOf(this.sessions);
  }

  activityOf(sessions: Session[]): Activity | null {
    const latest = this.seenAt(sessions);
    if (latest && helpersOf(latest)) return "agents";
    const a = latest?.activity;
    return a && (a.doneAt === null || Date.now() - a.doneAt < ACTIVITY_LINGERS_MS) ? a.kind : null;
  }

  /** While that is "agents": how many work for the session it is seen with. One that is being called in is there already. */
  helpersOf(sessions: Session[]): number {
    const latest = this.seenAt(sessions);
    return latest ? Math.max(1, helpersOf(latest)) : 0;
  }

  /** The one at work that was heard from last, of those that do something anybody can see. */
  private seenAt(sessions: Session[]): Session | null {
    let latest: Session | null = null;
    for (const s of sessions) {
      if (s.state !== "working" || !(s.activity || helpersOf(s))) continue;
      if (!latest || s.lastEventAt > latest.lastEventAt) latest = s;
    }
    return latest;
  }

  /** What was last heard of a player: whether something is playing, since when that song is on, and until when that is to be believed. */
  media = { playing: false, since: 0, until: 0 };

  /** Music is on, as far as anybody has told. */
  get music(): boolean {
    return this.media.playing && Date.now() < this.media.until;
  }

  /** A song has just begun: the mascot nods along for a while, wherever it is. */
  get newSong(): boolean {
    return this.music && Date.now() - this.media.since < DANCE_MS;
  }

  /**
   * Milliseconds until `mood` may change on its own (a finish or an error
   * fading, a session going quiet, calm turning into sleep); null when only an
   * event can change it.
   */
  moodChangeIn(): number | null {
    if (this.currentApproval || this.paused || this.waitingAsk) return null;
    const now = Date.now();
    let next = Infinity;
    const until = (left: number) => {
      if (left > 0) next = Math.min(next, left);
    };
    for (const s of this.sessions) {
      if (s.state === "error" || s.state === "finished") until(s.stateSince + MOOD_FLASH_MS - now);
      else if (s.state !== "idle" && s.state !== "approval") until(s.lastEventAt + SESSION_QUIET_MS - now);
    }
    if (!this.settings.dnd) until(this.awakeFor(Date.now()));
    return Number.isFinite(next) ? next : null;
  }

  /** What the first days have the island say by itself; nothing while no agent can reach it. */
  get firstWord(): ReturnType<typeof First.word> {
    return this.outOfReach ? null : First.word(this.hooked);
  }

  defaultView(): IslandView {
    if (this.approvals.length) return "approval";
    if (this.waitingAsk) return "ask";
    if (this.firstWord) return "first";
    if (this.picture && this.session(this.picture.session)) return "picture";
    if (this.madeOpen) return "made";
    if (this.detailId && this.session(this.detailId)) return "session";
    return this.sessions.length ? "overview" : "empty";
  }
}

export const State = new AppState();
