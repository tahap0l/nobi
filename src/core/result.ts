// What came of a turn, and how sure of it anybody can be.
//
// An agent says that it is done; that is its word. Beside it stand things that can be
// looked at: the files that really are others now (snap.rs), the tests it ran itself,
// and the checks the user chose and ran (checks.rs). Each of them was true of one
// content of the folder: once a file is another, what was shown about the old one is
// no longer shown about this one. When the content comes back, so does the result.
//
// Nothing is guessed. What an agent doesn't tell is said to be unknown, and unknown is
// never as good as fine.

import { onlyLooks, proofOf, type ProofKind } from "./proof";

/** How a run went: "empty" when it ran no test at all. */
export type Outcome = "passed" | "failed" | "empty" | "unknown";

export interface Counts {
  passed: number;
  failed: number;
  skipped: number;
}

/** A test run, a build or a look through the code that the agent made itself. */
export interface OwnRun {
  kind: ProofKind;
  command: string;
  outcome: Outcome;
  counts: Counts | null;
  /** The agent has written something since, or run a command that may have. */
  before: boolean;
  /** Stands for the folder's content as the run was over (snap.rs `turn_mark`); null: nobody could take it in time. */
  print: string | null;
}

/** What of a turn's commands is worth keeping until it is over. */
export interface TurnProof {
  /** The folder as the turn began: being taken, taken, taken only after the agent had gone to work, or not at all. */
  start: "taking" | "taken" | "late" | "none";
  runs: OwnRun[];
  /** Commands that ran, and those that failed. */
  commands: number;
  failed: number;
  /** It ran a command whose result its agent didn't tell. */
  untold: boolean;
  /** Calls that were heard to begin, and those that were heard to be over. */
  begun: number;
  over: number;
}

/** A file that a turn changed (snap.rs `File`). */
export interface TurnFile {
  file: string;
  created: boolean;
  gone: boolean;
  added: number;
  removed: number;
  binary: boolean;
  diff: string;
  cut: boolean;
  /** It can be put back as it was. */
  back: boolean;
}

/** What a turn changed (snap.rs `Turned`). */
export interface Turned {
  root: string;
  files: TurnFile[];
  more: number;
  /** Stands for the content it left; null when nobody knows. */
  print: string | null;
  why: "none" | "much" | "failed" | "off" | null;
  shared: boolean;
  large: number;
  missed: number;
}

/** The folder now (snap.rs `Now`). */
export interface Now {
  same: boolean | null;
  files: number;
  print: string | null;
}

/** A check the user chose for the project (checks.rs `Shown`). */
export interface Check {
  id: string;
  line: string;
  env: string;
  moved: boolean;
}

export interface Checks {
  checks: Check[];
  offers: string[];
}

/** What came of one (checks.rs `Ran`). */
export interface Ran {
  check: string;
  line: string;
  outcome: "passed" | "failed" | "empty" | "stopped" | "late" | "moved" | "not";
  counts: [passed: number, failed: number, skipped: number] | null;
  code: number | null;
  ms: number;
  tree: string | null;
  env: string;
  wrote: boolean;
  said: string;
}

/** Another work tree of the project (clash.rs `Clash`). */
export interface Clash {
  root: string;
  branch: string;
  base: string;
  /** Files whose lines git can't put together with this one's. */
  files: string[];
  both: string[];
  changed: number;
}

export interface Clashes {
  others: Clash[];
  more: number;
  why: "old" | "failed" | null;
}

/** What came of putting files back (snap.rs `Given`). */
export interface Given {
  done: string[];
  left: string[];
}

/** A finished turn, as its card shows it. */
export interface TurnResult {
  /** What it was asked; "" when nobody saw it begin. */
  goal: string;
  agent: string;
  model: string;
  /** How long it took; null when nobody saw it begin. */
  ms: number | null;
  proof: TurnProof;
  /** Null while it is still being looked at. */
  turned: Turned | null;
  /** Null until somebody has looked again. */
  now: Now | null;
  checks: Checks | null;
  /** The last run of each check for this turn. */
  ran: Ran[];
  /** The check that runs now, and since when. */
  running: { id: string; line: string; at: number } | null;
  /** What the session had cost as the turn began, by the agent's own reckoning, in dollars; null when it doesn't say. */
  costFrom: number | null;
  /** Files that were put back as they had been before it. */
  given: Set<string>;
  /** Of files that are not whole back: the parts of their change that are. */
  parts: Map<string, Set<number>>;
  /** The worktree's files are in the project's own folder now. */
  brought: boolean;
  /** The project's other work trees; null until somebody has looked. */
  clashes: Clashes | null;
  /** The session has read orders meant for its agent. */
  wary: boolean;
  /** Files outside the bounds its task was given. */
  outside: string[];
}

/** The seven things that can be said of a turn. */
export type Verdict = "said" | "waiting" | "verified" | "partly" | "failed" | "untested" | "stale";

const MOST_RUNS = 20;

export const newProof = (): TurnProof => ({ start: "none", runs: [], commands: 0, failed: 0, untold: false, begun: 0, over: 0 });

/** Tools that run a command line, by the names the relay gives them. */
const isCommand = (tool: string): boolean => tool === "Bash" || tool === "PowerShell";
const WRITES = /^(?:Edit|MultiEdit|Write|NotebookEdit|apply_patch)$/;

export interface CallOver {
  tool: string;
  command: string;
  failed: boolean;
  /** The runner's own numbers, where its last words had any (counted.rs). */
  counts: Counts | null;
  /** It has changed a file, as far as the relay can tell. */
  changed: boolean;
  /** Its agent tells when a command has failed. */
  tells: boolean;
}

/** A call is over: what it says about the turn. Returns the run it was, if it was one. */
export function noteCall(proof: TurnProof, call: CallOver): OwnRun | null {
  proof.over++;
  if (call.changed || WRITES.test(call.tool) || (isCommand(call.tool) && !onlyLooks(call.command))) for (const run of proof.runs) run.before = true;
  if (!isCommand(call.tool)) return null;
  proof.commands++;
  if (call.failed) proof.failed++;
  else if (!call.tells) proof.untold = true;
  const run = proofOf(call.command);
  if (!run) return null;
  // Numbers come from what was printed: only a test run's are its own. What stands beside it in the line may have
  // printed some as well; then they can only tell against it.
  const counts = run.kind === "test" ? call.counts : null;
  const outcome: Outcome = counts
    ? counts.failed || (call.failed && !run.masked) ? "failed" : run.passed || (run.masked && run.mixed) ? "unknown" : counts.passed ? "passed" : "empty"
    : call.failed && !run.masked ? "failed"
    : run.masked || run.passed || call.failed || !call.tells ? "unknown"
    : "passed";
  const own: OwnRun = { kind: run.kind, command: run.command, outcome, counts: outcome === "unknown" ? null : counts, before: false, print: null };
  proof.runs = [...proof.runs.filter((one) => one.kind !== run.kind || one.command !== run.command), own].slice(-MOST_RUNS);
  return own;
}

/** Stands for what lies there now, as far as anybody has looked; null: nobody can tell any more. */
const printNow = (r: TurnResult): string | null => (r.now ? r.now.print : r.turned?.print ?? null);
/** Whether the folder is known to be as the turn left it. */
const stands = (r: TurnResult): boolean => !!r.turned?.print && printNow(r) === r.turned.print;

/** Whether a check's result still holds: the same content, the same command, the same computer. */
export function isFresh(r: TurnResult, ran: Ran): boolean {
  const check = r.checks?.checks.find((one) => one.id === ran.check);
  const now = printNow(r);
  return !!check && !check.moved && !!ran.tree && !!now && ran.tree === now && check.env === ran.env && check.line === ran.line;
}

/** Whether the agent's own run was about what lies there now: by the folder's content then and now, or, where nobody took it then, by what the agent has done since. */
export const isOwnFresh = (r: TurnResult, run: OwnRun): boolean => (run.print ? run.print === printNow(r) : !run.before && stands(r));

const SAYS = (outcome: Ran["outcome"]) => outcome === "passed" || outcome === "failed";

/** The agent's last tests, or, without any, its last build. */
export function ownOf(r: TurnResult): OwnRun | null {
  const last = (kind: ProofKind) => r.proof.runs.filter((run) => run.kind === kind).pop();
  return last("test") ?? last("build") ?? last("lint") ?? null;
}

/** What can be said of a turn. */
export function verdictOf(r: TurnResult): Verdict {
  if (r.running) return "waiting";
  const checks = r.checks?.checks ?? [];
  const told = r.ran.filter((ran) => SAYS(ran.outcome));
  const fresh = told.filter((ran) => isFresh(r, ran));
  const own = ownOf(r);
  const ownTold = own?.outcome === "passed" || own?.outcome === "failed";
  const ownFresh = ownTold && isOwnFresh(r, own!);
  if (fresh.some((ran) => ran.outcome === "failed")) return "failed";
  if (checks.length && checks.every((check) => fresh.some((ran) => ran.check === check.id))) return "verified";
  if (ownFresh && own!.outcome === "failed") return "failed";
  if (fresh.length) return "partly";
  // What an agent that was given orders by a text says of its own work is only its word.
  if (ownFresh && !r.wary) return "partly";
  if (told.length || (ownTold && !r.wary)) return "stale";
  // Nobi can say that nothing was tested only where it saw every command and could tell what each was.
  const saw = !r.proof.untold && r.proof.start !== "none" && r.ms !== null;
  if (checks.length || own?.outcome === "empty" || (saw && !own)) return "untested";
  return "said";
}

/** The folders a turn has worked in, the busiest first: two steps deep, "." for the project's own. */
export function foldersOf(files: readonly TurnFile[], most = 4): string[] {
  const seen = new Map<string, number>();
  for (const { file } of files) {
    const at = file.split("/").slice(0, -1).slice(0, 2).join("/") || ".";
    seen.set(at, (seen.get(at) ?? 0) + 1);
  }
  return [...seen].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most).map(([at]) => at);
}
