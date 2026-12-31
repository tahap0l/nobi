// The mascot's own mind, where it gathers and asks: this page is always there, and hears of everything that happens to
// it. What it feels comes from its temper (temper-link.ts), whoever wrote it; that agents finished something, that a
// day began or somebody came back, from here. When that adds up (src/core/muse.ts), and Rust finds a moment for it
// (src-tauri/src/muse.rs), whoever answers the user's questions is asked what it is about next. Once a day it looks
// back (src/core/muse-self.ts).
//
// With nobody to think for it, it still likes what it was stroked for, has its hour and its wish, and its day is kept
// as a list. With the switch off nothing here is kept, and nothing is sent.

import { AIMS, MINUTES, mayAim, type Act, type Aim, type AimSees } from "../baykus/aim";
import { aims } from "../baykus/aim-link";
import { dayOf, type Feeling } from "../baykus/temper";
import { mascot } from "../baykus/temper-link";
import { Bridge, onEvent, type MuseBook } from "../core/bridge";
import { familyOf, natureOf } from "../core/character";
import { makerOf } from "../core/mind";
import {
  isTold, LONG_QUIET, readThought, remembered, RUNS_OUT, thoughtFor, Urge,
  type Happened, type Thinker, type ThoughtSees, type Trace,
} from "../core/muse";
import {
  born, dayName, dayNumber, isBecame, likedFor, lookBack, metAt, nightFor, readNight, rowsOf, stepsFor, wakesAs, wishesFor,
  type Became, type Day,
} from "../core/muse-self";
import { State } from "../core/state";
import { dateFormat, getLang } from "../i18n/core";

const [BECAME, DAY] = ["nobi.became", "nobi.day"] as const;
const LOOKS_MS = 20_000;
/** It waits so long for a moment, and then half of it is forgotten. */
const PATIENCE_MS = 10 * 60_000;
const QUIET_MS = 40 * 60_000;
const TWO_DAYS_MS = 2 * 86_400_000;
const [MOST_TRACE, MOST_AIMS] = [300, 60];
/** So long after it did something by itself a kind touch is meant for that. */
const FOR_THAT_S = 20;
const KIND: ReadonlySet<Feeling> = new Set<Feeling>(["stroke", "tickle", "kind", "praise"]);
/** Somebody has come to it. */
const COMES: ReadonlySet<Feeling> = new Set<Feeling>(["stroke", "tickle", "talk", "greeting"]);
/** Something was said in a talk; a bubble that was only opened and closed is none. */
const SPOKEN: ReadonlySet<Feeling> = new Set<Feeling>(["asked", "kind", "harsh", "thanks", "greeting", "farewell", "laugh", "praise", "name", "shush"]);
/** On its way from one place to another it does no small thing of its own. */
const OUTINGS: ReadonlySet<string> = new Set(["walk", "run", "hop", "sneak", "peek"]);

interface Days extends Day {
  v: 1;
  trace: Trace[];
  aims: { aim: Aim; from: number; until: number }[];
  /** Of what it said by itself, how much was read and how much ran out. */
  read: number;
  unread: number;
}
const NO_DAYS = (): Days => ({ v: 1, trace: [], aims: [], read: 0, unread: 0 });

function kept<T>(key: string, is: (it: unknown) => it is T): T | null {
  try {
    const it: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return is(it) ? it : null;
  } catch {
    return null;
  }
}
const isDays = (it: unknown): it is Days => {
  const s = it as Partial<Days> | null;
  return !!s && s.v === 1 && Array.isArray(s.trace) && s.trace.every((one) => Array.isArray(one) && typeof one[0] === "string" && Number.isFinite(one[1])) &&
    Array.isArray(s.aims) && s.aims.every((one) => AIMS.includes(one?.aim) && Number.isFinite(one.from) && Number.isFinite(one.until)) && Number.isFinite(s.read) && Number.isFinite(s.unread);
};
const keep = (key: string, it: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(it));
  } catch {
    // Full, or forbidden: then it is as it was yesterday.
  }
};

const urge = new Urge();
let days = NO_DAYS();
let became: Became | null = null;
/** Something was said since its bubble was opened. */
let spoken = false;
let quietSince = Date.now();
/** Since when it has had something to think about, and the time before which it would rather not. */
let waits = 0;
let notBefore = 0;
/** The aim whose end it has taken note of already. */
let ends = 0;
let lastAct: Act | null = null;
let thinks = false;
let hats = 0;
/** A number that grows with every hat, over the months. */
const hatsSoFar = (): number => State.settings.knitted.month * 1000 + State.settings.knitted.hats;

const isOn = (): boolean => State.settings.muse && State.settings.buddy;
const works = (): boolean => State.sessions.some((s) => s.state === "working" || s.state === "thinking");

function become(next: Became): void {
  if (next === became) return;
  became = next;
  keep(BECAME, next);
  aims().become({ favourite: next.favourite, hour: next.hour, play: next.leans.play as 0 | 1 | 2, close: next.leans.close as 0 | 1 | 2 });
}
const self = (): Became => became ?? (became = kept(BECAME, isBecame) ?? born(familyOf(State.settings.mascotTheme)));

/** Something happens to it. */
export function happens(what: Happened, at = Date.now()): void {
  if (!isOn()) return;
  if (isTold(what)) {
    days.trace = [...days.trace.filter(([, when]) => at - when < TWO_DAYS_MS), [what, at] as Trace].slice(-MOST_TRACE);
    keep(DAY, days);
  }
  if (what !== "near") quietSince = at;
  urge.happens(what, at);
  const is = self();
  const fulfilled = is.wish && !is.cameTrue && is.wished === dayNumber(at) && { window: "seat", song: "song", nap: "nap", stroke: "stroke", hat: "hat", walk: "" }[is.wish] === what;
  if (fulfilled) cameTrue();
}

/** What it had wished for has come true: joy, a sign over its head, and something to remember. */
function cameTrue(): void {
  const is = self();
  if (!is.wish || is.cameTrue) return;
  become({ ...is, cameTrue: true });
  aims().rejoice({ window: "window", song: "note", nap: "moon", stroke: "heart", walk: "spark", hat: "spark" }[is.wish]);
  void Bridge.museKeep("was", "wish", "here");
  happens("wish");
}

let sleptAt = 0;
function felt(what: Feeling, _much: number, at: number): void {
  if (!isOn()) return;
  if (what === "talk") spoken = false;
  if (SPOKEN.has(what)) spoken = true;
  if (what === "sleep") sleptAt = at;
  if (what === "wake" && sleptAt && at - sleptAt > 5 * 60_000) happens("nap", at);
  // The first of all windows is worth remembering.
  if (what === "seat") void Bridge.museKeep("was", "window", "here");
  if (what !== "left" || spoken) happens(what, at);
  const today = dayNumber(at);
  let is = self();
  if (COMES.has(what)) is = metAt(is, new Date(at).getHours(), today);
  const { did } = mascot().read();
  if (KIND.has(what) && did && did.ago < FOR_THAT_S && !OUTINGS.has(did.what)) is = likedFor(is, did.what, today);
  become(is);
}

// ── A thought ────────────────────────────────────────────────────────────────

const thinkerOf = (who: string, stays: string): Thinker => ({ here: stays === "here", by: stays || makerOf(who) });

function seesNow(now: number): AimSees {
  const it = aims();
  return { now, hour: new Date(now).getHours(), day: dayOf(State.settings.mascotTheme), reading: mascot().read(), works: works(), roam: State.settings.buddyRoam, last: it.past(), self: it.self() };
}

const middle = ([least, most]: readonly [number, number]): number => Math.round((least + most) / 2);

/** The line it says is over: read, answered, or gone by itself. After this long nobody waits for that any more. */
const SAID_BY_MS = 20_000;
let saidIt: (() => void) | null = null;
const isSaid = () => new Promise<void>((done) => {
  const wait = window.setTimeout(done, SAID_BY_MS);
  saidIt = () => { window.clearTimeout(wait); window.setTimeout(done, AFTER_IT_MS); };
});
/** And a breath after it. */
const AFTER_IT_MS = 600;

async function think(): Promise<void> {
  const may = await Bridge.museMay();
  if (!may) return;
  const now = Date.now();
  const book: MuseBook = (await Bridge.museRead()) ?? { kept: [], pages: [], lines: [] };
  const is = self();
  const sees = seesNow(now);
  const today = dayNumber(now);
  const told: ThoughtSees = {
    now, lang: getLang(), is: natureOf(State.settings.mascotTheme), mood: sees.reading.mood, trace: days.trace, past: days.aims.filter((one) => dayNumber(one.from) === today), aim: aims().now(),
    offered: AIMS.filter((aim) => mayAim(aim, sees)), wish: is.wished === today && !is.cameTrue ? is.wish : null, leans: is.leans,
    kept: State.settings.museKeeps ? remembered(book.kept.filter((one) => !one.told), thinkerOf(may.who, may.stays), now, getLang(), 4) : [], said: book.lines, speaks: may.speaks, lastAct,
  };
  const raw = await Bridge.museAsk(false, thoughtFor(told));
  if (!raw) return;
  urge.rest();
  waits = 0;
  const it = readThought(raw, told);
  const at = Date.now();
  if (it.again) notBefore = at + it.again * 60_000;
  // It says it first: over its head there is room for one thing, and one who has something to say says it and goes.
  if (it.say && (await Bridge.museSay(it.say))) {
    if (it.about !== null) void Bridge.museUsed([it.about], true);
    await isSaid();
  }
  const aim = it.aim === "same" ? told.aim?.aim ?? null : it.aim;
  // Somebody may have begun something with it meanwhile: a hand comes before its own ideas.
  if (aim && !mascot().read().asleep) {
    aims().begin({ aim, minutes: it.minutes ?? middle(MINUTES[aim]), act: it.act ?? "none" }, "thought");
    if (it.act && it.act !== "none") lastAct = it.act;
  }
}

// ── A day is over ────────────────────────────────────────────────────────────

async function night(): Promise<void> {
  if (!(await Bridge.museNight())) return;
  const now = Date.now();
  const today = dayNumber(now);
  const was = lookBack(self(), today);
  // The day before, up to the hour at which a new one begins.
  const start = new Date(now).setHours(0, 0, 0, 0);
  const from = new Date(start).setDate(new Date(start).getDate() - 1);
  const trace = days.trace.filter(([, at]) => at >= from && at < start);
  const day: Day = { trace, aims: days.aims.filter((one) => one.from >= from && one.from < start) };
  const rows = rowsOf(day);
  const [read, unread] = [days.read, days.unread];
  days = { ...days, trace: days.trace.filter(([, at]) => at >= from), aims: days.aims.filter((one) => one.from >= from), read: 0, unread: 0 };
  keep(DAY, days);
  const steps = stepsFor(was, trace, { read, unread }, today);
  const wishes = wishesFor(was, { walks: State.settings.buddyRoam !== "still", music: State.settings.islandMedia, knits: State.settings.knitted.hats > 0 });
  const own = (options: typeof wishes) => options[Math.floor(Math.random() * options.length)] ?? null;
  // Nobody was there, or it has only just been switched on: a wish for today, and no page.
  if (!rows.length) {
    become(wakesAs(was, today, own(wishes), null));
    return void Bridge.musePage(null);
  }
  const book = await Bridge.museRead();
  const who = await Bridge.mindWho();
  let page = { text: null as string | null, wish: null as Became["wish"], step: null as (typeof steps)[number] | null };
  if (who?.agreed) {
    const about = thinkerOf(who.who, who.stays);
    const told = State.settings.museKeeps ? remembered((book?.kept ?? []).filter((one) => one.kind === "said" && one.at >= from && one.at < start), about, now, getLang(), 3) : [];
    const asks = {
      lang: getLang(), is: natureOf(State.settings.mascotTheme), weekday: dateFormat({ weekday: "long" }, "en").format(from), rows,
      came: was.cameTrue && was.wished === today - 1 ? was.wish : null, kept: told, now, leans: [], wishes, steps,
    };
    const raw = await Bridge.museAsk(true, nightFor(asks));
    if (raw) page = readNight(raw, asks);
  }
  become(wakesAs(was, today, page.wish ?? own(wishes), page.step ?? (who?.agreed ? null : steps[0] ?? null)));
  void Bridge.musePage({ day: dayName(from), text: page.text ?? "", rows });
}

// ── Now and then ─────────────────────────────────────────────────────────────

async function look(): Promise<void> {
  if (!isOn() || thinks) return;
  const now = Date.now();
  const aim = aims().now();
  if (aim && aim.n !== ends && aim.until - now < 2 * 60_000) {
    ends = aim.n;
    urge.passes(RUNS_OUT, now);
  }
  if (now - quietSince > QUIET_MS) {
    quietSince = now;
    urge.passes(LONG_QUIET, now);
  }
  const knitted = hatsSoFar();
  if (knitted > hats) {
    happens("hat");
    void Bridge.museKeep("was", "hat", "here");
  }
  hats = knitted;
  thinks = true;
  try {
    await night();
    if (!urge.is(now) || now < notBefore) return void (waits = 0);
    waits ||= now;
    if (now - waits > PATIENCE_MS) {
      urge.halve(now);
      return void (waits = 0);
    }
    if (!mascot().read().asleep) await think();
  } finally {
    thinks = false;
  }
}

/** The switch: with it off it is as any other day, and what it had become comes back with it. */
function switched(): void {
  if (!isOn()) return;
  if (!became) {
    days = kept(DAY, isDays) ?? NO_DAYS();
    const is = self();
    became = null;
    become({ ...is });
  }
}

export function hearMind(): void {
  hats = hatsSoFar();
  switched();
  mascot().onFelt(felt);
  // One aim ends where the next begins, or by itself.
  let last = aims().now();
  aims().watch((now) => {
    const at = Date.now();
    if (isOn() && last && last.n !== now?.n) {
      days.aims = [...days.aims.filter((one) => at - one.from < TWO_DAYS_MS), { aim: last.aim, from: last.from, until: Math.min(at, last.until) }].slice(-MOST_AIMS);
      keep(DAY, days);
      const is = self();
      if (is.wish === "walk" && last.aim === "explore" && Math.min(at, last.until) - last.from >= 10 * 60_000) cameTrue();
    }
    last = now;
  });
  window.setInterval(() => void look(), LOOKS_MS);
  State.subscribe(switched);
  void onEvent<boolean>("muse-heard", (read) => {
    days = { ...days, read: days.read + Number(read), unread: days.unread + Number(!read) };
    keep(DAY, days);
    saidIt?.();
    saidIt = null;
  });
  // "Start over", in Settings.
  window.addEventListener("storage", (e) => {
    if (e.key !== BECAME || e.newValue) return;
    became = null;
    become({ ...self() });
  });
}
