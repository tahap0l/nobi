// What came of a turn, from its first moment to the last look at it: the folder is taken as a turn begins and as it ends
// (snap.rs), its commands are weighed as they go by, and while its page is open somebody looks now and then whether what
// was found still holds. What it all means is result.ts's to say.

import { Bridge, IslandBridge, type Anchor } from "../core/bridge";
import { newProof, noteCall, type Counts, type Given, type Ran, type TurnResult } from "../core/result";
import { State, type Session } from "../core/state";
import { boundsCrossed } from "./bounds";
import { lookForPictures } from "./made";
import { tellPhone } from "./phone-line";

/** Between two looks at a page that is open; where a look takes long, so many times that. */
const LOOK_MS = 8_000;
const LAZY = 12;
/** The pointer comes to it: whoever is about to read it gets what is so now. */
const FRESH_MS = 1_200;

/** Agents whose word a failed command has. Of any other that is known once it has told of one. */
const TELLS = new Set(["", "Gemini", "Copilot"]);

interface Look {
  at: number;
  took: number;
  busy: boolean;
}
const looks = new WeakMap<TurnResult, Look>();

/** The turn begins. `late`: with a call that is already on its way, and may change something before anybody has looked. */
export function turnBegins(s: Session, late = false): void {
  s.result = null;
  s.pictures = [];
  const proof = (s.proof = newProof());
  // Nobody here can look into a folder on another machine, neither now nor as the turn ends.
  if (s.far) return void (proof.start = "none");
  proof.start = "taking";
  s.costFrom = s.usage?.costUsd ?? null;
  const folders = [...new Set([s.cwd, s.root].filter(Boolean))];
  const take = async () => {
    for (const cwd of folders) if (await IslandBridge.turnBegins(s.id, cwd, late)) return true;
    return false;
  };
  void take().then((taken) => {
    // Whatever ran while it was being taken may be in it.
    proof.start = !taken ? "none" : late || proof.commands || s.turn.files.size ? "late" : "taken";
  }, () => (proof.start = "none"));
}

export interface Over {
  tool: string;
  input: Record<string, unknown>;
  failed: boolean;
  counts?: Counts | null;
  changed: boolean;
}

/** A call of the turn begins. */
export const callBegins = (s: Session): void => void s.proof.begun++;

/** A call of the turn is over. */
export function callOver(s: Session, { tool, input, failed, counts, changed }: Over): void {
  if (failed) s.tellsFailures = true;
  const command = typeof input.command === "string" ? input.command : Array.isArray(input.command) ? input.command.join(" ") : "";
  const { proof } = s;
  const run = noteCall(proof, { tool, command, failed, counts: counts ?? null, changed, tells: s.tellsFailures || TELLS.has(s.agent) });
  // What it ran on is taken at once, and holds only if nothing else was at work meanwhile.
  const { begun } = proof;
  if (!run || !begun || proof.over < begun || (proof.start !== "taken" && proof.start !== "late")) return;
  void IslandBridge.turnMark(s.id).then((print) => {
    if (print && proof.begun === begun) run.print = print;
  });
}

/** The turn is over: what it changed is looked at once. */
export function turnEnds(s: Session): void {
  if (s.far) return tellPhone(s);
  const result: TurnResult = {
    goal: s.prompt, agent: s.agent, model: s.usage?.model ?? "", ms: s.prompt ? Math.max(0, Date.now() - s.turn.at) : null,
    proof: s.proof, turned: null, now: null, checks: null, ran: [], running: null, costFrom: s.costFrom, given: new Set(), parts: new Map(), brought: false, clashes: null, wary: s.traps.length > 0, outside: [],
  };
  s.result = result;
  void IslandBridge.turnEnds(s.id).then((turned) => {
    if (s.result !== result) return;
    // The turn's own line counts what its agent's tools have told; the folder tells of all.
    if (s.lastTurn && turned?.print && !turned.why) {
      const sum = (key: "added" | "removed") => turned.files.reduce((n, file) => n + file[key], 0);
      s.lastTurn = { ...s.lastTurn, files: turned.files.length + turned.more, added: sum("added"), removed: sum("removed") };
    }
    result.turned = turned ?? { root: "", files: [], more: 0, print: null, why: "failed", shared: false, large: 0, missed: 0 };
    void boundsCrossed(s, result);
    lookForPictures(s);
    tellPhone(s);
    State.notify();
  });
}

/** Nobody will ask for it again. */
export function turnGone(s: Session): void {
  s.result = null;
  if (!s.far) void IslandBridge.turnForget(s.id);
}

/** Whether there is anything to show of it. */
export const hasResult = (s: Session): boolean => {
  const r = s.result;
  return !!r?.turned && s.over && (r.turned.files.length > 0 || r.turned.more > 0 || r.proof.runs.length > 0 || r.ran.length > 0);
};

/** Looks again: is the folder as the turn left it, what are the project's checks, does another work tree stand against it. */
export async function lookAgain(s: Session): Promise<void> {
  const r = s.result;
  if (!r?.turned?.root) return;
  const look = looks.get(r) ?? { at: 0, took: 0, busy: false };
  looks.set(r, look);
  if (look.busy) return;
  look.busy = true;
  const from = performance.now();
  const before = JSON.stringify([r.now, r.checks, r.clashes]);
  try {
    // While a check runs, what it writes along the way is no news.
    const [now, checks] = await Promise.all([r.running ? null : IslandBridge.turnNow(s.id), IslandBridge.checksOf(r.turned.root)]);
    if (now) r.now = now;
    if (checks) r.checks = checks;
    r.clashes = (await IslandBridge.treeClashes(r.turned.root)) ?? r.clashes;
  } finally {
    look.busy = false;
    look.at = performance.now();
    look.took = look.at - from;
  }
  if (s.result === r && JSON.stringify([r.now, r.checks, r.clashes]) !== before) State.notify();
}

/** This session's page is open: to be called as often as it is drawn. */
export function lookAtResult(s: Session): void {
  const r = s.result;
  if (!r || !hasResult(s) || State.paused) return;
  const look = looks.get(r);
  if (look && (look.busy || performance.now() - look.at < Math.max(LOOK_MS, look.took * LAZY))) return;
  void lookAgain(s);
}

/** Somebody comes to read it. */
export function lookAtOnce(s: Session): void {
  const r = s.result;
  if (r && hasResult(s) && performance.now() - (looks.get(r)?.at ?? 0) > FRESH_MS) void lookAgain(s);
}

/** Whether a check's button is on the screen: only then a press may stand behind one. Asked anew with every change. */
let waits = false;
export function checksWait(): void {
  const s = State.mode === "expanded" && State.view === "session" && !State.paused ? State.session(State.detailId ?? "") : undefined;
  // While one runs, too: the press that has started it may still be on its way to be looked at.
  const on = !!s && hasResult(s) && !!s.result!.checks?.checks.length;
  if (on === waits) return;
  waits = on;
  void IslandBridge.checksWait(on);
}

/** Runs the project's checks. Resolves with a word for why they didn't start, or null. */
export async function runChecks(s: Session, anchor: Anchor): Promise<string | null> {
  const r = s.result;
  const checks = r?.checks?.checks ?? [];
  if (!r || r.running || !checks.length) return null;
  r.running = { id: checks[0].id, line: checks.map((check) => check.line).join(" · "), at: Date.now() };
  State.notify();
  let why: string | null = null;
  try {
    const ran = await IslandBridge.checkRun(s.id, checks.map((check) => check.id), anchor);
    const now = new Set(ran.map((one) => one.check));
    r.ran = [...r.ran.filter((one) => !now.has(one.check)), ...ran];
    for (const one of ran) State.step(s, `${mark(one)} ${one.line}`);
  } catch (err) {
    why = String(err).replace(/^Error:\s*/, "");
    void Bridge.log(`the checks didn't start: ${why}`);
  }
  r.running = null;
  State.notify();
  await lookAgain(s);
  return why;
}

const mark = (ran: Ran): string => (ran.outcome === "passed" ? "✓" : ran.outcome === "failed" ? "✗" : "·");

export function stopChecks(s: Session): void {
  void IslandBridge.checkStop(s.id);
}

/** The user picks a check for the project. Resolves with a word for why it can't be one, or null. */
export async function addCheck(s: Session, line: string): Promise<string | null> {
  const r = s.result;
  if (!r?.turned?.root) return "project";
  try {
    r.checks = await IslandBridge.checkAdd(r.turned.root, line);
    return null;
  } catch (err) {
    return String(err).replace(/^Error:\s*/, "");
  } finally {
    State.notify();
  }
}

export async function removeCheck(s: Session, id: string): Promise<void> {
  const r = s.result;
  if (!r?.turned?.root) return;
  r.checks = (await IslandBridge.checkRemove(r.turned.root, id)) ?? r.checks;
  r.ran = r.ran.filter((ran) => ran.check !== id);
  State.notify();
}

/** What the session's worktree has of its own, into the project, or out of it again. Resolves with what to say of it; null: nothing came of it. */
export async function bring(s: Session): Promise<Given | null> {
  const r = s.result;
  if (!r?.turned?.root) return null;
  const given = await IslandBridge.treeBring(r.turned.root, r.brought);
  if (given?.done.length) r.brought = !r.brought;
  State.notify();
  return given;
}

/** Files as they were before the turn, or, with `again`, as it left them. Resolves with those that stay as they are. */
export async function giveBack(s: Session, files: string[], again: boolean): Promise<string[]> {
  const r = s.result;
  if (!r || !files.length) return [];
  const { done, left } = (await IslandBridge.turnRestore(s.id, files, again)) ?? { done: [], left: files };
  for (const file of done) {
    // Whole one way or the other: none of its parts is by itself any more.
    r.parts.delete(file);
    if (again) r.given.delete(file);
    else r.given.add(file);
  }
  State.notify();
  void lookAgain(s);
  return left;
}

/** One part of a file's change goes back, or comes again. False: the file is another since. */
export async function givePartBack(s: Session, file: string, part: number, again: boolean): Promise<boolean> {
  const r = s.result;
  if (!r || !(await IslandBridge.turnRestorePart(s.id, file, part, again))) return false;
  const parts = new Set(r.parts.get(file));
  if (again) parts.delete(part);
  else parts.add(part);
  if (parts.size) r.parts.set(file, parts);
  else r.parts.delete(file);
  State.notify();
  void lookAgain(s);
  return true;
}
