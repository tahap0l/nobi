// The desktop mascot window (src-tauri/src/buddy.rs): the island's mascot in a
// small window of its own, dragged anywhere with the mouse.
//
// It only shows what is going on. The island sends it its mood and its
// reactions (`buddy-mood`, `buddy-emote`); a double click opens the island, where
// every decision is still taken, and a single click pokes it. Dragging spreads
// its wings, letting go lands it.
//
// Like the island it draws only while something moves: once it has nodded off
// (two minutes of calm, or as soon as the island itself sleeps or Nobi is
// paused) the frame loop stops and costs nothing until something stirs it. With
// the system's "reduce motion" setting the engine keeps still, so the loop also
// stops whenever nothing changes. Switched off, it draws nothing at all: Rust
// only hides its window, and a hidden WebView2 page still gets frames.

import { getCurrentWindow } from "@tauri-apps/api/window";
import { HALF_RATE_MS, OwlEngine, prefersReducedMotion, type Activity, type OwlEmote, type OwlMood } from "../baykus/owl";
import { Bridge, IS_TAURI, onEvent } from "../core/bridge";
import type { MascotTheme } from "../core/mascot-theme";
import type { Settings } from "../core/settings-model";
import { Sound } from "../core/sound";
import { guardWebview } from "../core/webview";
import { watchScale } from "../ui/dom";

/** How far the pointer must travel with the button down before it is a drag. */
const DRAG_SLOP = 4;
/** No moves for this long and the mascot lands: the hand rests, or the drag is over. */
const LANDING_MS = 180;
/**
 * Landed and no move for this long: the button is up. An OS drag sends the page
 * no pointer events, so a hand that rests and drags on is told apart this way.
 */
const RELEASE_MS = 1500;
/** Calm for this long and the mascot falls asleep (and the loop stops). */
const DOZE_MS = 120_000;
/** Idle for this long, it stretches its legs (`Settings.buddyRoam`): at least, and up to so much more. */
const STROLL_MS = [18_000, 26_000] as const;
/** A mouse this near (in the mascot's own widths) is busy there, or about to grab it: it stays put. */
const MOUSE_NEAR = 1.4;
/** Its eyes ask where the mouse is this often, and lose interest once it has been still for so long. */
const LOOK_EVERY_MS = 130;
const LOOK_FOR_MS = 2600;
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
 * The mascot's width as a share of the window's; the rest is room for badges and
 * sparkles. The window itself is sized by the `buddySize` setting.
 */
const BODY_SHARE = 96 / 124;
const OVERHANG_SHARE = 56 / 96;

const canvas = document.getElementById("mascot") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const owl = new OwlEngine();
let body = 96;

let islandMood: OwlMood = "idle";
/** Linux, where the window may be cut to what the mascot draws (`redrawn`). */
let linux = false;
/** The `buddy` setting: off, the window is hidden and nothing is drawn. */
let enabled = true;
let lastStir = performance.now();
let running = false;
let last = 0;
let carried = false;
let landing: number | null = null;
let dozeTimer: number | null = null;
/**
 * It has nodded off: nothing is left to wait for, so no timer and no frame
 * until something stirs it (a doze check that kept coming
 * back redrew the sleeping mascot about 15 times a second, forever).
 */
let asleep = false;

function size() {
  body = Math.round(window.innerWidth * BODY_SHARE);
  owl.overhang = Math.round(body * OVERHANG_SHARE);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}

/**
 * The canvas no longer fits the window at the display's scale: it was dragged
 * to a display with another one, which changes no CSS size and fires no resize.
 */
function ratioChanged(): boolean {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  return canvas.width !== Math.round(window.innerWidth * dpr) || canvas.height !== Math.round(window.innerHeight * dpr);
}

/** At most this often the page asks for its shape to be read again; each read lasts 8 s. */
const REDRAW_EVERY_MS = 1000;
let redrawnAt = -Infinity;

/**
 * A pose the page plays on its own (a wave, a poke, nodding off or waking up)
 * reaches Rust by no event: on Linux without a compositor the window is cut to
 * what was drawn, so the page asks for the cut to be read again.
 */
function redrawn() {
  if (!IS_TAURI || !linux) return;
  const now = performance.now();
  if (now - redrawnAt < REDRAW_EVERY_MS) return;
  redrawnAt = now;
  void Bridge.buddyRedraw();
}

// ── On its own ──────────────────────────────────────────────────────────────

/** How far it may go, and when it next feels like it. */
let roam: Settings["buddyRoam"] = "still";
let strollAt = Infinity;
/** The stroll it is on: until when, and whether by air. */
let stroll: { until: number; flies: boolean } | null = null;
/** The pointer is on the mascot; where it was last, and when it last moved, wherever it is. */
let hovered = false;
let mouse: readonly [number, number] | null = null;
let mouseMovedAt = -Infinity;
let lookedAt = -Infinity;

function planStroll() {
  strollAt = performance.now() + STROLL_MS[0] + Math.random() * STROLL_MS[1];
}

/** Out of a stroll where it is: grabbed, or something happened. */
function halt() {
  if (!stroll) return;
  stroll = null;
  owl.walk = 0;
  void Bridge.buddyHalt();
}

/** Now and then an idle mascot goes for a stroll. Rust moves the window; this draws the feet, or the wings. */
function wander(now: number) {
  if (stroll) {
    if (now >= stroll.until) {
      if (stroll.flies) owl.land(1);
      stroll = null;
      owl.walk = 0;
    }
    return;
  }
  if (now < strollAt) return;
  planStroll();
  const near = mouse !== null && Math.hypot(mouse[0], mouse[1]) < MOUSE_NEAR;
  if (roam === "still" || islandMood !== "idle" || carried || down || hovered || near || owl.playing || prefersReducedMotion()) return;
  void Bridge.buddyStroll().then((way) => {
    if (!way) return;
    if (carried || down || islandMood !== "idle") {
      void Bridge.buddyHalt();
      return;
    }
    stroll = { until: performance.now() + way.ms, flies: way.flies };
    if (!way.flies) owl.walk = way.side;
    redrawn();
    wake();
  });
}

/** Its eyes follow the mouse over the whole screen, while the mouse has something to do. */
function follow(now: number) {
  if (!IS_TAURI || hovered || prefersReducedMotion() || now - lookedAt < LOOK_EVERY_MS) return;
  lookedAt = now;
  void Bridge.buddyCursor().then((at) => {
    if (!at || hovered) return;
    // On a stroll it is the mascot that moves.
    if (!stroll && mouse && Math.hypot(at[0] - mouse[0], at[1] - mouse[1]) > 0.02) mouseMovedAt = performance.now();
    mouse = at;
    const interested = performance.now() - mouseMovedAt < LOOK_FOR_MS;
    owl.lookX = interested ? Math.tanh(at[0] / 2.4) : 0;
    owl.lookY = interested ? Math.tanh(at[1] / 2.4) : 0;
  });
}

/** Wakes the mascot up: something happened. */
function stir() {
  lastStir = performance.now();
  if (asleep) redrawn();
  asleep = false;
  owl.setMood(islandMood === "sleeping" ? "idle" : islandMood);
  wake();
}

/**
 * Nods off now: the loop draws it closing its eyes, then stops. (The margin
 * covers a frame whose time stamp is a little older than this call.)
 */
function doze() {
  if (asleep || carried) return;
  lastStir = Math.min(lastStir, performance.now() - DOZE_MS - 1_000);
  wake();
}

function wake() {
  if (dozeTimer != null) {
    window.clearTimeout(dozeTimer);
    dozeTimer = null;
  }
  if (running || document.hidden || !enabled) return;
  running = true;
  // The first frame's time stamp may be older than now (an event handled in
  // that frame woke it): it takes one frame's step instead of a negative one.
  last = 0;
  requestAnimationFrame(frame);
}

/** Waiting requests and work keep it awake; plain idling does not. */
function mayDoze(): boolean {
  return islandMood === "idle" || islandMood === "finished" || islandMood === "sleeping";
}

/**
 * A still mascot (reduced motion) stops its loop while awake: come back when it
 * is time to nod off, so it still falls asleep after two calm minutes. Once it
 * sleeps there is nothing to come back for.
 */
function scheduleDoze() {
  if (dozeTimer != null || asleep || !mayDoze() || carried) return;
  const left = DOZE_MS - (performance.now() - lastStir);
  dozeTimer = window.setTimeout(() => {
    dozeTimer = null;
    wake();
  }, Math.max(0, left) + 50);
}

function frame(now: number) {
  if (!enabled) {
    running = false;
    return;
  }
  if (last && !carried && !owl.brisk && now - last < HALF_RATE_MS) {
    requestAnimationFrame(frame);
    return;
  }
  const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 1 / 60;
  last = now;
  if (!asleep && mayDoze() && !carried && now - lastStir > DOZE_MS) {
    asleep = true;
    owl.setMood("sleeping");
    redrawn();
  }

  if (!asleep) {
    wander(now);
    follow(now);
  }
  owl.flight += ((carried || stroll?.flies ? 1 : 0) - owl.flight) * Math.min(1, dt * 10);
  if (owl.flight < 0.01) owl.flight = 0;
  owl.update(dt);

  if (ratioChanged()) size();
  const dpr = canvas.width / window.innerWidth;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  // Feet near the bottom, room above the head for badges.
  const top = window.innerHeight - (body + owl.overhang) - 2;
  ctx.translate((window.innerWidth - body) / 2, top);
  owl.draw(ctx, body, body + owl.overhang);

  // What a trick holds, or a waddle, reaches past the shape it was cut to.
  if (owl.playing || stroll) redrawn();
  if (owl.busy && !document.hidden) requestAnimationFrame(frame);
  else {
    running = false;
    if (!document.hidden) scheduleDoze();
  }
}

// ── Pointer: look, poke, drag, open ─────────────────────────────────────────

let down: { x: number; y: number } | null = null;
let dragged = false;
/** Clears `down` once a landed mascot has seen no move for RELEASE_MS. */
let release: number | null = null;

/** The button is up: window moves no longer carry the mascot. */
function buttonUp() {
  down = null;
  if (release != null) window.clearTimeout(release);
  release = null;
}

canvas.addEventListener("pointermove", (e) => {
  hovered = true;
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight - body * 0.7;
  owl.lookX = Math.tanh((e.clientX - cx) / 50);
  owl.lookY = -Math.tanh((e.clientY - cy) / 50);
  // The page sees the pointer again with no button: a drag ended.
  if (dragged && (e.buttons & 1) === 0) buttonUp();
  if (down && !dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_SLOP) {
    dragged = true;
    if (IS_TAURI) void getCurrentWindow().startDragging();
  }
  stir();
});

// The eyes come back to the front without waking a sleeping mascot.
canvas.addEventListener("pointerleave", () => {
  hovered = false;
  owl.lookX = 0;
  owl.lookY = 0;
  wake();
});

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return;
  halt();
  buttonUp();
  down = { x: e.clientX, y: e.clientY };
  dragged = false;
  stir();
});

canvas.addEventListener("pointerup", () => {
  buttonUp();
  stir();
});

// A click that was not a drag pokes the mascot, unless it was half of a double
// click: the poke waits a moment and a second click cancels it.
let pokeTimer: number | null = null;
/** When the last poke played (performance.now()), to take its frown back. */
let pokedAt = -Infinity;
function cancelPoke() {
  if (pokeTimer == null) return;
  window.clearTimeout(pokeTimer);
  pokeTimer = null;
}
canvas.addEventListener("click", (e) => {
  if (dragged || e.button !== 0) return;
  cancelPoke();
  if (e.detail > 1) return; // the second (or third) press of a double click
  pokeTimer = window.setTimeout(() => {
    pokeTimer = null;
    pokedAt = performance.now();
    owl.poke();
    Sound.play("poke");
    if (Sound.enabled) Sound.idle(Sound.length("poke"));
    stir();
    redrawn();
  }, POKE_DELAY_MS);
});

// Ctrl (⌘ on a Mac) + wheel resizes the mascot, ten percent a notch.
let wheelAt = 0;
canvas.addEventListener("wheel", (e) => {
  // The page has the pointer: no drag is going on.
  buttonUp();
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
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
  cancelPoke();
  if (performance.now() - pokedAt < POKE_REGRET_MS) {
    pokedAt = -Infinity;
    owl.triggerEmote("happy");
  }
  owl.wave();
  stir();
  redrawn();
  void Bridge.buddyOpenIsland();
});

/**
 * The window moves while it is carried; when the moves stop, it lands. The
 * button may still be down (a hand resting mid-drag): moves within RELEASE_MS
 * lift it again.
 */
function carriedAlong() {
  if (release != null) window.clearTimeout(release);
  release = null;
  if (!carried) {
    carried = true;
    canvas.classList.add("dragging");
  }
  stir();
  if (landing != null) window.clearTimeout(landing);
  landing = window.setTimeout(() => {
    landing = null;
    carried = false;
    canvas.classList.remove("dragging");
    owl.land(1.2);
    stir();
    release = window.setTimeout(buttonUp, RELEASE_MS);
  }, LANDING_MS);
}

// ── Wiring ──────────────────────────────────────────────────────────────────

/** The theme last applied, to tell a new look from any other save. */
let theme: string | null = null;

/**
 * Settings are saved for many reasons (a rule, quiet hours, a tray toggle): only
 * the mascot coming back on wakes it, and a new theme is drawn in the pose it is
 * in. Anything else draws nothing, so a sleeping or paused mascot sleeps on.
 */
function applySettings(s: Settings) {
  const newLook = s.mascotTheme !== theme;
  theme = s.mascotTheme;
  if (newLook) owl.setSkin(s.mascotTheme as MascotTheme);
  // Poked, it answers in the voice it has on the island. All other news is the island's to tell.
  Sound.setEnabled(s.soundEnabled);
  Sound.setVolume(s.soundVolume);
  Sound.setMuted(s.mutedSounds);
  Sound.setVoice(s.mascotVoice ? (s.mascotTheme as MascotTheme) : null);
  if (s.buddyRoam !== roam) {
    roam = s.buddyRoam;
    planStroll();
  }
  const was = enabled;
  enabled = s.buddy;
  if (!enabled) return;
  if (!was) {
    // Back on while the island sleeps (or Nobi is paused): it nods off with it.
    // (A shown window fires no visibilitychange on Windows: this is its wake.)
    if (islandMood === "sleeping") doze();
    else stir();
  } else if (newLook) {
    wake();
  }
}

let settle: number | null = null;

/** The island's mood (`buddy-mood`). */
function islandSays(mood: OwlMood) {
  if (mood !== islandMood) {
    halt();
    planStroll();
  }
  islandMood = mood;
  // The island lets "finished" and "error" fade after a few seconds; so do we,
  // even if the island itself has folded away and stopped looking.
  if (settle != null) window.clearTimeout(settle);
  settle =
    mood === "finished" || mood === "error"
      ? window.setTimeout(() => {
          settle = null;
          islandMood = "idle";
          stir();
        }, 6500)
      : null;
  // The island nodding off — or Nobi paused — is no news to wake up for: the
  // mascot nods off with it and stops drawing.
  if (mood === "sleeping") doze();
  else stir();
}

async function main() {
  // No webview context menu or reload keys in the app window.
  if (IS_TAURI) guardWebview();
  size();
  window.addEventListener("resize", () => {
    size();
    stir();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) stir();
  });
  // A display with another scale while it sits still or sleeps: redrawn sharp
  // in the pose it is in (wake, not stir, leaves the mood alone).
  watchScale(() => {
    size();
    wake();
  });

  const boot = await Bridge.boot();
  if (boot) {
    linux = boot.platform === "linux";
    applySettings(boot.settings);
  }
  await onEvent<Settings>("settings-changed", applySettings);
  await onEvent<OwlMood>("buddy-mood", islandSays);
  await onEvent<OwlEmote>("buddy-emote", (emote) => {
    stir();
    owl.triggerEmote(emote);
  });
  await onEvent<Activity | null>("buddy-activity", (activity) => {
    owl.setActivity(activity);
    stir();
  });
  await onEvent<string | null>("buddy-accent", (accent) => {
    owl.accent = accent;
    stir();
  });
  if (IS_TAURI) {
    await getCurrentWindow().onMoved(() => {
      if (down || carried) carriedAlong();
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
      mood: islandSays,
      emote: (e: OwlEmote) => {
        stir();
        owl.triggerEmote(e);
      },
    };
  }
}

void main();
