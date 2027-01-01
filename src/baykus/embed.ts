// The mascot on a plain web page: one canvas, the engine, and a frame loop that
// only runs while the mascot can be seen. The website and the web demo use this
// (website/mascot-engine.ts); the island has its own loop.

import type { MascotTheme } from "../core/mascot-theme";
import type { Garment, Outfit } from "../core/outfit";
import type { Saying } from "./saying";
import { OwlEngine, nextFrame, type Activity, type OwlEmote, type OwlMood } from "./owl";

export interface EmbeddedMascot {
  setTheme(theme: MascotTheme): void;
  setMood(mood: OwlMood): void;
  /** What it does while its mood is "working"; null for nothing in particular. */
  setActivity(activity: Activity | null): void;
  /** Music plays: idle, it puts its headphones on. */
  setMusic(on: boolean): void;
  /** What it wears on its head and on its body, null for nothing. It hops on and off; called right after `mountMascot` it is on from the start. */
  setOutfit(outfit: Outfit | null, garment?: Garment | null): void;
  emote(emote: OwlEmote): void;
  /** Where it looks, −1 to 1 to the right and up, whatever the pointer does; null: after the pointer again. */
  gaze(at: readonly [x: number, y: number] | null): void;
  wave(): void;
  poke(): void;
  /** One of the things only this mascot does (tricks.ts). */
  trick(): void;
  /** One of the small things it does of its own accord, by its name (`OwlEngine.repertoire`). */
  act(name: string): void;
  /** It says something of that kind for so many seconds. */
  say(kind: Saying, seconds: number): void;
  /** A talk out loud: how loud the other one is, and how loud its own voice, 0 to 1; null: none is on. Its ears and its mouth go with them. */
  talks(loud: readonly [other: number, own: number] | null): void;
  destroy(): void;
}

/**
 * Whether the page is on screen, for a page that is told rather than trusting
 * `document.visibilityState`: WebView2 goes on calling a hidden window's page
 * visible. The settings window follows Rust's word (`settings-visible`).
 */
let pageShown = true;
const shownListeners = new Set<() => void>();

/** The page went off screen, or came back: every mascot on it stops or goes on. */
export function setPageShown(shown: boolean): void {
  if (shown === pageShown) return;
  pageShown = shown;
  for (const listener of shownListeners) listener();
}

/** Fills `host` with an animated mascot that follows the pointer. */
export function mountMascot(host: HTMLElement, theme: MascotTheme = "owl"): EmbeddedMascot {
  const engine = new OwlEngine();
  engine.setSkin(theme);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  host.replaceChildren(canvas);

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let asked = false;
  let last = 0;
  /** How wide it is drawn, how long the next drawing may wait (ms), and what brings it while the loop sleeps until then. */
  let width = 0;
  let pause = 0;
  let hurry = () => {};
  let visible = true;
  let alive = true;
  /** It looks at something of the page's own. */
  let minds = false;

  function paint() {
    const w = host.clientWidth;
    const h = host.clientHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx || w <= 0 || h <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // The body is a square that stands near the host's lower edge: above it is
    // headroom for "!", ticks and hops, beside it room for tails and wings.
    const size = (width = Math.min(w / 1.2, h / 1.36));
    ctx.translate((w - size) / 2, h - 1.36 * size);
    engine.draw(ctx, size, 1.64 * size);
  }

  /**
   * One frame. With reduced motion the loop goes on only while the engine is
   * busy: a reaction shows as an expression and a badge that fade in place, the
   * eyes follow the pointer, and once the pose is calm (never mid-blink: calm
   * waits for the eyes) nothing moves and no frame is drawn.
   */
  function tick(now: number) {
    asked = false;
    if (!alive) return;
    if (last && now - last < pause - 4) {
      schedule(0);
      return;
    }
    const dt = last ? Math.min(Math.max(50, pause + 30), Math.max(0, now - last)) / 1000 : 1 / 60;
    // The engine takes no more than a twentieth of a second at once.
    for (let left = dt; left > 1e-6; left -= 0.05) engine.update(Math.min(left, 0.05));
    last = now;
    paint();
    pause = engine.pause(width);
    if (!still.matches || engine.busy) schedule(pause);
  }

  function schedule(wait: number) {
    if (asked || !alive || !visible || !pageShown || document.visibilityState !== "visible") return;
    asked = true;
    hurry = nextFrame(tick, wait);
  }

  /** After a change: draw towards it, at once. */
  function refresh() {
    last = 0;
    if (asked) hurry();
    else schedule(0);
  }

  function look(event: PointerEvent) {
    if (minds) return;
    const box = canvas.getBoundingClientRect();
    engine.lookX = Math.tanh((event.clientX - box.left - box.width / 2) / 260);
    engine.lookY = -Math.tanh((event.clientY - box.top - box.height / 2) / 200);
    // A still mascot's loop stops once it is calm: the eyes need it again.
    if (still.matches && !asked) refresh();
  }

  const seen = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    refresh();
  });
  seen.observe(canvas);
  const resized = new ResizeObserver(() => (still.matches ? paint() : schedule(0)));
  resized.observe(host);
  window.addEventListener("pointermove", look, { passive: true });
  document.addEventListener("visibilitychange", refresh);
  still.addEventListener("change", refresh);
  shownListeners.add(refresh);
  refresh();

  return {
    setTheme(next) {
      engine.setSkin(next);
      refresh();
    },
    setMood(mood) {
      engine.setMood(mood);
      refresh();
    },
    setActivity(activity) {
      engine.setActivity(activity);
      refresh();
    },
    setMusic(on) {
      engine.setMusic(on);
      refresh();
    },
    setOutfit(outfit, garment = null) {
      engine.setOutfit(outfit);
      engine.setGarment(garment);
      refresh();
    },
    emote(emote) {
      engine.triggerEmote(emote);
      refresh();
    },
    gaze(at) {
      minds = at !== null;
      [engine.lookX, engine.lookY] = at ?? [0, 0];
      refresh();
    },
    wave() {
      engine.wave();
      refresh();
    },
    poke() {
      engine.poke();
      refresh();
    },
    trick() {
      engine.play("own");
      refresh();
    },
    act(name) {
      engine.act(name);
      refresh();
    },
    say(kind, seconds) {
      engine.say(kind, seconds);
      refresh();
    },
    talks(loud) {
      [engine.loud, engine.voice] = loud ?? [0, null];
      refresh();
    },
    destroy() {
      alive = false;
      seen.disconnect();
      resized.disconnect();
      window.removeEventListener("pointermove", look);
      document.removeEventListener("visibilitychange", refresh);
      still.removeEventListener("change", refresh);
      shownListeners.delete(refresh);
      canvas.remove();
    },
  };
}
