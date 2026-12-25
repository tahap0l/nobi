// A mascot loose on the page: it walks along the letters of a headline, can be picked up, carried and thrown, and
// lands on whatever is there, as the one on the desktop lands on windows (src/buddy/main.ts, src-tauri/src/fling.rs).
// Whoever is picked comes down from above, built as it is.
//
// It moves only while it is on screen. With reduced motion it stands where it is put, and goes nowhere by itself.

import { GROUND, OwlEngine, nextFrame } from "../src/baykus/owl";
import { landings, tumbling, type Flight } from "../src/buddy/scenes";
import type { MascotTheme } from "../src/core/mascot-theme";
import { along, BUILDS, course, standing, type Body, type Course, type Ground, type Pair, type Room } from "./fling";

/** Its canvas, in its own widths: room for wings, tails, badges and a somersault; and where in it its feet are. */
const [ROOM_WIDE, ROOM_TALL, FEET] = [2.3, 2.4, 1.72] as const;
/** Its height from the feet up, in widths (`OWL` in src-tauri/src/ledge.rs), and how far its feet reach to either side. */
const TALL = 124 / 96;
const FOOT = 0.15;
/** On foot, in widths a second: as fast as the ground goes by under its steps (GOING in owl.ts). */
const PACE = 0.8;
/** Between two strolls, in seconds: at least, and up to so much more. */
const RESTS = [2.4, 4.5] as const;
/** The hand's speed is that of the last moment (ms); slower than this (px a second) it was let go of, not thrown. */
const LATELY = 90;
const THROWN = 380;
/** The pointer went so far (px): it carries it, and that was no click. */
const SLOP = 5;
/** An edge is known at every so many px. */
const FINE = 2;
/** Higher than this (in widths) it steps onto nothing. */
const STEP_UP = 0.62;

export interface Playground {
  setTheme(theme: MascotTheme): void;
  /** What it is called, for whoever can't see it. */
  label(text: string): void;
  destroy(): void;
}

/** The upper edge of a piece of text as it is drawn on the page, at every FINE px from its left side, in the coordinates of `host`. */
function edgeOf(el: HTMLElement, host: DOMRect): { edge: Float32Array; left: number } | null {
  const node = el.firstChild;
  if (!(node instanceof Text)) return null;
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const size = parseFloat(style.fontSize);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.ceil(box.width + size * 0.2), Math.ceil(size * 1.6)];
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width) return null;
  ctx.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = ctx.measureText("x");
  // Letter by letter, each where the page has it: its spacing and kerning are in that already.
  const range = document.createRange();
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    ctx.fillText(node.data[i], range.getBoundingClientRect().left - box.left, up);
  }
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  // A line as high as its letters are large: the rest of the font's height is left over evenly above and below.
  const top = box.top - host.top + (box.height - (up + down)) / 2;
  const edge = new Float32Array(Math.floor(canvas.width / FINE)).fill(Infinity);
  for (let i = 0; i < edge.length; i++) {
    for (let y = 0; y < canvas.height; y++) {
      if (data[4 * (y * canvas.width + i * FINE) + 3] < 110) continue;
      edge[i] = top + y;
      break;
    }
  }
  return { edge, left: box.left - host.left };
}

/** A paragraph is stood on like a window: its first line is one flat edge. */
function ledgeOf(el: HTMLElement, host: DOMRect): { edge: Float32Array; left: number } {
  const range = document.createRange();
  range.selectNodeContents(el);
  const line = range.getClientRects()[0] ?? el.getBoundingClientRect();
  return { edge: new Float32Array(Math.ceil(line.width / FINE)).fill(line.top - host.top + line.height * 0.2), left: line.left - host.left };
}

export function playground(root: HTMLElement, first: MascotTheme): Playground {
  const words = [...root.querySelectorAll<HTMLElement>(".flight-words span")];
  const place = root.querySelector<HTMLElement>(".flight-words")!;
  const text = root.querySelector<HTMLElement>(".flight-text")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  const el = document.createElement("button");
  el.type = "button";
  el.className = "flyer";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  el.append(canvas);
  root.append(el);
  const ctx = canvas.getContext("2d")!;

  let theme = first;
  const engine = new OwlEngine();
  engine.setSkin(theme);

  // ── What there is to stand on ──────────────────────────────────────────────

  let body: Body = { wide: 100, tall: 129 };
  let ground: Ground = [() => 0];
  let room: Room = { left: 0, right: 0, top: 0 };
  let fine = 1;
  function measure(): void {
    const host = root.getBoundingClientRect();
    if (!host.width) return;
    const wide = Math.max(76, Math.min(134, host.width * 0.093));
    body = { wide, tall: wide * TALL };
    room = { left: 0, right: host.width, top: -4 * body.tall };
    const floor = place.getBoundingClientRect().bottom - host.top;
    const edges = [...words.map((word) => edgeOf(word, host)), ledgeOf(text, host)].filter((edge) => edge !== null);
    ground = [...edges.map(({ edge, left }) => standing(edge, left, FINE, FOOT * wide)), () => floor];
    fine = Math.min(2, window.devicePixelRatio || 1);
    [canvas.width, canvas.height] = [Math.round(ROOM_WIDE * wide * fine), Math.round(ROOM_TALL * wide * fine)];
    canvas.style.cssText = `width:${ROOM_WIDE * wide}px;height:${ROOM_TALL * wide}px;margin:${-0.92 * wide}px ${-0.62 * wide}px ${-0.62 * wide}px`;
    draw();
  }

  // ── Where it is ────────────────────────────────────────────────────────────

  /** Its feet, and which of the ground's things they are on; -1: none. */
  let feet: Pair = [0, 0];
  let on = -1;
  let there = false;
  let seen = false;
  /** Thrown, or falling. */
  let flies: { way: Course; at: number; drawn: number } | null = null;
  /** On its way on foot: which way, and where to. */
  let walks: { side: -1 | 1; to: number } | null = null;
  /** From one letter up or down to the next. */
  let hop: { from: number; to: number; t: number; long: number; high: number } | null = null;
  let rest = 1.6;
  let held: { id: number; dx: number; dy: number; x: number; y: number; far: boolean; trail: [t: number, x: number, y: number][] } | null = null;

  const put = (at: Pair, thing: number) => {
    feet = at;
    on = thing;
  };

  function fling(v: Pair): void {
    walks = hop = null;
    engine.walk = 0;
    engine.pull(0, 0);
    if (still.matches) {
      // It is where it was let go of: on what is under it there.
      const [x, y] = feet;
      const at = Math.max(room.left + body.wide / 2, Math.min(room.right - body.wide / 2, x));
      const below = ground.map((height, i) => [height(at), i] as const).filter(([height]) => height >= y - 0.3 * body.tall).sort((a, b) => a[0] - b[0])[0] ?? [ground[ground.length - 1](at), ground.length - 1];
      put([at, below[0]], below[1]);
      return;
    }
    flies = { way: course(feet, v, ground, room, body, BUILDS[theme]), at: performance.now(), drawn: 0 };
    on = -1;
  }

  /** From above, to one of the words or beside them. */
  function drop(): void {
    const word = words[Math.floor(Math.random() * words.length)].getBoundingClientRect();
    const host = root.getBoundingClientRect();
    feet = [word.left - host.left + word.width * (0.2 + 0.6 * Math.random()), -0.2 * body.tall];
    flies = null;
    engine.tumble = 0;
    engine.flight = 0;
    there = true;
    fling([0, 0]);
  }

  // ── On foot ────────────────────────────────────────────────────────────────

  function stroll(): void {
    const reach = body.wide * (1.2 + 2.6 * Math.random());
    const side = Math.random() < 0.5 ? -1 : 1;
    walks = { side, to: feet[0] + side * reach };
    engine.walk = side;
  }
  function halt(): void {
    walks = null;
    engine.walk = 0;
    rest = RESTS[0] + RESTS[1] * Math.random();
  }

  function walk(dt: number): void {
    if (!walks) {
      if (on < 0 || engine.playing || (rest -= dt) > 0) return;
      stroll();
      return;
    }
    const { side, to } = walks;
    if (hop) {
      hop.t += dt;
      const k = Math.min(1, hop.t / hop.long);
      feet = [feet[0] + side * PACE * body.wide * dt, hop.from + (hop.to - hop.from) * k - 4 * hop.high * k * (1 - k)];
      if (k < 1) return;
      hop = null;
      feet = [feet[0], ground[on](feet[0])];
      if (feet[1] === Infinity) return fling([side * PACE * body.wide, 0]);
      engine.land(0.45);
      return;
    }
    const x = feet[0] + side * PACE * body.wide * dt;
    if (side * (x - to) >= 0) return halt();
    // What its next step comes to: it turns round before a gap, a wall or a letter too high for it.
    const ahead = x + side * 0.24 * body.wide;
    const next = ground[on](ahead);
    if (next === Infinity || feet[1] - next > STEP_UP * body.wide || ahead < room.left + 0.4 * body.wide || ahead > room.right - 0.4 * body.wide) {
      walks = { side: -side as -1 | 1, to: x - side * body.wide * (1 + 1.5 * Math.random()) };
      engine.walk = walks.side;
      return;
    }
    const y = ground[on](x);
    if (Math.abs(y - feet[1]) > 0.05 * body.wide && y !== Infinity) {
      const long = 0.2 + 0.0011 * Math.abs(y - feet[1]);
      const lands = ground[on](x + side * PACE * body.wide * long);
      hop = { from: feet[1], to: lands === Infinity ? y : lands, t: 0, long, high: 0.12 * body.wide + (y < feet[1] ? 0.2 * (feet[1] - y) : 0) };
      return;
    }
    feet = [x, y === Infinity ? feet[1] : y];
  }

  // ── Drawn ──────────────────────────────────────────────────────────────────

  function draw(): void {
    const { wide } = body;
    el.style.transform = `translate(${feet[0] - 0.53 * wide}px, ${feet[1] - (FEET - 0.92) * wide}px)`;
    el.style.width = `${1.06 * wide}px`;
    el.style.height = `${(ROOM_TALL - 0.92 - 0.62) * wide}px`;
    ctx.setTransform(fine, 0, 0, fine, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!there) return;
    const tall = 1.64 * wide;
    ctx.translate(((ROOM_WIDE - 1) / 2) * wide, FEET * wide - tall / 2 - (GROUND * wide) / 100);
    engine.draw(ctx, wide, tall);
  }

  let last = 0;
  let asked = false;
  let pause = 0;
  let hurry = () => {};
  const busy = () => flies !== null || walks !== null || held !== null || engine.flight > 0;
  function frame(now: number): void {
    asked = false;
    if (!seen || document.hidden) return;
    if (last && now - last < pause - 4) return ask(0);
    const dt = last ? Math.min(Math.max(0.05, pause / 1000 + 0.03), (now - last) / 1000) : 1 / 60;
    last = now;
    if (flies) {
      const { way, at, drawn } = flies;
      const ms = Math.max(0, now - at);
      const flight: Flight = way;
      engine.tumble = tumbling(flight, ms);
      for (const how of landings(flight, drawn, ms)) engine.land(how);
      feet = along(way, ms);
      flies.drawn = ms;
      if (ms >= way.ms) {
        put(way.feet[way.feet.length - 1], way.on);
        flies = null;
        engine.tumble = 0;
        if (way.dizzy) engine.giddy();
        halt();
      }
    } else if (!held && !still.matches) {
      walk(dt);
    }
    // In a hand, and until it hits something, its wings are out.
    const wings = held?.far || (flies && flies.drawn < (flies.way.hits[0]?.[0] ?? 0));
    engine.flight += ((wings ? 1 : 0) - engine.flight) * Math.min(1, dt * 10);
    if (engine.flight < 0.01) engine.flight = 0;
    for (let left = dt; left > 1e-6; left -= 0.05) engine.update(Math.min(left, 0.05));
    draw();
    pause = busy() ? 0 : engine.pause(body.wide);
    if (engine.busy || busy()) ask(pause);
    else last = 0;
  }
  function ask(wait: number): void {
    if (asked || !seen || document.hidden) return;
    asked = true;
    hurry = nextFrame(frame, wait);
  }
  function wake(): void {
    pause = 0;
    if (asked) return hurry();
    last = 0;
    ask(0);
  }

  // ── In a hand ──────────────────────────────────────────────────────────────

  const at = (event: PointerEvent): Pair => {
    const host = root.getBoundingClientRect();
    return [event.clientX - host.left, event.clientY - host.top];
  };
  el.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || held) return;
    el.setPointerCapture(event.pointerId);
    const [x, y] = at(event);
    held = { id: event.pointerId, dx: feet[0] - x, dy: feet[1] - y, x, y, far: false, trail: [[event.timeStamp, x, y]] };
    // Caught in the air.
    if (flies) {
      flies = null;
      engine.tumble = 0;
      held.far = true;
    }
    walks = hop = null;
    engine.walk = 0;
    el.classList.add("is-held");
    wake();
  });
  el.addEventListener("pointermove", (event) => {
    if (held?.id !== event.pointerId) return;
    const [x, y] = at(event);
    if (!held.far && Math.hypot(x - held.x, y - held.y) < SLOP) return;
    held.far = true;
    const [t0, x0, y0] = held.trail[held.trail.length - 1];
    held.trail.push([event.timeStamp, x, y]);
    while (held.trail.length > 2 && event.timeStamp - held.trail[0][0] > LATELY) held.trail.shift();
    const dt = Math.max(1, event.timeStamp - t0) / 1000;
    engine.pull((x - x0) / dt / body.wide, (y - y0) / dt / body.tall);
    feet = [x + held.dx, y + held.dy];
    on = -1;
    wake();
  });
  const drops = (event: PointerEvent) => {
    if (held?.id !== event.pointerId) return;
    const { far, trail } = held;
    held = null;
    el.classList.remove("is-held");
    engine.pull(0, 0);
    if (!far) {
      if (on < 0) fling([0, 0]);
      else engine.poke();
      return wake();
    }
    const fresh = trail.filter(([t]) => event.timeStamp - t <= LATELY);
    const [t0, x0, y0] = fresh[0] ?? [event.timeStamp, 0, 0];
    const [t1, x1, y1] = fresh[fresh.length - 1] ?? [event.timeStamp, 0, 0];
    const dt = Math.max(8, t1 - t0) / 1000;
    const v: Pair = [(x1 - x0) / dt, (y1 - y0) / dt];
    fling(Math.hypot(...v) > THROWN ? v : [0, 0]);
    wake();
  };
  el.addEventListener("pointerup", drops);
  el.addEventListener("pointercancel", drops);
  // By key it throws itself: up, and over to where there is more room.
  el.addEventListener("click", (event) => {
    if (event.detail !== 0 || flies) return;
    const side = feet[0] < (room.left + room.right) / 2 ? 1 : -1;
    fling([side * body.tall * (2 + 3 * Math.random()), -body.tall * (8 + 4 * Math.random())]);
    wake();
  });
  const look = (event: PointerEvent) => {
    if (!seen || held) return;
    const [x, y] = at(event);
    engine.lookX = Math.tanh((x - feet[0]) / 260);
    engine.lookY = -Math.tanh((y - feet[1] + 0.8 * body.wide) / 200);
    if (still.matches) wake();
  };
  window.addEventListener("pointermove", look, { passive: true });

  // ── There, and gone ────────────────────────────────────────────────────────

  const watch = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    if (!seen) return;
    if (!there) drop();
    wake();
  }, { threshold: 0.25 });
  let size = "";
  const resized = new ResizeObserver(() => {
    const now = `${root.clientWidth}x${place.clientHeight}`;
    if (now === size) return;
    size = now;
    measure();
    if (there && !flies && !held) fling([0, 0]);
    wake();
  });
  void document.fonts.ready.then(() => {
    measure();
    resized.observe(root);
    watch.observe(place);
  });
  const shown = () => !document.hidden && wake();
  document.addEventListener("visibilitychange", shown);

  return {
    setTheme(next) {
      if (next === theme) return;
      theme = next;
      engine.setSkin(theme);
      if (there && seen) drop();
      wake();
    },
    label(text) {
      el.setAttribute("aria-label", text);
      // Other words, other letters to walk on.
      measure();
      if (there && !flies && !held) fling([0, 0]);
      wake();
    },
    destroy() {
      watch.disconnect();
      resized.disconnect();
      window.removeEventListener("pointermove", look);
      document.removeEventListener("visibilitychange", shown);
      el.remove();
    },
  };
}
