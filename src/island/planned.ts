// What becomes of what was planned (core/planned.ts). Rust starts it (src-tauri/src/planned.rs); the island has the sessions
// before it, and says which of them that is, how its turn has ended, when the session is done that another one waits for, and
// when a plan's limit is over after all. What ended comes as a letter, like any run the mascot was sent off for.

import { asksYou } from "../core/attention";
import { Bridge, IslandBridge, onEvent } from "../core/bridge";
import type { FactRow } from "../core/nudge";
import { Plans, type Planned } from "../core/planned";
import { sealSaid, standsSaid, titleOf } from "../core/planned-said";
import { resetsNext } from "../core/plan-stop";
import { isFrom, type Sent } from "../core/send-off";
import { State, type Session } from "../core/state";
import { comesBack, inLetter, rowOf } from "./letters";

/** The session of a run, if it is there. */
const sessionOf = (one: Planned): Session | undefined => (one.run?.session ? State.session(one.run.session) : undefined);

/** Nothing goes on in it until its user has answered. */
const asksNow = (s: Session): boolean => s.state === "approval" || s.state === "elsewhere" || s.state === "question" || State.approvals.some((a) => a.sessionId === s.id);

/** The run of one that comes again waits for an answer. */
export function planWaits(one: Planned): boolean {
  const s = sessionOf(one);
  return !!s && asksNow(s);
}

/** Those that rested as the island came up, by Claude Code's own word: what they were at was done by then. */
let rested = new Set<string>();

/** Whether its turn came to its end; null: it is still on, it goes on with an answer, or nobody can tell. */
function isDone(s: Session): boolean | null {
  if (!s.over) return null;
  switch (s.state) {
    case "finished": return true;
    case "error": return false;
    case "ratelimit": return s.limit?.goesOn ? null : false;
    case "idle": return s.stopped ? false : rested.has(s.id) ? true : null;
    default: return null;
  }
}

/** What Rust was told last, so that it is told once. */
const told = new Map<string, string>();
function tell(key: string, what: string, does: () => void): void {
  if (told.get(key) === what) return;
  told.set(key, what);
  does();
}

/** One that started once, by itself: its name goes with what the mascot says in the morning. */
interface Gone {
  title: string;
  to: Sent;
  at: number;
  session: string;
}
let gone: Gone[] = [];
/** So many of them, and for so long. */
const MOST_GONE = 20;
const KEPT_MS = 36 * 3_600_000;

function lookAt(one: Planned, now: number): void {
  const { when, run } = one;
  if (when.on === "after" && !one.asks) {
    const s = State.session(when.session);
    const done = s ? isDone(s) : false;
    const since = s?.stateSince ?? now;
    if (done !== null) tell(`after/${one.id}`, `${when.session}/${done}/${s?.stateSince}`, () => void IslandBridge.plannedAfter(when.session, done, since));
  }
  if (when.on === "limit" && !one.asks && when.at > now) {
    const plan = one.wish.agent === "claude" || one.wish.agent === "codex" ? State.plans[one.wish.agent] ?? null : null;
    const at = resetsNext(plan, now);
    // Two reports of one window name its end some seconds apart.
    if (at && Math.abs(at - when.at) > 90_000) tell(`limit/${one.id}`, String(at), () => void IslandBridge.plannedLimit(one.id, at));
  }
  if (run && !run.session) {
    const to: Sent = { agent: one.wish.agent, name: one.agent, home: one.wish.folder, folder: run.folder, tree: run.tree };
    const its = State.sessions.find((s) => isFrom(to, run.at, s));
    if (its) tell(`heard/${one.id}`, `${run.at}/${its.id}`, () => void IslandBridge.plannedHeard(one.id, run.at, its.id));
  }
  // What came of it may be looked at a while after its turn was over: then it is told once more.
  const at = run?.at ?? one.last?.at;
  const s = at === undefined ? undefined : State.session(run?.session ?? heardOf.get(at) ?? "");
  if (!s || at === undefined) return;
  heardOf.set(at, s.id);
  if (!s.over || (s.state !== "finished" && s.state !== "error" && s.state !== "ratelimit" && asksYou(s) === null)) return;
  if (s.state === "ratelimit" && s.limit?.goesOn) return;
  const { seal, says } = rowOf(s);
  const failed = seal === "failed" && cameToNothing(s);
  tell(`over/${one.id}`, `${at}/${seal}/${failed}/${says}`, () => void IslandBridge.plannedOver(one.id, at, seal, failed, says));
}

/** It broke off, or left the tests red over what it has changed. One that only looked and found them red has done its work. */
const cameToNothing = (s: Session): boolean => s.state !== "finished" || !!s.result?.turned?.files.length;

/** The session of a run, by the moment that began. */
const heardOf = new Map<number, string>();

export function lookAtPlans(now = Date.now()): void {
  const all = Plans.all();
  for (const key of told.keys()) if (!all.some((one) => key.endsWith(`/${one.id}`))) told.delete(key);
  for (const one of all) lookAt(one, now);
  gone = gone.filter((one) => now - one.at < KEPT_MS);
  for (const one of gone) one.session ||= State.sessions.find((s) => isFrom(one.to, one.at, s))?.id ?? "";
  // What began by itself stays on the list, however quiet it is: nobody was there to see it come or go.
  State.stays = new Set([...all.flatMap(({ run }) => run?.session ?? []), ...gone.filter(({ session }) => session && !seen(session)).map(({ session }) => session)]);
}

/** Its user has looked at how it ended. */
const seen = (id: string): boolean => {
  const s = State.session(id);
  return !!s && s.over && !s.fresh && !asksNow(s);
};

/** Those that couldn't start, and why: nobody has told their user yet, whatever stands on the island. */
export const plansThatAsk = (now = new Date()): FactRow[] =>
  Plans.all().filter((one) => one.asks && !one.run).map((one) => ({ time: "", text: titleOf(one), is: standsSaid(one, false, now).says }));

/** What there is to say of a night: what waits for an answer, what couldn't start, and how the rest has ended since then. */
export function plansOfTheNight(since: number, now = new Date()): FactRow[] {
  const [waits, ended]: [FactRow[], FactRow[]] = [[], []];
  const say = (id: string | undefined, text: string) => {
    const s = id ? State.session(id) : undefined;
    if (!s) return;
    if (asksNow(s)) waits.push({ time: "", text, is: sealSaid("asks") });
    // What is in a letter is told there.
    else if (s.over && s.fresh && !inLetter(s)) ended.push({ time: "", text, is: sealSaid(rowOf(s).seal) });
  };
  for (const one of Plans.all()) say(one.run?.session ?? (one.last && one.last.at >= since ? heardOf.get(one.last.at) : undefined), titleOf(one));
  for (const { session, title } of gone) say(session, title);
  return [...waits, ...plansThatAsk(now), ...ended];
}

interface Began {
  id: number;
  at: number;
  pressed: boolean;
  sent: Sent;
}

/** One has begun. Whoever pressed for it has the terminal before them; of any other the mascot brings word. */
export function began({ id, at, pressed, sent }: Began): void {
  if (!pressed) {
    comesBack(sent, at);
    const one = lastKnown.get(id);
    if (one && one.when.on !== "again") gone = [{ title: titleOf(one), to: sent, at, session: "" }, ...gone].slice(0, MOST_GONE);
  }
  lookAtPlans();
}

/** Once the sessions are there that were there before the island. */
export function watchPlans(): void {
  rested = new Set(State.sessions.filter((s) => s.watched && s.state === "idle").map((s) => s.id));
  void onEvent<Began>("planned-began", began);
  Plans.subscribe(() => {
    for (const one of Plans.all()) lastKnown.set(one.id, one);
    lookAtPlans();
    State.notify();
  });
  State.subscribe(() => lookAtPlans());
  Plans.load(Bridge.planned);
}

/** One that has begun is off the list before the word of it comes. */
const lastKnown = new Map<number, Planned>();
