// From a finished turn to a tidy desk, as the island has it done (finish.rs): where the work stands is looked at while the
// session's page is open, and each step is a press there. What comes next is core/finish.ts's to say.

import { needsUser } from "../core/attention";
import { Bridge, IslandBridge, type Anchor } from "../core/bridge";
import { pullOf, trackOf, type Aim, type ChecksOver, type Pull, type PullDraft, type Sorry, type Stand, type Station, type Ticked, type Work } from "../core/finish";
import { State, type Session } from "../core/state";
import { t } from "../i18n/island";

/** Between two looks at a page that is open; where a look takes long, so many times that, and a minute at most. */
const LOOK_MS = 6_000;
const LAZY = 15;
const LONGEST_MS = 60_000;
/** Between two looks at a pull request there, which asks its server (finish/ours.rs asks no more often than that either). */
const PULL_MS = 20_000;

interface Look {
  stand: Stand | null;
  at: number;
  took: number;
  busy: boolean;
  pulled: number;
  /** What had come of its turn by then: another turn, or its files only now, and it is looked at anew at once. */
  of: unknown;
}
const looks = new WeakMap<Session, Look>();
const lookOf = (s: Session): Look => {
  const look = looks.get(s) ?? { stand: null, at: -Infinity, took: 0, busy: false, pulled: -Infinity, of: null };
  looks.set(s, look);
  return look;
};

/** Where its work lies: the work tree that its last turn was taken in, as its agent may have gone elsewhere since. */
export const placeOf = (s: Session): string => s.result?.turned?.root || s.cwd;

const cameOf = (s: Session): unknown => s.result?.turned ?? s.result;

/** Its agent is at nothing, and waits for nobody. */
const rests = (s: Session): boolean => !s.far && s.over && !!placeOf(s) && !needsUser(s) && !State.paused;

/** Where its work stands; null while nobody knows, and while its agent is at it. */
export const standOf = (s: Session): Stand | null => (rests(s) ? looks.get(s)?.stand ?? null : null);

const worked = (s: Session): boolean => s.changes.length > 0 || !!s.lastTurn?.files;

/** The stations its page shows; none where there is nothing to finish. */
export const stationsOf = (s: Session): Station[] => (s.far ? [] : trackOf(standOf(s), worked(s)));

/** Looks where it stands. Nobody is asked but git on this computer. */
export async function lookNow(s: Session): Promise<void> {
  const look = lookOf(s);
  if (look.busy || !rests(s)) return;
  look.busy = true;
  look.of = cameOf(s);
  const from = performance.now();
  const stand = await IslandBridge.finishLook(s.id, placeOf(s), s.prompt || s.title, s.agent || "claude");
  look.busy = false;
  look.at = performance.now();
  look.took = look.at - from;
  if (JSON.stringify(stand) === JSON.stringify(look.stand)) return;
  look.stand = stand;
  // On a branch made for the commit, or back on everybody's: its agent says so only with its next turn.
  if (stand?.branch && [s.root, s.cwd].includes(placeOf(s))) s.branch = stand.branch;
  State.notify();
}

/** How its pull request stands, which its server has to say. */
async function askPull(s: Session, atOnce = false): Promise<void> {
  const look = lookOf(s);
  look.pulled = performance.now();
  const pull = await IslandBridge.finishPull(placeOf(s), atOnce);
  if (!look.stand || !pull || JSON.stringify(pull) === JSON.stringify(look.stand.pull)) return;
  look.stand = { ...look.stand, pull };
  State.notify();
  // Once it is merged git here has to say what that leaves to do.
  if (pull.state !== "open") void lookNow(s);
}

/** This session's page is open: to be called as often as it is drawn. */
export function lookAtFinish(s: Session): void {
  const look = lookOf(s);
  if (!rests(s) || look.busy) return;
  const now = performance.now();
  const pause = Math.min(LONGEST_MS, Math.max(LOOK_MS, look.took * LAZY));
  if (look.of !== cameOf(s) || now - look.at >= pause) void lookNow(s);
  else if (look.stand && pullOf(look.stand)?.state === "open" && now - look.pulled >= PULL_MS) void askPull(s);
}

/** Whether a button of these may be on the screen: only then a press can stand behind one. Asked anew with every change. */
let waits = false;
export function finishWaits(): void {
  const s = State.mode === "expanded" && State.view === "session" ? State.session(State.detailId ?? "") : undefined;
  const on = !!s && stationsOf(s).length > 0;
  if (on === waits) return;
  waits = on;
  void IslandBridge.finishWaits(on);
}

// ── The steps ────────────────────────────────────────────────────────────────

/** What a refused step says, whichever way it says it. */
export function asSorry(err: unknown): Sorry {
  const its = (err && typeof err === "object" ? err : {}) as Partial<Sorry>;
  if (typeof its.why === "string") return { why: its.why, said: its.said ?? "", names: its.names ?? [], changed: its.changed ?? [] };
  void Bridge.log(`finish: a step broke off: ${err instanceof Error ? err.name : typeof err}`);
  return { why: "git", said: "", names: [], changed: [] };
}

/** What came of a step: its answer, or why there is none. */
export type Came<T> = { done: T } | { sorry: Sorry };

async function step<T>(s: Session, does: () => Promise<T>): Promise<Came<T>> {
  try {
    return { done: await does() };
  } catch (err) {
    return { sorry: asSorry(err) };
  } finally {
    // Whatever came of it, things may stand otherwise now.
    lookOf(s).at = -Infinity;
    await lookNow(s);
  }
}

export const workOf = async (s: Session): Promise<Came<Work>> => {
  try {
    return { done: await IslandBridge.finishFiles(s.id, placeOf(s)) };
  } catch (err) {
    return { sorry: asSorry(err) };
  }
};

export const commit = (s: Session, ticked: Ticked, branch: string | null, message: string, anchor: Anchor) =>
  step(s, async () => {
    const made = await IslandBridge.finishCommit(s.id, ticked, branch, message, anchor);
    State.step(s, `✓ ${t("fin.committed")} · ${made.commit} · ${t("turn.files", { n: made.files })}`);
    return made;
  });

export const push = (s: Session, head: string, branch: string | null, anchor: Anchor) =>
  step(s, async () => {
    await IslandBridge.finishPush(s.id, placeOf(s), head, branch, anchor);
    State.step(s, `✓ ${t("fin.pushed")}`);
  });

export const openPull = (s: Session, head: string, draft: PullDraft, anchor: Anchor) =>
  step(s, async () => {
    const pull: Pull = await IslandBridge.finishOpen(placeOf(s), head, draft, anchor);
    State.step(s, `✓ ${t("fin.opened")} · #${pull.number}`);
    return pull;
  });

export const tidy = (s: Session, anchor: Anchor) =>
  step(s, async () => {
    const branch = await IslandBridge.finishTidy(s.id, placeOf(s), anchor);
    State.step(s, `✓ ${t("fin.tidied")} · ${branch}`);
    return branch;
  });

export const aimOf = async (s: Session): Promise<Came<Aim>> => {
  try {
    const aim = await IslandBridge.finishTarget(placeOf(s));
    // There is one already: from now on it is looked after.
    if (aim.pull) await lookNow(s);
    return { done: aim };
  } catch (err) {
    return { sorry: asSorry(err) };
  }
};

/** Nobi looks after its pull request no longer. */
export async function forgetPull(s: Session): Promise<void> {
  await IslandBridge.finishForget(placeOf(s));
  lookOf(s).at = -Infinity;
  await lookNow(s);
}

/** The session whose work a pull request is, as far as its page has been looked at. */
export const sessionOf = (over: ChecksOver): Session | undefined =>
  State.sessions.find((s) => {
    const stand = looks.get(s)?.stand;
    return stand?.branch === over.branch && stand.pull?.number === over.number;
  });
