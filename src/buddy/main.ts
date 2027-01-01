// The desktop mascot window (src-tauri/src/buddy.rs): the island's mascot in a
// small window of its own, dragged anywhere with the mouse.
//
// It only shows what is going on. The island sends it its mood and its
// reactions (`buddy-mood`, `buddy-emote`); a double click opens the island, where
// every decision is still taken, a single click pokes it and a right click opens
// its menu. Dragging spreads its wings, letting go lands it; let go past a side
// of the screen it slips behind that and peeks. Thrown it flies, on a window it
// sits: where to is worked out in Rust (`fling.rs`, `perch.rs`), and drawn here.
//
// Whether it is there at all is Rust's to say (`presence.rs`: `buddy-come`,
// `buddy-go`); how it comes and goes is drawn here (`scenes.ts`).
//
// Left alone it finds things to do in its place (the engine: owl.ts), and now and
// then it sets out: a few steps at a walk, at a run, in hops or on tiptoe, or
// down under its window's edge for a look about (`outings.ts` says when and how,
// Rust whether and where to). What it is about for the next while has a say in
// all of that (`about.ts`): where it goes, where its eyes rest, how soon it nods
// off; it begins with an act and ends with one, and asleep it dreams of its day.
//
// Like the island it draws only while something moves: once it has nodded off
// (two minutes of calm, or as soon as Nobi is paused or not to disturb) the
// frame loop stops and costs nothing until something stirs it; where it is free
// to move, it looks after a few minutes whether somebody is there, and is up for
// a short while if so. With the system's
// "reduce motion" setting it keeps still, unless its user has chosen under *How
// lively* that it moves all the same (`still`), so the loop also stops whenever
// nothing changes. Gone, it draws nothing at all: Rust only hides its window,
// and a hidden WebView2 page still gets frames.

import { inTheRound } from "../clay/index";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isAim, isSign, NO_BODY, type Aim, type Body, type Heads, type Rests, type Sign } from "../baykus/aim";
import { aims } from "../baykus/aim-link";
import { Answers } from "../baykus/answers";
import { dreamOf, fresh, isDays, remembers, saw, was, type Days } from "../baykus/dreams";
import { GROUND, OwlEngine, WAYS, nextFrame, type OwlEmote, type OwlMood, type OwlNews, type Touch } from "../baykus/owl";
import { safely } from "../baykus/safely";
import { Stroke } from "../baykus/stroke";
import { dayOf } from "../baykus/temper";
import { mascot } from "../baykus/temper-link";
import { ofDoing } from "../core/activity";
import { pointerIsBeside } from "../core/beside";
import { Bridge, IS_TAURI, onEvent } from "../core/bridge";
import { keepsStill, livelyOf, RESTS } from "../core/lively";
import type { MascotTheme } from "../core/mascot-theme";
import { onReducedMotion, prefersReducedMotion } from "../core/motion";
import { Wardrobe } from "../core/outfit";
import { ofWord, type Pastime } from "../core/pastime";
import { tellScale, watchScale } from "../core/page-scale";
import { BUDDY_ROAM, type Settings } from "../core/settings-model";
import { Sound, type SoundName } from "../core/sound";
import { guardWebview } from "../core/webview";
import { DANCE_MS, Spring } from "../core/anim";
import { DOOR } from "../baykus/carries";
import type { Day } from "../core/satchel";
import type { Timer } from "../core/timers";
import { About, Signs, dozes, regardOf, type World } from "./about";
import { DayOnIt } from "./day";
import { covers, outlineOf, rectsOf, type Outline } from "./outline";
import { Leisure, isThere, pace, type Roam } from "./outings";
import { Post } from "./post";
import {
  COMES, GOES, HURRIES, behind, ducking, ducksFrom, glancing, hurriesFrom, hurrying, landings, peeking, peeks, peering, rising, tuckFor, tumbling,
  type Flight,
} from "./scenes";
import { FINE, Solid } from "./solid";
import { Trail } from "../core/trail";

/** How far the pointer must travel with the button down before it is a drag. */
const DRAG_SLOP = 4;
/** Where nobody says when a drag is over (`Bridge.buddyLift`): no moves for this long and the mascot lands, the hand rests at least. */
const LANDING_MS = 180;
/**
 * No move for this long: the button is up. An OS drag sends the page no pointer
 * events, so a hand that rests and drags on is told apart this way.
 */
const RELEASE_MS = 1500;
/** Calm for this long and the mascot falls asleep (and the loop stops); sooner where it is about to rest (`dozeMs`). */
const DOZE_MS = 120_000;
/** Chosen to be livelier, it shows that soon. */
const SHOWS_IT_MS = 1_500;
/** Due in the middle of a trick, a stroll waits for its end: so often it looks whether that has come. */
const AFTER_TRICK_MS = 1_500;
/** For a look about it is out of sight under its window's edge for so long (s): at least, and up to so much more. */
const AWAY_S = [0.35, 0.75] as const;
/** At work for longer than this, it stretches once that is over. */
const LONG_WORK_MS = 240_000;
/** A mouse that begins to move this near (in the mascot's own widths) turns an ear. */
const HEARS = 5;
/**
 * A mouse this near (in the mascot's own widths) is busy there, or about to grab it: it stays put. Not so for one that has
 * lain there for a while: somebody has put the mascot down, taken the hand away, and looks what it does.
 */
const MOUSE_NEAR = 1.4;
const MOUSE_LIES_MS = 5_000;
/** Its eyes ask where the mouse is this often, and lose interest once it has been still for so long. */
const LOOK_EVERY_MS = 130;
const LOOK_FOR_MS = 2600;
/** A mouse that comes this much nearer in a second (in the mascot's widths) comes fast. */
const COMES_FAST = 7;
/** Carried, and the hand has not moved for this long: it is held. */
const HELD_MS = 700;
/** Let go of slower than this (px a second) it was put down, not dropped. */
const GENTLE = 260;
/** It means to set out: it looks where to for so long first (ms: at least, and up to so much more). */
const LOOKS_FIRST_MS = [520, 380] as const;
/** Stroked a moment ago it stays where the hand was; thrown a moment ago it stays where it landed. */
const STAYS = 0.4;
/**
 * A single click waits this long for a second one before it counts as a poke:
 * the two presses of a double click (which opens the island) are not pokes.
 * As long as the systems' own double-click time (500 ms on Windows and macOS,
 * 400 ms in GTK), so a double click at the usual pace never pokes first.
 */
const POKE_DELAY_MS = 500;
/** A double click this soon after a poke played was meant as one: no frown then. */
const POKE_REGRET_MS = 900;
/**
 * At 100 %: the mascot's width, and its window's (src-tauri/src/buddy.rs
 * `size_for`), which leaves room for badges and sparkles.
 */
const BODY = 96;
const ROOM = { width: 124, height: 156 } as const;
/** So far above the window's bottom edge it stands. */
const GROUND_GAP = 32;
/** The room above it, in its own widths. */
const OVERHANG_SHARE = 56 / 96;
/**
 * The canvas has room for the biggest mascot there is (200 %) from the start: the
 * window shows as much of it as the mascot needs (`stand.rs`). The line it
 * stands on is the same place on the screen whatever the size, so a change of
 * size is only a drawing, and a window that grows or shrinks changes nothing in
 * the picture.
 */
const WIDE = 2 * ROOM.width;
const TALL = 2 * ROOM.height;
const FLOOR = TALL - 2 * GROUND_GAP;

const canvas = document.getElementById("mascot") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const owl = new OwlEngine();
// It stands on something here, in a window that is hardly wider than it is.
owl.shadow = 1;
owl.narrow = true;
// Somebody lives with this one: it minds what goes on, and how it is over minutes is the same in every window.
const self = mascot();
owl.aware = true;
owl.temper = self.temper;
/** When it sets out and how, and how long it naps (`outings.ts`). */
const leisure = new Leisure(Math.random);
const hour = () => new Date().getHours();
/** What it is about, the same in every window (aim-link.ts), and what its body makes of that (about.ts): there from `main` on. */
const link = aims();
let about: About | null = null;
const aimBody = (): Body => about?.body ?? NO_BODY;
/** Calm for this long it falls asleep: two minutes, whatever it is about, and sooner where that is a rest. */
const dozeMs = () => DOZE_MS * dozes(aimBody());
/** How it answered what it was asked the last time: not that way again (answers.ts). */
const answers = new Answers(Math.random);
/** What its user says to the system's wish for less movement (`Settings.buddyMotion`). */
let motion: Settings["buddyMotion"] = "auto";
/** It keeps still. Whatever moves in this window asks here; the engine is told (`applySettings`), and Rust asks itself (hold.rs). */
const still = () => keepsStill({ buddyMotion: motion }, prefersReducedMotion());
/** How big it is, in percent: it grows and shrinks towards the `buddySize` setting. */
const zoom = new Spring(100, 0.24, 1);
/** Where in the window it stands: the middle of its feet. */
const footX = new Spring(ROOM.width / 2, 0.24, 1);
const footY = new Spring(ROOM.height - GROUND_GAP, 0.24, 1);
let body = BODY;

let islandMood: OwlMood = "idle";
let lastStir = performance.now();
let running = false;
let last = 0;
/** How long the next drawing may wait (ms), and what brings it while the loop sleeps until then. */
let pause = 0;
let hurry = () => {};
let carried = false;
let landing: number | null = null;
let dozeTimer: number | null = null;
/**
 * It has nodded off: nothing is left to wait for, so no timer and no frame
 * until something stirs it (a doze check that kept coming
 * back redrew the sleeping mascot about 15 times a second, forever).
 */
let asleep = false;

/** Canvas pixels to a CSS pixel. */
let ratio = 1;
const ratioNow = () => Math.min(2, window.devicePixelRatio || 1);

function size() {
  ratio = ratioNow();
  canvas.width = Math.round(WIDE * ratio);
  canvas.height = Math.round(TALL * ratio);
}

/** What Rust says of where and how big it is (`stand.rs` `Told`). */
interface Stand {
  percent: number;
  /** Its feet in the window, in the window's own (CSS) pixels … */
  x: number;
  y: number;
  /** … once the window is this big. */
  width: number;
  height: number;
  /** Where in that window its feet were until now: from there it moves on, to `x` and `y`. Without: it is there at once. */
  was: [number, number] | null;
  /** The window is about to change. */
  hush: boolean;
}

/** The stand that counts once the window has changed; until then nothing is shown. */
let waiting: Stand | null = null;
let changed = false;
let unhush: number | null = null;
/** The window has changed by then, whatever became of the news of it. */
const HUSH_MS = 320;

/** The canvas is put where the window has the mascot's feet. */
function stand() {
  canvas.style.left = `${footX.value - WIDE / 2}px`;
  canvas.style.top = `${footY.value - FLOOR}px`;
}

function standsSo(next: Stand) {
  if (!next.hush && !waiting) return settleIn(next);
  // What it had on the screen when the hush began is where it goes on from.
  waiting = { ...next, was: waiting ? waiting.was : next.was };
  if (!next.hush) return;
  changed = false;
  canvas.style.opacity = "0";
  if (cuts) {
    outline = null;
    void Bridge.buddyShape([]);
  }
  if (unhush != null) window.clearTimeout(unhush);
  unhush = window.setTimeout(() => waiting && settleIn(waiting), HUSH_MS);
}

/** The window has changed, as far as Rust and the page know: is it the one that was waited for? */
function lookAround() {
  outline = null;
  if (waiting && changed && Math.abs(waiting.width - window.innerWidth) < 2 && Math.abs(waiting.height - window.innerHeight) < 2) settleIn(waiting);
  else if (cuts) wake();
}

function settleIn(next: Stand) {
  if (unhush != null) window.clearTimeout(unhush);
  unhush = null;
  waiting = null;
  const from = gone || still() ? null : next.was;
  if (from) {
    // On its way still from an earlier change: it goes on from where it is.
    footX.value += from[0] - footX.target;
    footY.value += from[1] - footY.target;
    footX.target = next.x;
    footY.target = next.y;
    zoom.target = next.percent;
  } else {
    footX.set(next.x);
    footY.set(next.y);
    zoom.set(next.percent);
  }
  stand();
  if (!gone) {
    canvas.style.opacity = "1";
    // Now, not at the next frame: the window is there already.
    draw(performance.now());
  }
  wake();
}

/**
 * Linux without a compositing manager: the window is cut to what is drawn here
 * (`outline.ts`), and this says what that is. Rust knows whether it has to be
 * (`buddy-cut`).
 */
let cuts = false;
let outline: Outline | null = null;
let cutAt = -Infinity;
/** The room left around the mascot, in CSS pixels, and how soon the cut closes up again behind a movement. */
const CUT_ROOM = 7;
const CUT_EVERY_MS = 450;

function cut(now: number) {
  if (!cuts || waiting) return;
  // The part of the canvas the window shows.
  const box = canvas.getBoundingClientRect();
  const width = Math.round(Math.min(window.innerWidth, WIDE) * ratio);
  const height = Math.round(Math.min(window.innerHeight, TALL) * ratio);
  const { data } = ctx.getImageData(Math.round(-box.left * ratio), Math.round(-box.top * ratio), width, height);
  if (outline && now - cutAt < CUT_EVERY_MS && covers(outline, data, width, height)) return;
  const next = outlineOf(data, width, height, Math.round(CUT_ROOM * ratio));
  const same = outline?.width === width && outline.height === height && outline.mask.every((shown, i) => shown === next.mask[i]);
  outline = next;
  cutAt = now;
  if (!same) void Bridge.buddyShape(rectsOf(next));
}

/** Which part of its window it fills: the mouse goes past the rest, to what lies below. */
const solid = new Solid(WIDE, TALL, (parts) => void Bridge.windowParts(parts));

/** Out of sight under its window's edge for a look about, and Rust knows that nothing of it is there to press. */
let unseen = false;

/** `soon`: it is the last drawing for a while. */
function fill(now: number, soon = false) {
  const hidden = !cuts && scene?.kind === "peek" && below >= 1;
  if (hidden && !unseen) solid.none(window.innerHeight);
  unseen = hidden;
  if (hidden) return;
  // In a hand, on its way or changing its size it would be told of too late; without a compositor `cut` does it.
  if (cuts || gone || waiting || carried || dragging || down || moving()) solid.whole();
  else solid.look(now, canvas.getBoundingClientRect(), (small) => safely(small.canvas, () => paint(small, FINE)), soon);
}

// ── Coming, going, hiding ───────────────────────────────────────────────────

/** Out of sight, with nothing to draw, until Rust says "buddy-come" (in a plain browser it is simply there). */
let gone = IS_TAURI;
/**
 * What it is in the middle of, and since when: coming, going, down under its window's edge for a look about
 * (out of sight for `away` seconds), or up from there in a hurry.
 */
let scene: { kind: "come" | "go" | "up"; at: number } | { kind: "peek"; at: number; away: number } | null = null;
/** How far below its window's edge it is (`scenes.ts`). */
let below = gone ? 1 : 0;
/** The side of the screen it lives behind, and how far behind it is: 0 in the open, 1 peeking, 2 out of sight. */
let edge: Settings["buddyEdge"] = "";
const tuck = new Spring(0, 0.42, 0.78);
/** Called on, it comes all the way out from behind the edge for a while. */
let outUntil = -Infinity;
const OUT_MS = 3500;
/** Told to sleep: only a click, a request or a second word wakes it. */
let napping = false;
/** What it shows the user on the screen: where that is from its face, in its window's widths, and whether it holds out a wing to it (`point/mascot.rs`). */
let shows: [number, number, boolean] | null = null;
/** For that it isn't at home. */
let away = false;

/** Something the user has to see: it comes out from behind the edge for it, and wakes up. */
function calls(mood: OwlMood): boolean {
  return mood === "approval" || mood === "question" || mood === "danger" || mood === "finished" || mood === "error";
}

function tuckedTo(): number {
  if (!edge) return 0;
  if (scene?.kind === "go" || gone) return 2;
  if (dragging || carried || stroll || thrown || talks || away || owl.carries.door || owl.carries.up || calls(islandMood) || performance.now() < outUntil) return 0;
  return hovered ? 0.6 : 1;
}

/** Rust has shown the window, empty: it comes out. */
function come() {
  const back = scene?.kind === "go";
  gone = false;
  napping = false;
  scene = null;
  canvas.style.transition = "";
  canvas.style.opacity = waiting ? "0" : "1";
  if (still()) {
    below = 0;
    tuck.set(tuckedTo());
  } else if (edge) {
    below = 0;
    if (!back) tuck.set(2);
  } else if (!back || below > 0.4) {
    scene = { kind: "come", at: performance.now() };
  } else {
    below = 0;
  }
  planStroll(true);
  stir(true);
}

/** It is to go: a wave, and out of sight. */
function go() {
  if (gone) return void Bridge.buddyGone();
  const under = scene?.kind === "peek" || scene?.kind === "up";
  halt();
  stopsShort();
  if (still()) {
    // No movement: it fades.
    canvas.style.transition = "opacity 0.22s";
    canvas.style.opacity = "0";
    window.setTimeout(() => canvas.style.opacity === "0" && leave(), 260);
    return;
  }
  // Under its window's edge already, it goes on down from where it is.
  scene = { kind: "go", at: performance.now() - (under ? 1000 * ducksFrom(below) : 0) };
  if (!under && tuck.value < 0.5) owl.wave();
  stir(true);
}

/** Something wants it while it looks about from under its window's edge: it comes up at once, from where it is. */
function comesUp() {
  if (scene?.kind === "peek") scene = { kind: "up", at: performance.now() - 1000 * hurriesFrom(below) };
}

/** Out of sight: nothing more to draw, and the window may go. */
function leave() {
  scene = null;
  gone = true;
  sleepsOn();
  below = 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  cut(performance.now());
  outline = null;
  void Bridge.buddyGone();
}

/** How long its coming takes, from out of sight or from a look about, and `t` seconds into it how far down it is and where its eyes go. */
function comingAt(coming: NonNullable<typeof scene>, t: number): [number, number, number] {
  if (coming.kind === "peek") return [peeks(coming.away), peeking(t, coming.away), peering(t, coming.away)];
  return coming.kind === "up" ? [HURRIES, hurrying(t), 0] : [COMES, rising(t), glancing(t)];
}

/** One step of whatever it is in the middle of. */
function act(now: number, dt: number) {
  if (thrown) fly(thrown, now);
  if (riddenAt > 0 && now - riddenAt > RIDE_MS) {
    riddenAt = 0;
    owl.pull(0, 0);
  }
  if (scene) {
    const t = Math.max(0, now - scene.at) / 1000;
    if (scene.kind !== "go") {
      const [whole, down, look] = comingAt(scene, t);
      if (t < whole) {
        below = down;
        owl.lookX = look;
      } else {
        scene = null;
        below = 0;
        owl.lookX = 0;
        owl.land(0.9);
      }
    } else if (edge ? tuck.value > 1.9 : t >= GOES) {
      leave();
      return;
    } else if (!edge) {
      below = ducking(t);
    }
  }
  const to = tuckedTo();
  // It slips behind the edge more gently than it jumps out from there.
  if (to !== tuck.target) tuck.configure(to < tuck.target ? 0.34 : 0.5, to < tuck.target ? 0.66 : 0.82);
  tuck.target = to;
  for (const spring of [tuck, zoom, footX, footY]) {
    if (spring.settled) spring.set(spring.target);
    else spring.step(dt);
  }
}

/** Something moves that has to be drawn at every frame. */
function moving(): boolean {
  return scene !== null || thrown !== null || riddenAt > 0 || ![tuck, zoom, footX, footY].every((spring) => spring.settled);
}

/** Where it came to stand when the user let go of it, past a side of the screen or in the open; `seat`: on a window, where it sits from now on. */
interface Dropped {
  edge: Settings["buddyEdge"];
  past: number;
  seat?: boolean;
}

/** When its user last got it onto a window (performance.now()): Rust may say so twice, for the hand and for the fall that followed. */
let seatedAt = -Infinity;
const SEATED_ONCE_MS = 4_000;

/** Its user has put it on a window, or thrown it onto one: it sits there from now on, and that is something to it. */
function seated() {
  const now = performance.now();
  if (now - seatedAt < SEATED_ONCE_MS) return;
  seatedAt = now;
  self.feel("seat");
}

/** Past a side of the screen it hides behind that. */
function dropped(at: Dropped | null) {
  if (!at) return;
  // Let go of a little above the edge, it falls onto it first: then it sits when it is down (`fly`).
  if (at.seat && !thrown) seated();
  const was = edge;
  edge = at.edge;
  // Rust has just moved the window back onto the screen: the drawing goes on from where it was.
  if (edge) tuck.set(tuckFor((at.past * ROOM.width) / BODY));
  else if (was) tuck.set(0);
  outUntil = -Infinity;
  stir(true);
}

// ── In the air, and on a window ─────────────────────────────────────────────

/** Thrown, or falling: since when, and how much of that has been drawn (ms). */
let thrown: { flight: Flight; at: number; drawn: number } | null = null;
/** Caught in the air, and still in the hand: the click that ends in is none. */
let caught = false;
/** When the window it sits on was last heard to move; 0: it stands still. */
let riddenAt = 0;
const RIDE_MS = 90;
/** Its window is gone from under it, and it knows. */
let aghast = false;

/** Off it goes. */
function flies(flight: Flight) {
  letGo(false);
  if (edge) tuck.set(0);
  edge = "";
  halfway(false);
  stroll = null;
  owl.walk = 0;
  riddenAt = 0;
  owl.pull(0, 0);
  thrown = { flight, at: performance.now(), drawn: 0 };
  // Thrown, or only let fall: by how hard it comes down, and whether it turns over on the way.
  const hard = Math.max(0, ...flight.hits.map(([, how]) => how));
  if (flight.turns === 0 && hard < 0.3) felt("drop", 0, 0.6 + hard);
  else felt("throw", 0, Math.min(2, 0.5 + hard + 0.4 * Math.abs(flight.turns)));
  stir(true);
}

function fly(way: NonNullable<typeof thrown>, now: number) {
  const { flight, drawn } = way;
  const ms = Math.max(0, now - way.at);
  owl.tumble = tumbling(flight, ms);
  for (const hard of landings(flight, drawn, ms)) owl.land(hard);
  way.drawn = ms;
  if (ms < flight.ms) return;
  if (flight.dizzy) felt("shake");
  thrown = null;
  if (flight.seat) seated();
  if (landings(flight, 0, flight.ms).some((hard) => hard >= 0.3)) word("throw");
}

/** Its flight is over, wherever it is. */
function stopsShort() {
  if (!thrown) return;
  thrown = null;
  owl.tumble = 0;
  void Bridge.buddyHalt();
}

/** The window it sits on goes along so fast, in its own widths and heights a second. */
function rides([x, y]: [number, number]) {
  riddenAt = performance.now();
  owl.pull(x, y);
  wake();
}

/** There is nothing under it any more: it looks down, and then it falls. */
function halfway(there: boolean) {
  if (there === aghast) return;
  aghast = there;
  owl.gape = there;
  owl.lookX = 0;
  owl.lookY = there ? -1 : 0;
  stir(true);
}

/** Chosen in its menu, or said to it: a nap (or the end of one), behind the edge, home, here, its trick, or a dance. The island needs its place: "aside". It hangs in the air: "fall". Something is to be seen on the screen: "show", and "back" from there. Somebody waits in a window nobody looks at: "knock", and off it once that is "answered". It is sent off for an agent: "errand". */
function told(what: string) {
  if (what === "trick" || what === "dance") {
    byHand = true;
    halt();
    islandMood = "idle";
    stir(true);
    // The same request, another answer: how it sets about it has to do with what it is about, and is not how it did the last time.
    const how = still() ? "now" : answers.to(what, { aim: about?.aim ?? null, mood: self.read().mood });
    let leads = 0;
    if (how === "yawn") {
      owl.yawn();
      leads = LEADS_IN_MS.yawn;
    } else if (how === "look") {
      looksTo(aimBody().lean.looks ?? "you");
      leads = LEADS_IN_MS.look;
    } else if ((how === "nod" || how === "shrug") && owl.act(how)) leads = LEADS_IN_MS[how];
    asked = { what: what === "trick" ? "own" : "dance", at: performance.now() + leads, glad: how === "glad" };
    // From behind the edge it comes out for it.
    outUntil = Math.max(outUntil, performance.now() + leads + 1_000);
    if (leads === 0) performs();
    return;
  }
  if (what === "nap") {
    napping = !napping && !asleep;
    if (napping) {
      // Told to: it rests, and whoever wants to know what it is about hears that.
      about?.napped();
      doze();
    } else {
      byHand = true;
      stir(true);
    }
    return;
  }
  // Not out of somebody's hand.
  if (carried || dragging || down) return;
  if (what === "errand") return post.runsOff();
  if (what === "fall") return void Bridge.buddyFall();
  const knocking = what === "knock" || what === "answered";
  if (what !== "edge" && what !== "home" && what !== "come" && what !== "aside" && what !== "show" && what !== "back" && !knocking) return;
  // It moves out of the island's way once it has come down.
  if (what === "aside" && thrown) return;
  halt();
  stopsShort();
  if (what !== "aside") {
    napping = false;
    away = what === "show";
  }
  void Bridge.buddyTravel(what === "come" ? "here" : what, prefersReducedMotion()).then((way) => {
    if (way) {
      stroll = { from: performance.now(), until: performance.now() + way.ms, flies: way.flies, side: way.flies ? 0 : way.side, errand: knocking };
      owl.gait = "walk";
    } else if (what === "come") {
      // It is there already: glad to be called, and not in the way it was glad the last time.
      const how = answers.to("come", { aim: about?.aim ?? null, mood: self.read().mood });
      if (how === "wave") owl.wave();
      else if (how === "cheer" || !owl.act("nod")) owl.triggerEmote("happy");
    }
    // Called to its user's side, it keeps them company.
    if (what === "come") about?.called();
    // The island's need of its place and something to show are nobody's hand on it.
    byHand = what === "come" || what === "home" || what === "edge";
    stir(true);
  });
}

/** A number it was asked for and has not begun: which, when it begins (performance.now()), and whether it is glad of it afterwards. */
let asked: { what: "own" | "dance"; at: number; glad: boolean } | null = null;
/** What it does first takes so long (ms). */
const LEADS_IN_MS = { yawn: 1_500, look: 800, nod: 1_100, shrug: 1_300 } as const;

/** Now it does what it was asked for. */
function performs() {
  const it = asked;
  asked = null;
  if (!it) return;
  const seconds = owl.perform(it.what);
  outUntil = Math.max(outUntil, performance.now() + 1000 * seconds);
  if (it.glad && seconds > 0) {
    window.setTimeout(() => {
      if (asleep || gone || moodNow() !== "idle" || owl.playing) return;
      owl.triggerEmote("happy");
      wake();
    }, 1000 * seconds + 150);
  }
}

// ── Somebody waits in the window it stands on ───────────────────────────────

/** It stands there, and a press on it brings that window up (knock.rs). */
let knocks = false;
/** It knocks once it has landed, and twice more without a sound (ms); from then on it only stands there. */
const KNOCKS_IN_MS = [450, 15_000, 50_000] as const;
let taps: number[] = [];

function atTheWindow(on: boolean) {
  for (const timer of taps) window.clearTimeout(timer);
  knocks = on;
  taps = on ? KNOCKS_IN_MS.map((ms, n) => window.setTimeout(() => taptap(n === 0), ms)) : [];
}

function taptap(aloud: boolean) {
  // Beside somebody's words, in a hand or under its bubble it keeps still.
  if (!knocks || gone || carried || dragging || talks || typing || still()) return;
  stir(true);
  owl.attend(0.2, -0.8, 1, 1.5);
  owl.knock();
  if (aloud) says("knock");
}

/** Pressed there: its window comes up, and nobody has to knock any more. Where there is none after all, its bubble opens. */
function opensTheWindow() {
  for (const timer of taps) window.clearTimeout(timer);
  taps = [];
  owl.triggerEmote("happy");
  byHand = true;
  stir(true);
  void Bridge.buddyKnocked().then((is) => { if (is === false) void Bridge.talkToggle(); });
}

// ── What it carries ────────────────────────────────────────────────────────

/** On its way for its user it goes on whatever the agents do, and has put down what it had in its hands for their work. */
function runsErrand(how: "walk" | "run", way: Parameters<typeof setsOut>[1]) {
  toWork = true;
  owl.setMood(moodNow());
  setsOut(how, way);
  if (stroll) stroll.errand = true;
}

/** The letter for its user, and the note it is sent off with (post.ts). */
const post = new Post(owl, {
  gone: () => gone,
  atLarge: () => !carried && !down && !thrown && !scene,
  mayComeOver: () => !stroll && !napping && maySetOut(performance.now(), true),
  stays: () => still() || roam === "still" || !!edge || carried || !!down,
  halt: () => { if (!thrown) void Bridge.buddyHalt(); },
  setsOut: runsErrand,
  ducks(seconds) {
    scene = { kind: "peek", at: performance.now(), away: seconds };
    wake();
  },
  showsItself() {
    outUntil = performance.now() + OUT_MS;
    window.setTimeout(wake, OUT_MS + 20);
  },
  wake,
  stir(hand) {
    byHand ||= hand;
    stir(hand);
  },
});

// ── On its own ──────────────────────────────────────────────────────────────

/** How far it may go, and when it next feels like it. */
let roam: Settings["buddyRoam"] = "still";
let strollAt = Infinity;
/** Its user has just chosen that it moves: what it does next is a walk, which nobody takes for anything else. */
let showsIt = false;
/** The stroll it is on: from when until when, whether by air, and on foot to which side (0: its feet stand). An `errand` is for somebody who waits, and goes on whatever else the island has to tell. */
let stroll: { from: number; until: number; flies: boolean; side: number; errand?: boolean } | null = null;
/** What it means to do next, and the side it looked to for it: it looks first, and then goes. */
let means: { how: string; side: number } | null = null;
let wentTo = 0;
/** The pointer is on the mascot; where it was last, from the mascot and (once it has been on it) on the screen, and when it last moved. */
let hovered = false;
let mouse: readonly [number, number] | null = null;
let onScreen: readonly [number, number] = [NaN, NaN];
let mouseMovedAt = -Infinity;
let lookedAt = -Infinity;
/** Somebody types: nothing hops about beside their words. */
let typing = false;
/** Its eyes are on the mouse. */
let follows = false;

/** How far it goes where it goes at all. */
const reach = (): Roam => (roam === "far" ? "far" : "near");

/** `first`: it has just come, or is up again; it sets out sooner. Where what it is about keeps it in its place, never. */
function planStroll(first = false) {
  strollAt = performance.now() + leisure.wait(reach(), hour(), first, aimBody().tilt);
}

/** A hand that has just stroked it is worth staying for, and one that has just thrown it is not worth a walk. In a game the kind hand is what it runs about for. */
const ROUGH = ["throw", "drop", "shake"] as const;
const KEEPS_IT = ["stroke", "tickle", "kind", "praise", ...ROUGH] as const;

/** The agents are at work, as the island says. */
const atWork = (mood: OwlMood): boolean => mood === "working" || mood === "thinking";

/**
 * Whether this is a moment to set out: not from under a hand, not beside somebody's words, and never where it is
 * to keep to its place. `forWork`: it goes to look on where the agents work, which is while they do.
 */
function maySetOut(now: number, forWork = false): boolean {
  if (edge || scene || thrown || knocks || owl.carries.door || owl.carries.up) return false;
  const near = hovered || (mouse !== null && Math.hypot(mouse[0], mouse[1]) < MOUSE_NEAR);
  const isHand = near && now - mouseMovedAt < MOUSE_LIES_MS;
  // The island may be asleep while somebody has just woken this one.
  const calm = moodNow() === "idle" || (forWork && atWork(moodNow()));
  if (roam === "still" || !calm || knits() || carried || down || isHand || typing || still() || owl.saying) return false;
  return self.temper.recalls(about?.aim === "play" ? ROUGH : KEEPS_IT) <= STAYS;
}

/** Rust has it on its way: this draws the feet, or the wings. */
function setsOut(how: string, way: { side: number; ms: number; flies: boolean; pace: number }) {
  // Away from under a mouse that lies there; not every page hears that this has left it.
  hovered = false;
  const side = way.flies ? 0 : way.side;
  stroll = { from: performance.now(), until: performance.now() + way.ms, flies: way.flies, side };
  // Its steps are those of the pace Rust takes it there at: for a few steps that is a walk, whatever it felt like.
  owl.gait = how in WAYS && WAYS[how as keyof typeof WAYS].speed === way.pace ? (how as keyof typeof WAYS) : "walk";
  wentTo = Math.sign(way.side);
  self.did(how);
  self.feel("walk", how === "run" ? 2 : 1);
  wake();
}

/** The side what it is about lies on, as far as this page knows: its user's pointer, or away from it. 0: nobody knows. */
function sideOf(to: Heads | Rests | null): number {
  if (mouse === null || Math.abs(mouse[0]) < 0.3) return 0;
  return to === "you" || to === "halfway" ? Math.sign(mouse[0]) : to === "away" ? -Math.sign(mouse[0]) : 0;
}

/** Out of a stroll where it is, and up from under its window's edge: grabbed, or something happened. */
function halt() {
  comesUp();
  if (!stroll) return;
  stroll = null;
  owl.walk = 0;
  arrives();
  void Bridge.buddyHalt();
}

/** On its way to where the agents work it has put its own work down; there, or stopped, it takes it up again. */
let toWork = false;
function arrives() {
  if (!toWork) return;
  toWork = false;
  owl.setMood(moodNow());
}

/**
 * Now and then an idle mascot sets out. Rust moves the window; this draws the feet, or the wings. Its feet go as
 * fast as the window does, which sets off and stops softly.
 */
function wander(now: number) {
  if (stroll) {
    if (now >= stroll.until) {
      if (stroll.flies) owl.land(1);
      stroll = null;
      owl.walk = 0;
      arrives();
    } else owl.walk = stroll.side * pace((now - stroll.from) / (stroll.until - stroll.from));
    return;
  }
  if (now < strollAt) return;
  // One of the small things it does between two tricks is let go of for it; a number it was asked for and an act of its own come first.
  if (owl.playing || asked !== null || about?.acts) return void (strollAt = now + AFTER_TRICK_MS);
  const meant = means;
  means = null;
  planStroll();
  if (!maySetOut(now)) return;
  // What it is about has a say in how it goes, and where it heads.
  const { tilt } = aimBody();
  if (meant === null && owl.minds) {
    // It wants to go somewhere: first it looks where to. Not the way it went the last time, more often than not.
    const how = showsIt ? "walk" : leisure.next(reach(), hour(), tilt);
    const side = sideOf(tilt.to) || (wentTo !== 0 && Math.random() < 0.7 ? -wentTo : Math.random() < 0.5 ? -1 : 1);
    means = { how, side };
    strollAt = now + LOOKS_FIRST_MS[0] + LOOKS_FIRST_MS[1] * Math.random();
    if (how === "peek") owl.attend(0, -0.9, 0.9, 0.6);
    else owl.attend(0.9 * side, -0.05, 0.9, 0.7);
    return;
  }
  const how = meant?.how ?? (showsIt ? "walk" : leisure.next(reach(), hour(), tilt));
  showsIt = false;
  void Bridge.buddyStroll(how, tilt.to ?? undefined).then((way) => {
    if (!way) return;
    if (carried || down || thrown || scene || moodNow() !== "idle") {
      if (!thrown) void Bridge.buddyHalt();
      return;
    }
    if (how !== "peek") return setsOut(how, way);
    // Away from under a mouse that lies there; not every page hears that this has left it.
    hovered = false;
    scene = { kind: "peek", at: performance.now(), away: AWAY_S[0] + AWAY_S[1] * Math.random() };
    self.did(how);
    self.feel("walk", 1);
    wake();
  });
}

/** What it shows now, or nothing any more. */
function showing(what: typeof shows) {
  shows = what;
  const [x, y, wing] = what ?? [0, 0, false];
  owl.points = wing ? [(x * ROOM.width) / BODY, (y * ROOM.width) / BODY] : null;
  owl.lookX = Math.tanh(2.5 * x);
  owl.lookY = Math.tanh(2.5 * y);
  occupy();
  stir(true);
}

/** Its eyes follow the mouse over the whole screen, while the mouse has something to do. */
function follow(now: number) {
  if (shows) return;
  // Talked with, it looks at the user.
  if (owl.voice !== null && !hovered && !aghast) owl.lookX = owl.lookY = 0;
  // Under the mouse it asks as well: whether somebody types. Its eyes go by what the page sees of the mouse then.
  if (!IS_TAURI || scene || thrown || aghast || owl.voice !== null || still() || now - lookedAt < LOOK_EVERY_MS) return;
  lookedAt = now;
  void Bridge.buddyCursor().then((at) => {
    typing = !!at?.[2];
    owl.hushed = typing;
    owl.quiet = !!at?.[3];
    if (!at || hovered || thrown || aghast) return;
    // On a stroll it is the mascot that moves.
    if (!stroll && isThere(mouse, [at[0], at[1]])) mouseMovedAt = performance.now();
    const was = mouse;
    mouse = [at[0], at[1]];
    const interested = performance.now() - mouseMovedAt < LOOK_FOR_MS;
    // Something begins to move beside it: an ear turns that way before its eyes do.
    if (interested && !follows && Math.hypot(at[0], at[1]) < HEARS) owl.notice(at[0]);
    follows = interested;
    // It has come near, and how fast: a hand it knows.
    const [far, wasFar] = [Math.hypot(at[0], at[1]), was ? Math.hypot(was[0], was[1]) : Infinity];
    if (!stroll && far < MOUSE_NEAR && wasFar >= MOUSE_NEAR) {
      felt("near", at[0], (wasFar - far) / (LOOK_EVERY_MS / 1000) > COMES_FAST ? 1 : 0.5);
    }
    // One that minds what goes on is told where the mouse is, and looks at it or not as it likes; the others look while it moves.
    const looks = interested || owl.minds;
    owl.lookX = looks ? Math.tanh(at[0] / 2.4) : 0;
    owl.lookY = looks ? Math.tanh(at[1] / 2.4) : 0;
    // Where its eyes rest between two looks: on its user's side, or where the agents work, by what it is about.
    if (aimBody().lean.looks === "work" && performance.now() - workAskedAt > WORK_EVERY_MS) void asksForWork();
    else regards();
  });
}

/** Wakes the mascot up: something happened. One told to nap sleeps through all but what is `loud`. `own`: it gets up by itself. */
function stir(loud = false, own = false) {
  const hand = byHand;
  byHand = false;
  if (napping && !loud) return;
  napping = false;
  lastStir = performance.now();
  // Somebody woke it who let it sleep for half an hour.
  if (asleep && loud && self.read().since > 30 * 60) word("woke");
  if (asleep) self.feel("wake");
  const slept = asleep;
  asleep = false;
  sleepsOn();
  wakesFromDream();
  comesUp();
  owl.setMood(moodNow());
  // Up again: with nothing to be about it makes up its mind, and one that a hand has woken has rested.
  if (slept && hand) about?.woken();
  else if (slept && (own || !calls(islandMood))) about?.gotUp();
  wake();
}

// ── A nap, and the end of one ───────────────────────────────────────────────

/** Asleep, it looks after a while whether somebody is there: the timer for that. */
let looks: number | null = null;
/** Where the mouse lay when it last looked. */
let lay: readonly [number, number] | null = null;
/** It has looked, and nobody was there. */
let alone = false;
/** Something it means to do as soon as it is free for it (`OwlEngine.act`), between these two moments. */
let wish: { act: string; from: number; until: number } | null = null;

const wishes = (act: string, in_ = 0) => {
  const now = performance.now();
  wish = { act, from: now + in_, until: now + in_ + 8_000 };
};

/** Nothing looks any more whether somebody is there: it is up, gone, or to sleep on. */
function sleepsOn() {
  if (looks != null) window.clearTimeout(looks);
  looks = null;
}

/** It has fallen asleep, or nobody was there: it looks (again) after `ms`. Not where it keeps to its place, and not one that was told to sleep. */
function looksIn(ms: number) {
  sleepsOn();
  if (roam !== "still" && !napping && !gone) looks = window.setTimeout(looksUp, ms);
}

/**
 * Whether somebody is there who would see it: the mouse has moved since it last looked, nobody types, and Rust
 * has nothing against it (a quiet hour, a call, a film: `buddy_stroll`). Paused or not to disturb it is told to
 * sleep, and sleeps.
 */
function looksUp() {
  looks = null;
  const how = roam;
  if (!asleep || napping || gone || document.hidden || how === "still" || still() || islandMood !== "idle") return;
  void Promise.all([Bridge.buddyCursor(), Bridge.buddyStroll("wake")]).then(([at, may]) => {
    if (!asleep || looks != null || gone) return;
    const now = at ? ([at[0], at[1]] as const) : null;
    const there = isThere(lay, now);
    lay = now ?? lay;
    if (there && may && !at?.[2] && !at?.[3]) return wakesUp(how);
    alone ||= !there;
    looksIn(leisure.again());
  });
}

/** A nap that nothing has ended is over: it yawns, stretches (or waves to somebody who is back), and is up for a while. */
function wakesUp(how: Roam) {
  const back = alone;
  stir(false, true);
  // Nobody has stirred it: it nods off again sooner than after a hand, and never later.
  lastStir = performance.now() - dozeMs() + Math.min(dozeMs(), leisure.up(how, aimBody().sleeps));
  owl.yawn();
  wishes(back ? "wave" : "stretch", 1_900);
  planStroll(true);
}

/** What is going on; while nothing is, its own thoughts. To show something it puts down its work, and so it does on its way to where the agents work. */
function moodNow(): OwlMood {
  const mood = islandMood === "sleeping" || ((shows || toWork) && !calls(islandMood)) ? "idle" : islandMood;
  return talks === "thinks" && (mood === "idle" || mood === "listening") ? "thinking" : mood;
}

/** Until then it nods to a new song (performance.now()). */
let danceUntil = 0;
/** Woken by a song, it looks round for so long before it sleeps on. */
const AFTER_SONG_MS = 8_000;

/** A new song: headphones on, for some bars. Out of its sleep too, but only for them; one told to nap sleeps through it. */
function dance() {
  if (napping || gone) return;
  const now = performance.now();
  danceUntil = now + DANCE_MS;
  owl.setMusic(true);
  lastStir = Math.max(lastStir, now + DANCE_MS + AFTER_SONG_MS - dozeMs());
  if (asleep) {
    asleep = false;
    sleepsOn();
    wakesFromDream();
    owl.setMood(moodNow());
  }
  wake();
}

/**
 * Nods off now: the loop draws it closing its eyes, then stops. (The margin
 * covers a frame whose time stamp is a little older than this call.)
 */
function doze() {
  if (asleep || carried || (inUse() && !napping)) return;
  lastStir = Math.min(lastStir, performance.now() - DOZE_MS - 1_000);
  wake();
}

function wake() {
  if (dozeTimer != null) {
    window.clearTimeout(dozeTimer);
    dozeTimer = null;
  }
  if (running) {
    // Asleep until the next drawing is due: something may want one sooner.
    if (due() >= pause) return;
    pause = due();
    hurry();
    return;
  }
  if (document.hidden || gone) return;
  running = true;
  pause = 0;
  // The first frame's time stamp may be older than now (an event handled in
  // that frame woke it): it takes one frame's step instead of a negative one.
  last = 0;
  requestAnimationFrame(frame);
}

/** How long the next drawing may wait: none while the window or the mascot travels, else as long as the mascot can. */
function due(): number {
  return carried || moving() ? 0 : owl.pause(body);
}

/** What it does with its own hands while it is calm, as the island tells it. */
let pastime: Pastime | null = null;
const knits = () => pastime !== null && pastime !== "umbrella";

/** While its bubble is open it keeps no umbrella over it: that is where the bubble hangs. And it needs its hands to show something. */
function occupy() {
  owl.setPastime(shows || (pastime === "umbrella" && talks) ? null : pastime);
}

function atHand(word: string | null) {
  pastime = ofWord(word);
  occupy();
  stir();
}

/** A video plays in Nobi's own window. */
let watches = false;
/** Somebody has it in use: its bubble is open or thinks, it is talked with, or they watch something with it. */
const inUse = () => !!talks || owl.voice !== null || watches || owl.carries.door || owl.carries.up;

/** Waiting requests, work, a hat on the needles and whoever uses it keep it awake; plain idling does not. */
function mayDoze(): boolean {
  if (knits() || inUse()) return false;
  return islandMood === "idle" || islandMood === "finished" || islandMood === "sleeping";
}

/**
 * A still mascot (reduced motion) stops its loop while awake: come back when it
 * is time to nod off, so it still falls asleep after two calm minutes. Once it
 * sleeps there is nothing to come back for.
 */
function scheduleDoze() {
  if (dozeTimer != null || asleep || !mayDoze() || carried) return;
  const left = dozeMs() - (performance.now() - lastStir);
  dozeTimer = window.setTimeout(() => {
    dozeTimer = null;
    wake();
  }, Math.max(0, left) + 50);
}

function frame(now: number) {
  if (gone) {
    running = false;
    return;
  }
  if (last && now - last < pause - 4) {
    requestAnimationFrame(frame);
    return;
  }
  const dt = last ? Math.min(Math.max(50, pause + 30), Math.max(0, now - last)) / 1000 : 1 / 60;
  last = now;
  if (danceUntil && now >= danceUntil) {
    danceUntil = 0;
    owl.setMusic(false);
  }
  // On its way it gets there first: asleep it would go on walking, on the spot. And it is up from under its window's edge.
  const under = scene?.kind === "peek" || scene?.kind === "up";
  if (!asleep && (napping || mayDoze()) && !carried && !stroll && !under && now - lastStir > dozeMs()) {
    asleep = true;
    self.feel("sleep");
    means = null;
    owl.setMood("sleeping");
    wish = asked = null;
    lay = mouse;
    alone = false;
    // Whatever it was in the middle of is over, and no sign waits for one that sleeps; now and then it dreams of its day.
    about?.interrupted();
    signWaits.drop();
    dreamsSoon();
    looksIn(leisure.nap(reach(), hour(), aimBody().sleeps));
  }

  if (!asleep) {
    // What it was asked for comes before whatever else is due.
    if (asked && now >= asked.at) performs();
    wander(now);
    follow(now);
    if (wish && now >= wish.from && (now > wish.until || owl.act(wish.act))) wish = null;
    about?.step();
    notes(now);
  }
  act(now, dt);
  if (gone) {
    running = false;
    return;
  }
  // A hand that keeps still has it: it stops flapping, and hangs there.
  const held = carried && !still() && !owl.stoops && now - carriedAt > HELD_MS;
  if (held && !owl.held) felt("hold");
  owl.held = held;
  // Until it hits something it flaps.
  const wings = (carried && !held && !owl.stoops) || stroll?.flies || (thrown && thrown.drawn < (thrown.flight.hits[0]?.[0] ?? 0));
  owl.flight += ((wings ? 1 : held ? 0.16 : 0) - owl.flight) * Math.min(1, dt * (held ? 4 : 10));
  if (owl.flight < 0.01) owl.flight = 0;
  // The engine takes no more than a twentieth of a second at once.
  for (let left = dt; left > 1e-6; left -= 0.05) owl.update(Math.min(left, 0.05));

  draw(now);
  pause = due();
  if ((owl.busy || moving()) && !document.hidden) hurry = nextFrame(frame, pause);
  else {
    running = false;
    fill(now, true);
    if (!document.hidden) scheduleDoze();
  }
}

/** Draws it as it is. */
function draw(now: number) {
  // Dragged to a display with another scale: that changes no CSS size and fires no resize.
  if (ratio !== ratioNow()) size();
  stand();
  body = (BODY * zoom.value) / 100;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // Whatever becomes of one picture, the next one comes.
  safely(canvas, () => paint(ctx, ratio));
  cut(now);
  fill(now);
}

/** The mascot where it stands, on a canvas with `fine` pixels to one of the page's. */
function paint(on: CanvasRenderingContext2D, fine: number) {
  on.setTransform(fine, 0, 0, fine, 0, 0);
  // Its feet on the floor, room above the head for badges.
  const height = body * (1 + OVERHANG_SHARE);
  on.translate((WIDE - body) / 2, FLOOR - height / 2 - (GROUND * body) / 100 + below * 1.42 * body);
  if (Math.abs(tuck.value) > 0.002) {
    const outwards = edge === "left" || (!edge && tuckedAt === "left") ? -1 : 1;
    const { out, lean } = behind(tuck.value);
    on.translate(outwards * out * body + body / 2, height);
    on.rotate(-outwards * lean);
    on.translate(-body / 2, -height);
  }
  owl.draw(on, body, height);
}

// ── What it is about ─────────────────────────────────────────────────────────

/** The agents were last at work then (performance.now()); for so long after that there is still work to look on at. */
let workedAt = -Infinity;
const WORKS_MS = 120_000;
/** On which side they work, as Rust last said: −1, 1, 0 where it sits on their window, null where nobody knows; and when it was last asked. */
let workSide: number | null = null;
let workAskedAt = -Infinity;
const WORK_EVERY_MS = 45_000;
/** It has flown to the window they work in, and sits there. */
let sitsAtWork = false;
/** A hand, or its user's word, is what stirs it just now. */
let byHand = false;

/** Whether something of its own may be shown at all: never while something waits for its user, asleep, or while its user wants quiet. */
const maySign = () => !asleep && !gone && !calls(islandMood) && !owl.quiet;
/**
 * Whether there is room over its head: its bubble, and a word it says to a hand, stand exactly there, and a word
 * it has asked for is about to; in a hand, in the air and behind an edge there is none.
 */
const signRoom = () => !talks && !wordComes() && !shows && !scene && !thrown && !carried && tuck.value < 0.3;
/** The sign that waits for that room (about.ts), and the timer that looks whether there is some. */
const signWaits = new Signs();
let signLooks: number | null = null;
const SIGN_LOOKS_MS = 120;

/** A sign of what it has in mind, over its head for a moment: once there is room for it, and never over what it says. */
function signs(sign: Sign) {
  if (!maySign()) return;
  signWaits.ask(sign, performance.now());
  signLooks ??= window.setInterval(signRises, SIGN_LOOKS_MS);
}

/** Looks whether the sign that waits may rise; while none waits, nobody looks. */
function signRises() {
  if (!maySign()) signWaits.drop();
  const sign = signWaits.step(performance.now(), !signRoom());
  if (sign !== null && owl.sign(sign)) wake();
  if (signWaits.on || signLooks === null) return;
  window.clearInterval(signLooks);
  signLooks = null;
}

/** It turns its eyes to its user, away from them, or to where the agents work. */
function looksTo(where: Rests) {
  if (where === "work") {
    return void asksForWork().then(() => {
      if (workSide === null || asleep) return;
      owl.attend(0.9 * workSide, workSide === 0 ? -0.6 : 0.2, 1, 0.9);
      wake();
    });
  }
  const side = sideOf(where);
  owl.attend(0.85 * side, side === 0 ? 0.15 : mouse ? 0.6 * Math.tanh(mouse[1] / 2.4) : 0, 1, 0.9);
}

/** Asks Rust on which side the agents work. */
async function asksForWork(): Promise<void> {
  workAskedAt = performance.now();
  const way = await Bridge.buddyStroll("look", "work");
  workSide = way ? Math.sign(way.side) : sitsAtWork ? 0 : null;
  regards();
}

/** Where its eyes rest from now on, by what it is about. */
function regards() {
  const { looks } = aimBody().lean;
  const pointer = mouse === null || hovered ? null : ([Math.tanh(mouse[0] / 2.4), Math.tanh(mouse[1] / 2.4)] as const);
  owl.regard = regardOf(looks, pointer, workSide, owl.regard);
}

/** It sets out for where what it is about has it go: like any stroll, when this is a moment for one. */
function goes(to: Heads, then: (went: boolean) => void) {
  const work = to === "work";
  if (stroll || !maySetOut(performance.now(), work)) return then(false);
  // Not down under its window's edge for it: on foot, in one of its ways, and not the one it went in last.
  const how = leisure.next(reach(), hour(), { wait: 1, outings: { ...aimBody().tilt.outings, peek: 0 }, to });
  void Bridge.buddyStroll(how, to).then((way) => {
    if (!way) return then(false);
    if (carried || down || thrown || scene || !(moodNow() === "idle" || (work && atWork(moodNow())))) {
      if (!thrown) void Bridge.buddyHalt();
      return then(false);
    }
    sitsAtWork = work && way.flies;
    // Whatever it had in its hands for the agents' work is put down for the way.
    toWork = work;
    if (work) owl.setMood(moodNow());
    setsOut(how, way);
    then(true);
  });
}

/** What the page knows and can do for what the mascot is about (about.ts). */
const world: World = {
  now: () => performance.now(),
  // Idle; and one that is about the agents' work may set out for it while they are at it.
  free: () =>
    !asleep && !gone && !napping && (moodNow() === "idle" || (about?.aim === "watch" && atWork(moodNow()))) && !talks && !carried && !down && !dragging &&
    !thrown && !scene && !stroll && !typing && !owl.quiet && !owl.saying && !shows && asked === null && tuck.value < 0.3,
  awake: () => !asleep && !gone,
  busy: () => stroll !== null || owl.playing || owl.doing !== null,
  rules: () => roam !== "still" && !still() && !napping,
  sees: () => {
    const now = new Date();
    // Behind an edge, and where it keeps still, it goes nowhere: what it may be about is what its eyes can do.
    const far = edge || still() ? "still" : roam;
    const works = worksSince !== null || performance.now() - workedAt < WORKS_MS;
    return {
      now: now.getTime(), hour: now.getHours() + now.getMinutes() / 60, day: dayOf((theme ?? "owl") as MascotTheme), reading: self.read(), works,
      roam: far, last: link.past(), self: link.self(),
    };
  },
  wears(body, aim) {
    owl.leans(aim === null ? null : body.lean);
    isAbout(aim);
    if (aim !== "watch") [workSide, sitsAtWork] = [null, false];
    regards();
    // Where it stays for it, nothing is due any more; where it may go again, something is. What was due stays due.
    if (body.tilt.wait === Infinity) [strollAt, means] = [Infinity, null];
    else if (strollAt === Infinity) planStroll(true);
    wake();
  },
  look: looksTo,
  act: (name) => {
    const begun = owl.act(name);
    if (begun) wake();
    return begun;
  },
  cheer: () => owl.triggerEmote("happy"),
  go: goes,
  sign: signs,
};

/** What it has with it (day.ts): the day in its satchel, unless its user wants none of that, the hourglass and the door. */
let bears = true;
let today: Day | null = null;
const dayOnIt = new DayOnIt(owl.carries, {
  now: () => Date.now(),
  free: () => !asleep && !gone && !napping && !talks && !carried && !down && !stroll && !thrown && !scene && !typing && !owl.saying && asked === null && moodNow() === "idle",
  act: (name) => {
    const begun = owl.act(name);
    if (begun) wake();
    return begun;
  },
  draw: wake,
  wakes: () => {
    if (gone || napping) return;
    outUntil = Math.max(outUntil, performance.now() + OUT_MS);
    stir(true);
  },
  later: (then, ms) => {
    const timer = window.setTimeout(then, ms);
    return () => window.clearTimeout(timer);
  },
  chance: Math.random,
});

/** When somebody last pressed that door: a second press right behind it is none on the mascot. */
let wentInAt = -Infinity;
/** Whether the pointer is on the door it holds open. */
function onDoor(e: MouseEvent): boolean {
  if (!owl.carries.door || tuck.value > 0.5) return false;
  const box = canvas.getBoundingClientRect();
  const [x, y] = [(100 * (e.clientX - box.left - WIDE / 2)) / body, (100 * (e.clientY - box.top - FLOOR)) / body + GROUND];
  return x > DOOR.left - 3 && x < DOOR.right + 3 && y > DOOR.top - 3 && y < DOOR.floor + 2;
}

// ── It dreams of its day ─────────────────────────────────────────────────────

const DREAMS = "nobi.dreams";
/** What has happened to it today, as far as its dreams go (dreams.ts). */
let days: Days = fresh(Date.now());
/** What it is about, and since when (ms since 1970): what it was about for long leaves its sign. */
let holds: { aim: Aim; from: number } | null = null;
/** What it dreamt of last; the timer of the dream to come; and how often it dreams as it falls asleep, where it has something to dream of. */
let dreamt: Sign | null = null;
let dreamIn: number | null = null;
const DREAMS_OFTEN = 0.7;
/** So long after it has nodded off (ms: at least, and up to so much more): its eyes are shut by then. */
const DREAMS_IN_MS = [2_600, 1_400] as const;
/** It takes in what has happened to it so often (ms); and so much of its sign something that came true leaves in its day. */
const NOTES_EVERY_MS = 5_000;
const JOY_LEAVES = 2;
let notedAt = -Infinity;

function keepDays(next: Days) {
  if (next === days) return;
  const changed = next.day !== days.day || next.at !== days.at || next.seen.some((much, i) => much !== days.seen[i]);
  days = next;
  if (!changed) return;
  try {
    localStorage.setItem(DREAMS, JSON.stringify(days));
  } catch {
    // Full, or forbidden: then it dreams of what has happened since this window came.
  }
}

/** What an earlier run of today left. */
function recallDays() {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(DREAMS) ?? "null");
    if (isDays(kept)) days = kept;
  } catch {
    // Nothing that can be read: a day with nothing in it yet.
  }
}

/** What its temper has kept since the last look goes into its day. */
function notes(now: number) {
  if (now - notedAt < NOTES_EVERY_MS) return;
  notedAt = now;
  keepDays(remembers(days, self.temper.state.felt, Date.now()));
}

/** It is about something else now: what it was about goes into its day. */
function isAbout(aim: Aim | null) {
  const now = Date.now();
  if (holds !== null && holds.aim !== aim) keepDays(was(days, holds.aim, (now - holds.from) / 60_000, now));
  if (holds?.aim !== aim) holds = aim === null ? null : { aim, from: now };
}

/** Nothing rises over one that Nobi has put to sleep (paused, or not to disturb: the island says so), nor in a quiet hour or a call. */
const mayDream = () => asleep && !gone && !document.hidden && !talks && !owl.quiet && islandMood !== "sleeping";

/** It has nodded off: now and then it dreams of its day, a moment later. */
function dreamsSoon() {
  wakesFromDream();
  notedAt = -Infinity;
  notes(performance.now());
  if (!mayDream() || Math.random() >= DREAMS_OFTEN) return;
  dreamIn = window.setTimeout(() => {
    dreamIn = null;
    if (!mayDream()) return;
    const now = Date.now();
    // What it is about counts as far as it has come with it.
    const day = holds === null ? days : was(days, holds.aim, (now - holds.from) / 60_000, now);
    const sign = dreamOf(day, now, Math.random, dreamt);
    if (sign === null || !owl.dream(sign)) return;
    dreamt = sign;
    wake();
  }, DREAMS_IN_MS[0] + DREAMS_IN_MS[1] * Math.random());
}

/** No dream is to come any more: it is up. */
function wakesFromDream() {
  if (dreamIn != null) window.clearTimeout(dreamIn);
  dreamIn = null;
}

// ── Pointer: look, poke, drag, open ─────────────────────────────────────────

let down: { x: number; y: number } | null = null;
/** The press became a drag: the click it ends in is no poke. And so did the press before it: the two are no double click. */
let dragged = false;
let draggedBefore = false;
/**
 * The system moves the window for the user. It takes the pointer for that, and
 * may tell the page right at the start that the button went up: so the drag is
 * over once the page sees the pointer again after a move, or nothing has moved
 * for RELEASE_MS.
 */
let dragging = false;
let moved = false;
let rest: number | null = null;
/** Rust says when it is over (`Bridge.buddyLift`). */
let hears = false;
/**
 * Rust carries the window itself (`BootInfo.carries`), and the page goes on hearing of the mouse. That is ahead of the
 * window at times, and still the mascot's: `held` is the pointer that has it.
 */
let holdsOn = false;
let held: number | null = null;
const stroke = new Stroke();

/**
 * A hand on it, or near it: every touch goes through here. `what` it was (a stroke, a tickle, a poke, lifted, held,
 * put down, dropped, thrown, caught, shaken, or only come near), `at` where across it (−1 to 1), and `much` how
 * strongly, 0 to 2; 0 says that the hand goes on with what it began. The engine makes of it what it will, and remembers.
 */
function felt(what: Touch, at = 0, much = 1): void {
  owl.touch(what, at, much);
  if (much && SAYS_TO.has(what)) word(what);
}

/** What it has two or three words for. Of a throw it speaks once it is down (`fly`). */
const SAYS_TO: ReadonlySet<string> = new Set(["stroke", "tickle", "poke", "lift", "setdown", "catch", "shake"]);
/** A hand is felt first, and spoken to then; and one that goes on is spoken to once. How often at most says chat.rs. */
const WORD_MS = 450;
const WORDS_MS = 5_000;
let spokeAt = -Infinity;
/** It has asked for a word and not heard that it keeps it to itself: for so long (ms) one may come up over its head yet. */
let wordAt = -Infinity;
const WORD_COMES_MS = 2_500;
const wordComes = () => performance.now() - wordAt < WORD_COMES_MS;
/** Two or three words beside it, without a bubble (src/talk/, "thought"). Not into its talk, and not while somebody waits for the user. */
function word(what: string): void {
  if (talks || owl.stoops || calls(islandMood) || performance.now() - spokeAt < WORDS_MS) return;
  spokeAt = wordAt = performance.now();
  // What it kept to itself doesn't stand in the way of the next.
  window.setTimeout(() => void Bridge.chatThought(what).then((said) => { if (said === false) spokeAt = wordAt = -Infinity; }), WORD_MS);
}
/** When a hand last stroked or tickled it (performance.now()). */
let strokedAt = -Infinity;
/** When the hand that carries it last moved. */
let carriedAt = 0;

/** What a click does (`Settings.buddyClick`). */
let click: Settings["buddyClick"] = "talk";
/** Its bubble (src/talk/): not there, there, or waiting for an answer in it. */
let talks: "" | "open" | "thinks" = "";

/** It is quiet round the user as its bubble opens: it talks without a sound (talk.rs). */
let mum = false;

/** Its voice, and then the sound of this page rests again. */
function says(cue: SoundName) {
  Sound.play(cue);
  if (Sound.enabled) Sound.idle(Sound.length(cue));
}

/** Ends the drag when nothing moves for a while. */
function untilRest() {
  if (rest != null) window.clearTimeout(rest);
  rest = window.setTimeout(dragOver, RELEASE_MS);
}

function dragOver() {
  if (hears) return;
  if (letGo()) void Bridge.buddyDropped().then(dropped);
}

/** The hand is off it, however that became known, and it `lands`. Whether it had been moved. */
function letGo(lands = true): boolean {
  if (rest != null) window.clearTimeout(rest);
  rest = null;
  down = null;
  if (held !== null && canvas.hasPointerCapture(held)) canvas.releasePointerCapture(held);
  held = null;
  if (carried) landed(lands ? 1.2 : 0);
  const was = moved;
  dragging = moved = hears = false;
  return was;
}

const trail = new Trail();
let upAt = 0;

/** Rust carries it, and the button is up. A quick throw is over before Rust has begun to look, and the system doesn't always say so (hold.rs). */
function isUp() {
  if (holdsOn && dragging) void Bridge.buddyLetGo(trail.speed(upAt));
}
// Whatever else has taken the mouse: that is an end, too.
canvas.addEventListener("lostpointercapture", isUp);

/** The pointer is in the window, but beside the mascot: it is there for something else. */
const isBeside = (e: MouseEvent) => !down && !carried && solid.isBeside(e.clientX, e.clientY);
// First of all listeners: a press beside it that still came here is nobody's.
for (const kind of ["pointerdown", "mousedown", "click", "dblclick", "contextmenu"] as const) {
  canvas.addEventListener(kind, (e) => { if (isBeside(e)) e.stopImmediatePropagation(); }, true);
}

canvas.addEventListener("pointermove", (e) => {
  if (isBeside(e)) {
    if (hovered) lookAway();
    return pointerIsBeside();
  }
  if (!hovered) {
    owl.blink();
    if (click === "talk") void Bridge.talkSoon();
  }
  hovered = true;
  // Its window may have moved, and not the mouse.
  if (e.screenX !== onScreen[0] || e.screenY !== onScreen[1]) mouseMovedAt = performance.now();
  onScreen = [e.screenX, e.screenY];
  canvas.classList.toggle("on-door", onDoor(e));
  const box = canvas.getBoundingClientRect();
  const cx = box.left + WIDE / 2;
  const cy = box.top + FLOOR - body * 0.4;
  if (!shows) {
    owl.lookX = Math.tanh((e.clientX - cx) / 50);
    owl.lookY = -Math.tanh((e.clientY - cy) / 50);
  }
  // Across it, from one side to the other.
  const across = Math.max(-1, Math.min(1, (e.clientX - cx) / (body / 2)));
  if (down || carried) stroke.leave();
  else if (stroke.move(e.clientX, body, performance.now(), islandMood)) {
    // A finger that tickles is laughed at. A hand that strokes pleases it: with hearts the first time, and now and then.
    if (stroke.quick) felt("tickle", across);
    else {
      const first = performance.now() - strokedAt > 6_000;
      felt("stroke", across);
      if (first || Math.random() < 0.3) {
        owl.triggerEmote("love");
        says("hoot");
      }
    }
    strokedAt = performance.now();
  } else if (performance.now() - strokedAt < 2_500 && performance.now() - stroke.turnedAt < 400) {
    // The hand goes on: so does what it makes of it.
    felt(stroke.quick ? "tickle" : "stroke", across, 0);
    strokedAt = performance.now();
  }
  if (down) trail.moved((upAt = e.timeStamp), e.screenX, e.screenY);
  // The page sees the pointer again with no button: a drag ended.
  if ((e.buttons & 1) === 0) {
    isUp();
    if (moved) dragOver();
  }
  byHand = true;
  if (down && !dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_SLOP) {
    dragged = true;
    dragging = true;
    hears = true;
    // Where in its window the mouse has hold of it. With a finger or a pen the system carries it (hold.rs).
    const grip = e.pointerType === "mouse" ? ([down.x / window.innerWidth, down.y / window.innerHeight] as const) : null;
    void Bridge.buddyLift(prefersReducedMotion(), grip).then((will) => {
      // Up already, before Rust had begun to look. Else its wings are out from now on, and don't wait for the first word of
      // its window's: there are window managers that say where they took it only once they have let go of it.
      if (!down) isUp();
      else if (will && grip && dragging) carriedAlong();
      if (will || !hears) return;
      hears = false;
      untilRest();
    });
  }
  stir();
});

/** The eyes come back to the front without waking a sleeping mascot. */
function lookAway() {
  hovered = false;
  stroke.leave();
  if (!shows) owl.lookX = owl.lookY = 0;
  wake();
}
canvas.addEventListener("pointerleave", lookAway);

function press(e: MouseEvent) {
  if (e.button !== 0) return;
  caught = thrown !== null;
  halt();
  // A second press: whatever became of the word that the last one is over, it is.
  if (hears) letGo();
  else dragOver();
  down = { x: e.clientX, y: e.clientY };
  trail.pressed(e.timeStamp, e.screenX, e.screenY);
  draggedBefore = dragged;
  dragged = false;
  if (caught) {
    stopsShort();
    felt("catch");
    // Caught again, it is not glad in the way it was the last time.
    const how = answers.to("catch", { aim: about?.aim ?? null, mood: self.read().mood });
    owl.triggerEmote(how === "love" ? "love" : how === "phew" ? "surprised" : "happy");
  }
  // Whatever it was told before, a hand on it wakes it.
  byHand = true;
  stir(true);
}
canvas.addEventListener("pointerdown", (e) => {
  press(e);
  // From here on, and not only once it is a drag: a quick hand is out of this small window with its first move, and
  // none of what came after was the mascot's.
  if (holdsOn && down && e.pointerType === "mouse") canvas.setPointerCapture((held = e.pointerId));
});
// After a drag WebKitGTK never saw the button go up (the window manager had the
// pointer): it takes the next press for a second button and tells only the mouse
// of it, so every other drag did nothing.
canvas.addEventListener("mousedown", (e) => {
  if (!down) press(e);
});

canvas.addEventListener("pointerup", (e) => {
  down = null;
  trail.moved((upAt = e.timeStamp), e.screenX, e.screenY);
  isUp();
  if (moved) dragOver();
  if (caught && !dragged && e.button === 0) void Bridge.buddyFall();
  byHand = true;
  stir();
});

canvas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  // Not out of a hand that carries it.
  if (dragging) return;
  halt();
  void Bridge.buddyMenu(prefersReducedMotion());
});

// A click that was not a drag opens its bubble at once; a double click takes that back and
// opens the island. Where the user would rather have it so, a click only pokes it: that waits
// a moment, and a second click cancels it.
let pokeTimer: number | null = null;
/** When the last poke played (performance.now()), to take its frown back. */
let pokedAt = -Infinity;
function cancelPoke() {
  if (pokeTimer == null) return;
  window.clearTimeout(pokeTimer);
  pokeTimer = null;
}
canvas.addEventListener("click", (e) => {
  if (dragged || caught || e.button !== 0) return;
  cancelPoke();
  // The second (or third) press of a double click; after a drag it is a first one.
  if (e.detail > 1 && !draggedBefore) return;
  if (knocks) return opensTheWindow();
  if (onDoor(e)) {
    wentInAt = performance.now();
    dayOnIt.through();
    void Bridge.buddyDoor();
    return;
  }
  if (post.has) return post.givesIt();
  if (click === "talk") {
    // Behind the edge it comes out to hear.
    outUntil = performance.now() + OUT_MS;
    window.setTimeout(wake, OUT_MS + 20);
    byHand = true;
    stir(true);
    void Bridge.talkToggle();
    return;
  }
  pokeTimer = window.setTimeout(() => {
    pokeTimer = null;
    pokedAt = performance.now();
    // Poked behind the edge, it comes out to see who it was.
    outUntil = pokedAt + OUT_MS;
    window.setTimeout(wake, OUT_MS + 20);
    felt("poke");
    says("poke");
    byHand = true;
    stir(true);
  }, POKE_DELAY_MS);
});

// Ctrl (⌘ on a Mac) + wheel resizes the mascot, ten percent a notch.
let wheelAt = 0;
canvas.addEventListener("wheel", (e) => {
  // The page has the pointer: no drag is going on, unless Rust is still to say that it is over.
  if (moved) dragOver();
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  if (dragging) return;
  // Only an up or down scroll resizes: a sideways one (a tilt wheel, a
  // trackpad swipe) has no direction to read, and doesn't hold off the next.
  if (e.deltaY === 0 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  const now = performance.now();
  if (now - wheelAt < 90) return;
  wheelAt = now;
  void Bridge.buddyResizeBy(e.deltaY < 0 ? 10 : -10);
}, { passive: false });

// A double click opens the island — on the waiting card, if there is one — and
// the mascot waves to say so. A double click slower than the poke's wait (a
// system set to a long double-click time) let the first press poke already:
// its frown gives way to a smile.
canvas.addEventListener("dblclick", () => {
  if (draggedBefore || dragged || caught || performance.now() - wentInAt < 1_000) return;
  cancelPoke();
  if (performance.now() - pokedAt < POKE_REGRET_MS) {
    pokedAt = -Infinity;
    owl.triggerEmote("happy");
  }
  // It says so with a wave; the next time with a nod, or a hop.
  const how = answers.to("hello", { aim: about?.aim ?? null, mood: self.read().mood });
  if (how === "hop") owl.triggerEmote("happy");
  else if (how === "wave" || !owl.act("nod")) owl.wave();
  byHand = true;
  stir();
  if (click === "talk") void Bridge.talkClose();
  void Bridge.buddyOpenIsland();
});

/**
 * The window moves while it is carried. Where nobody says when that is over, it
 * lands when the moves stop. The button may still be down (a hand resting
 * mid-drag): moves within RELEASE_MS lift it again.
 */
function carriedAlong() {
  carriedAt = performance.now();
  if (!carried) {
    stoops(false);
    carried = true;
    canvas.classList.add("dragging");
    means = null;
    felt("lift");
  }
  dragging = true;
  moved = true;
  stir(true);
  if (hears) return;
  untilRest();
  if (landing != null) window.clearTimeout(landing);
  landing = window.setTimeout(landed, LANDING_MS, 1.2);
}

/** Held still over something it is bent down to that (stoop.rs), and for so long after it was let go of there (ms): its bubble is up by then. */
const PORES_MS = 2_400;
let pores: number | null = null;
function stoops(on: boolean) {
  if (pores != null) window.clearTimeout(pores);
  pores = null;
  if (on === owl.stoops) return;
  owl.stoops = on;
  wake();
}

function landed(hard: number) {
  if (landing != null) window.clearTimeout(landing);
  landing = null;
  const was = carried;
  carried = false;
  canvas.classList.remove("dragging");
  owl.land(hard);
  // Put down, or let fall: by how fast the hand was as it let go. Thrown, it hears of that by itself (`flies`).
  if (was && hard > 0) {
    const [vx, vy] = trail.speed(upAt);
    const fast = Math.hypot(vx, vy);
    felt(fast < GENTLE ? "setdown" : "drop", 0, fast < GENTLE ? 1 : Math.min(2, fast / 900));
  }
  stir();
}

// ── Wiring ──────────────────────────────────────────────────────────────────

/** The theme last applied, to tell a new look from any other save. */
let theme: string | null = null;
const wardrobe = new Wardrobe((outfit, yarn, also) => {
  owl.setOutfit(outfit, yarn);
  owl.setGarment(also);
  wake();
});

/**
 * Settings are saved for many reasons (a rule, quiet hours, a tray toggle): only
 * a new theme and other clothes are drawn, in the pose it is in, and a new place behind an edge.
 * Anything else draws nothing, so a sleeping or paused mascot sleeps on.
 */
function applySettings(s: Settings) {
  const isFirst = theme === null;
  const newLook = s.mascotTheme !== theme;
  theme = s.mascotTheme;
  inTheRound(s.mascotShape !== "flat");
  owl.setSkin(s.mascotTheme as MascotTheme);
  wardrobe.choose(s.mascotOutfit, s.knitted, s.mascotGarment);
  click = s.buddyClick;
  if (bears !== s.buddySatchel) {
    bears = s.buddySatchel;
    dayOnIt.hears(bears ? today : null);
  }
  // Poked, it answers in the voice it has on the island. All other news is the island's to tell.
  Sound.setEnabled(s.soundEnabled);
  Sound.setVolume(s.soundVolume);
  Sound.setMuted(s.mutedSounds);
  Sound.setVoice(s.mascotVoice ? (s.mascotTheme as MascotTheme) : null);
  if (s.buddyRoam !== roam || s.buddyMotion !== motion) {
    const livelier = BUDDY_ROAM.indexOf(s.buddyRoam) > BUDDY_ROAM.indexOf(roam) || (s.buddyMotion === "on" && still());
    roam = s.buddyRoam;
    motion = s.buddyMotion;
    owl.reducedMotion = motion === "on" ? false : null;
    planStroll(isFirst);
    if (livelier && !isFirst) {
      strollAt = performance.now() + SHOWS_IT_MS;
      showsIt = true;
      stir(true);
    } else wake();
  }
  // How often, once it moves at all.
  owl.setRests(RESTS[livelyOf(s, false)]);
  if (s.buddyEdge !== edge) {
    if (edge) tuckedAt = edge;
    edge = s.buddyEdge;
    if (gone) tuck.set(edge ? 2 : 0);
    wake();
  }
  if (newLook) wake();
}

/** The side it was behind last, while it still comes out from there. */
let tuckedAt: Settings["buddyEdge"] = "";

let settle: number | null = null;

/** Since when the agents have been at work without a calm moment between; null: they are not. */
let worksSince: number | null = null;

/** It is calm again. After a long spell of work it stretches. */
function rested() {
  const since = worksSince;
  worksSince = null;
  if (since !== null) workedAt = performance.now();
  if (since !== null && performance.now() - since > LONG_WORK_MS) wishes("stretch", 900);
}

/** The island's mood (`buddy-mood`). */
function islandSays(mood: OwlMood) {
  // One on its way to where the agents work goes on while they do, and so does one that is out for somebody who waits.
  if (mood !== islandMood && !(toWork && atWork(mood)) && !stroll?.errand) {
    halt();
    planStroll();
  }
  islandMood = mood;
  // What waits for its user, and what went wrong, comes before anything it is about: no act, and no sign that waited.
  if (calls(mood)) {
    about?.interrupted();
    signWaits.drop();
  }
  if (mood === "working" || mood === "thinking") {
    // The agents set to work: with nothing to be about, it makes up its mind.
    if (worksSince === null) about?.works();
    worksSince ??= performance.now();
  } else if (mood === "idle" || mood === "sleeping") rested();
  // The island lets "finished" and "error" fade after a few seconds; so do we,
  // even if the island itself has folded away and stopped looking.
  if (settle != null) window.clearTimeout(settle);
  settle =
    mood === "finished" || mood === "error"
      ? window.setTimeout(() => {
          settle = null;
          islandMood = "idle";
          rested();
          stir();
        }, 6500)
      : null;
  // The island nodding off — or Nobi paused — is no news to wake up for: the
  // mascot nods off with it and stops drawing.
  if (mood === "sleeping") doze();
  else stir(calls(mood));
}

async function main() {
  // No webview context menu or reload keys in the app window.
  if (IS_TAURI) {
    guardWebview();
    // The system's text size enlarges a page; the mascot has a size of its own.
    tellScale();
  }
  canvas.style.width = `${WIDE}px`;
  canvas.style.height = `${TALL}px`;
  size();
  footX.set(window.innerWidth / 2);
  footY.set(window.innerHeight * (1 - GROUND_GAP / ROOM.height));
  stand();
  window.addEventListener("resize", lookAround);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) stir();
  });
  // A display with another scale while it sits still or sleeps: redrawn sharp
  // in the pose it is in (wake, not stir, leaves the mood alone).
  watchScale(() => {
    size();
    wake();
  });
  // Switched while it stands there: what stood still goes on, or comes to rest.
  onReducedMotion(wake);

  recallDays();
  about = new About(link, world);
  about.cameUp();
  // Something came true (aim-link.ts): it is glad, its sign stands over its head, and it does what it likes best.
  // Asleep, or with something else to mind, it shows nothing; it is part of its day all the same, and it may dream of it.
  link.onJoy = (sign) => {
    keepDays(saw(days, sign, JOY_LEAVES, Date.now()));
    if (!maySign()) return;
    signs(sign);
    owl.triggerEmote("happy");
    const { favourite } = link.self();
    if (favourite !== null) wishes(favourite, 1_400);
    wake();
  };

  const boot = await Bridge.boot();
  if (boot) {
    holdsOn = boot.carries;
    zoom.set(boot.settings.buddySize);
    applySettings(boot.settings);
  }
  await onEvent<Settings>("settings-changed", applySettings);
  await onEvent<OwlMood>("buddy-mood", islandSays);
  // It is talked with: so loud are the user and its own voice, until that is over (null).
  await onEvent<[number, number] | null>("buddy-loud", (level) => {
    [owl.loud, owl.voice] = level ?? [0, null];
    wake();
  });
  await onEvent<boolean>("buddy-cut", (on) => {
    cuts = on;
    // A window that is cut to what is drawn shows a faint pixel as a black one.
    owl.shadow = on ? 0 : 1;
    outline = null;
    wake();
  });
  await onEvent<null>("buddy-come", come);
  await onEvent<null>("buddy-go", go);
  await onEvent<string>("buddy-do", told);
  await onEvent<typeof shows>("buddy-shows", showing);
  await onEvent<boolean>("buddy-knock", atTheWindow);
  await onEvent<string | null>("buddy-letter", (seal) => post.hasLetter(seal));
  await onEvent<Dropped>("buddy-dropped", (at) => {
    letGo();
    dropped(at);
    if (owl.stoops) pores = window.setTimeout(stoops, PORES_MS, false);
  });
  await onEvent<boolean>("buddy-stoops", stoops);
  await onEvent<Day>("buddy-day", (day) => {
    today = day;
    dayOnIt.hears(bears ? day : null);
  });
  await onEvent<Timer[]>("timers-changed", (all) => dayOnIt.timers(all));
  await onEvent<Timer>("timer-rings", () => dayOnIt.rings());
  await onEvent<null>("timer-heard", () => dayOnIt.heard());
  dayOnIt.timers((await Bridge.timers()) ?? []);
  await onEvent<Flight>("buddy-flies", flies);
  await onEvent<[number, number]>("buddy-ride", rides);
  await onEvent<boolean>("buddy-air", halfway);
  await onEvent<boolean>("buddy-watches", (on) => {
    if (on === watches) return;
    watches = on;
    stir();
  });
  // What it says in its bubble, it says with its head and its hands here.
  self.onSay = (kind, seconds) => {
    stir(true);
    owl.say(kind, seconds);
    // And it murmurs along, but not to somebody who is sad.
    if (kind !== "soft" && kind !== "think" && !away && !mum) Sound.murmur(seconds ?? 1, kind === "question" ? "up" : kind === "whisper" ? "low" : "down");
  };
  await onEvent<boolean>("buddy-mum", (on) => { mum = on; });
  await onEvent<number>("sits", (minutes) => self.sits(minutes));
  self.onHush = () => {
    Sound.hush();
    owl.hush();
    wake();
  };
  await onEvent<typeof talks>("buddy-talks", (now) => {
    if (talks === "thinks" && now === "open") owl.triggerEmote("happy");
    // Its bubble opens over it: a look up at that. Whatever stood over its head is gone: that is where the bubble
    // hangs. A sign that was cut short comes back when there is room again.
    if (!talks && now) owl.attend(0.15, 0.9, 1, 0.9);
    const cut = now && !asleep ? owl.showing : null;
    if (now) owl.unsign();
    // The word it had asked for is up, or its bubble is: from here on that says whether there is room.
    wordAt = -Infinity;
    talks = now;
    if (cut !== null) signs(cut);
    occupy();
    // Somebody talks with it: that is a hand on it, too.
    byHand = !!now;
    stir(true);
  });
  // A file is held over Nobi: whatever it was doing, that is more interesting. Then it is gone, or eaten (given.rs).
  await onEvent<boolean>("file-near", (near) => {
    if (near) {
      halt();
      outUntil = performance.now() + OUT_MS;
    }
    owl.gape = near;
    stir(true);
  });
  await onEvent<null>("file-taken", () => {
    owl.swallow();
    stir(true);
  });
  await onEvent<Stand>("buddy-stand", standsSo);
  await onEvent<null>("buddy-there", () => {
    changed = true;
    lookAround();
  });
  await onEvent<OwlNews>("buddy-emote", (news) => {
    if (news === "dance") return dance();
    stir();
    if (news === "yawn") owl.yawn();
    else owl.triggerEmote(news);
  });
  await onEvent<string | null>("buddy-activity", (word) => {
    owl.setActivity(...ofDoing(word));
    stir();
  });
  await onEvent<string | null>("buddy-pastime", atHand);
  await onEvent<string | null>("buddy-accent", (accent) => {
    owl.accent = accent;
    stir();
  });
  if (IS_TAURI) {
    await getCurrentWindow().onMoved(() => {
      if (dragging || carried || (down && dragged)) carriedAlong();
    });
  }
  // Ask the island where things stand. Rust passes the question on, so this
  // window never sends an event of its own (it has no right to).
  await Bridge.buddyReady();
  stir();

  if (!IS_TAURI) {
    // Plain browser (`npm run dev`, /buddy.html): no island to listen to, so
    // `nobiBuddy.mood("danger")` / `.emote("approve")` in the console stand in.
    (window as unknown as { nobiBuddy: unknown }).nobiBuddy = {
      owl,
      come,
      go,
      told,
      flies,
      rides,
      halfway,
      showing,
      /** `nobiBuddy.knocks(true)`: it stands on the window an agent waits in. */
      knocks: atTheWindow,
      /** `nobiBuddy.letter("verified")`: it has a letter with that seal (core/letter.ts); `null`: none any more. */
      letter: (seal: string | null) => post.hasLetter(seal),
      stoops,
      /** `nobiBuddy.day.hears({ left: 4, next: Date.now() + 5 * 60_000, quiet: false })`, `.day.timers([{ id: "a", text: "", at: Date.now() + 60_000, length: 60_000 }])`, `.day.rings()`. */
      day: dayOnIt,
      hide: (behindOf: Settings["buddyEdge"]) => {
        if (edge) tuckedAt = edge;
        edge = behindOf;
        wake();
      },
      grow: (percent: number) => standsSo({ percent, x: footX.target, y: footY.target, width: 0, height: 0, was: [footX.target, footY.target], hush: false }),
      mood: islandSays,
      pastime: atHand,
      gape: (on: boolean) => { owl.gape = on; stir(true); },
      /** `nobiBuddy.say("question", 2)`, `nobiBuddy.feel("kind")`, `nobiBuddy.read()`: what the talking side does from its own window. */
      say: (kind: Parameters<typeof self.say>[0], seconds?: number) => self.say(kind, seconds),
      feel: (what: Parameters<typeof self.feel>[0], much?: number) => { self.feel(what, much); wake(); },
      read: () => self.read(),
      touch: (kind: Touch, at?: number, much?: number) => { felt(kind, at, much); stir(true); },
      attend: (x: number, y: number, much?: number, hold?: number) => { owl.attend(x, y, much, hold); wake(); },
      dance,
      /** `nobiBuddy.aim("watch")`: it is about that from now on, as if a thought of its own had chosen it (or `"rules"`, `"hand"`); `.about()` says what it is about. */
      aim: (what: string, by: "rules" | "thought" | "hour" | "hand" = "thought", minutes = 20) => {
        if (isAim(what)) link.begin({ aim: what, minutes, act: "none" }, by);
      },
      about: () => ({ aim: about?.aim ?? null, body: aimBody(), regard: owl.regard, days }),
      /** `nobiBuddy.sign("heart")`: that sign over its head; `.joy("window")`: something came true; `.dream("note")`: asleep, it dreams of that. */
      sign: (what: string) => { if (isSign(what)) signs(what); },
      joy: (what: string) => link.rejoice(what),
      dream: (what: string) => {
        if (!isSign(what)) return;
        islandSays("sleeping");
        window.setTimeout(() => { if (owl.dream(what)) wake(); }, 2_600);
      },
      /** `nobiBuddy.works(true)`: the agents are at work, or no more. */
      works: (on: boolean) => islandSays(on ? "working" : "idle"),
      /** `nobiBuddy.roams("far")`: how far it may go. */
      roams: (how: Settings["buddyRoam"]) => { roam = how; planStroll(true); wake(); },
      /** `nobiBuddy.talk(0, 0.8)`: how loud the user is and how loud it is itself; without, the talk is over. */
      talk: (user = 0, own: number | null = null) => { [owl.loud, owl.voice] = [user, own]; wake(); },
      emote: (e: OwlEmote) => {
        stir();
        owl.triggerEmote(e);
      },
    };
  }
}

void main();
