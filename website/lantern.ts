// The first screen: a mascot holds the light, and what the agent wants to run next stands in the dark until the
// light falls on it. Then it is read out: the marks under the risky words one after the other, what it comes to, how
// risky that is, and the two buttons.
//
// The page is whole without this file (index.html: one command lies in the light). By itself the light goes once down
// the list and comes to rest where it began; whoever points at a line, tabs to it or presses anything has the lantern
// from then on. It stands still off screen, in a hidden page and for whoever asked for less motion.

import type { EmbeddedMascot } from "../src/baykus/embed";
import { Spring } from "../src/core/anim";
import { paintBeam } from "../src/baykus/lantern-light";
import { caught, lineAt, middleOf, towards, type Rows } from "./beam";

const LEVELS = ["low", "medium", "high", "critical"] as const;
type Level = (typeof LEVELS)[number];
/** The light while nothing has been found yet: the mascot's own. */
type Lamp = Level | "own";
type End = "allowed" | "denied";

/** How long HIGH and CRITICAL are held, as the app has it at first (`holdMs`, `holdCriticalMs` in src/core/settings-model.ts). */
export const HOLD: Partial<Record<Level, number>> = { high: 1200, critical: 2400 };
/** So long the light rests on a line before it goes on by itself (ms after it was read). */
const RESTS: Record<Level, number> = { low: 2300, medium: 3000, high: 3400, critical: 4200 };
/** A finger or a pointer may slip off the button by so much (px) before that ends the hold. */
const SLACK = 6;
/** The eyes are there first; the hand with the lantern comes after them (ms). */
const HAND_LATER = 70;
/** From here on the light is on a line, in degrees. */
const THERE = 2.4;

export interface LanternSite {
  t(key: string): string;
  lang(): string;
  tone(): "day" | "night";
  /** The island at the top of the page says how many wait. */
  isle(text: string, level: string): void;
}

interface Line {
  el: HTMLElement;
  cmd: HTMLButtonElement;
  level: Level;
  /** "home" for `whyHome`. */
  key: string;
  end: End | null;
}

export interface Lantern {
  /** Another language, tone or mascot. */
  dress(): void;
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

export function lantern(root: HTMLElement, keeper: EmbeddedMascot, site: LanternSite): Lantern {
  const find = <T extends HTMLElement>(what: string) => root.querySelector<T>(what)!;
  const stage = find("[data-stage]");
  const tape = find("[data-tape]");
  const from = find("[data-light-from]");
  const over = find("[data-tape-over]");
  const lines: Line[] = [...tape.querySelectorAll<HTMLElement>(".line")].map((el) => ({
    el, cmd: el.querySelector<HTMLButtonElement>(".cmd")!, level: el.dataset.level as Level, key: capital(el.dataset.case!), end: null,
  }));
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  let lit = Math.max(0, lines.findIndex(({ el }) => el.classList.contains("is-lit")));
  /** Whoever visits has the lantern. */
  let theirs = false;
  let seen = false;
  /** The light goes down the list once: where it began, and how many it has rested on. */
  const began = lit;
  let rested = 0;
  let onward = 0;

  // ── The light ──────────────────────────────────────────────────────────────

  const beams = document.createElement("div");
  beams.className = "beams";
  const lamps = Object.fromEntries((["own", ...LEVELS] as Lamp[]).map((lamp) => {
    const canvas = document.createElement("canvas");
    beams.append(canvas);
    return [lamp, { canvas, painted: "" }];
  })) as Record<Lamp, { canvas: HTMLCanvasElement; painted: string }>;
  from.append(beams);

  /** A value of the page's own, as it is now. */
  const value = (name: string) => getComputedStyle(stage).getPropertyValue(name).trim();
  function paint(lamp: Lamp): void {
    const rgb = value(lamp === "own" ? "--accent-rgb" : lamp === "medium" ? "--medium-rgb" : `--${lamp}-rgb`);
    const strong = site.tone() === "day" ? 0.6 : 1;
    const key = `${rgb}/${strong}`;
    if (lamps[lamp].painted === key) return;
    paintBeam(lamps[lamp].canvas, rgb, strong);
    lamps[lamp].painted = key;
  }
  function shine(lamp: Lamp): void {
    paint(lamp);
    for (const [name, { canvas }] of Object.entries(lamps)) canvas.classList.toggle("is-on", name === lamp);
    stage.dataset.level = lamp;
  }

  // ── Where to, and with what weight ─────────────────────────────────────────

  let rows: Rows = { row: 50, gap: 7, open: 132, count: lines.length };
  /** From the lantern to the list's upper left corner, and how far into a line the light is aimed. */
  let off = { x: 333, y: -260, into: 230 };
  function measure(): void {
    const style = getComputedStyle(tape);
    const px = (name: string) => parseFloat(style.getPropertyValue(name));
    rows = { row: px("--row"), gap: px("--gap"), open: px("--open"), count: lines.length };
    const [here, there] = [from.getBoundingClientRect(), tape.getBoundingClientRect()];
    off = { x: there.left - here.left, y: there.top - here.top, into: Math.min(250, there.width * 0.42) };
  }
  const aimAt = (line: number) => towards(off.x + off.into, off.y + middleOf(rows, line, lit));

  /** The hand goes there at once, and the lantern hangs from it: it sets off slowly, goes a little too far and comes back. */
  const hand = new Spring(0, 0.3, 1);
  const lamp = new Spring(0, 0.36, 0.6);
  const settled = () => Math.abs(lamp.target - lamp.value) < 0.03 && Math.abs(lamp.velocity) < 0.4 && Math.abs(hand.target - hand.value) < 0.03;
  let running = 0;
  let last = 0;
  const near = lines.map(() => -1);

  /** Turned, and what lies near it catches some of it. */
  function draw(): void {
    beams.style.transform = `rotate(${lamp.value.toFixed(3)}deg)`;
    lines.forEach(({ el }, i) => {
      const much = Math.round(50 * caught(aimAt(i) - lamp.value)) / 50;
      if (much === near[i]) return;
      near[i] = much;
      el.style.setProperty("--near", String(much));
    });
  }
  function step(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    hand.step(dt);
    lamp.target = hand.value;
    lamp.step(dt);
    if (settled()) {
      lamp.set(hand.target);
      hand.set(hand.target);
    }
    draw();
    if (reads && Math.abs(lamp.value - hand.target) < THERE) read();
    running = settled() ? 0 : requestAnimationFrame(step);
  }
  function swing(): void {
    if (running) return;
    last = 0;
    running = requestAnimationFrame(step);
  }

  // ── A line in the light ────────────────────────────────────────────────────

  /** It waits for the light to be read out. */
  let reads = false;
  let playing: Animation[] = [];
  let later = 0;

  function place(): void {
    lines.forEach(({ el, cmd }, i) => {
      el.classList.toggle("is-lit", i === lit);
      if (i !== lit) el.classList.remove("is-read");
      cmd.setAttribute("aria-expanded", String(i === lit));
    });
  }

  /** The eyes go to it: right and up are positive. */
  function look(): void {
    const [dx, dy] = [off.x + off.into, off.y + middleOf(rows, lit, lit)];
    keeper.gaze([Math.tanh(dx / 260), -Math.tanh(dy / 190)]);
  }

  function light(line: number): void {
    window.clearTimeout(onward);
    window.clearTimeout(later);
    letGo();
    for (const one of playing) one.cancel();
    playing = [];
    over.hidden = true;
    lit = line;
    place();
    look();
    // Not before the hand has set off for it: the light may still be on its way to another.
    reads = false;
    if (still.matches || !seen) {
      hand.set(aimAt(line));
      lamp.set(hand.value);
      draw();
      return read();
    }
    shine("own");
    keeper.setMood("idle");
    later = window.setTimeout(() => {
      hand.target = aimAt(line);
      reads = true;
      swing();
    }, HAND_LATER);
  }

  /** The light has come: what it says, and how risky that is. */
  function read(): void {
    reads = false;
    const { el, level } = lines[lit];
    el.classList.add("is-read");
    shine(level);
    keeper.setMood(level === "low" ? "idle" : level === "medium" ? "approval" : "danger");
    if (!still.matches && seen) sayOut(el);
    goOn(RESTS[level]);
  }

  /** The marks one after the other, the most serious first; then what it comes to, as if read along; lamps; buttons. */
  function sayOut(el: HTMLElement): void {
    const rank = (mark: HTMLElement) => LEVELS.indexOf(mark.dataset.level as Level);
    const marks = [...el.querySelectorAll<HTMLElement>("mark")].sort((a, b) => rank(b) - rank(a));
    const play = (node: Element | null, frames: Keyframe[], delay: number, duration: number, easing = "cubic-bezier(.3,.7,.3,1)") => {
      if (node) playing.push(node.animate(frames, { delay, duration, easing, fill: "backwards" }));
    };
    marks.forEach((mark, i) => play(mark, [{ backgroundSize: "0% 2px, 0% 100%" }, { backgroundSize: "100% 2px, 100% 100%" }], 60 + 230 * i, 270));
    const said = 90 + 230 * marks.length;
    const edge = "linear-gradient(90deg, #000 45%, transparent 55%)";
    const line = { maskImage: edge, webkitMaskImage: edge, maskSize: "230% 100%", webkitMaskSize: "230% 100%", maskRepeat: "no-repeat", webkitMaskRepeat: "no-repeat" };
    play(el.querySelector(".says"), [{ ...line, maskPosition: "100% 0", webkitMaskPosition: "100% 0" }, { ...line, maskPosition: "0% 0", webkitMaskPosition: "0% 0" }], said, 460, "linear");
    play(el.querySelector(".verdict"), [{ opacity: 0 }, { opacity: 1 }], said + 60, 180, "linear");
    el.querySelectorAll(".lamps i").forEach((bulb, i) => play(bulb, [{ opacity: 0.12, scale: "0.6" }, { opacity: 1, scale: "1.25", offset: 0.6 }, { opacity: 1, scale: "1" }], said + 110 + 75 * i, 240));
    play(el.querySelector(".acts"), [{ opacity: 0 }, { opacity: 1 }], said + 260, 200, "linear");
  }

  // ── On its own, once down the list ─────────────────────────────────────────

  const next = () => {
    for (let i = 1; i <= lines.length; i++) {
      const at = (lit + i) % lines.length;
      if (!lines[at].end) return at;
    }
    return -1;
  };
  function goOn(after: number): void {
    window.clearTimeout(onward);
    if (theirs || still.matches || !seen || document.hidden || rested > lines.length) return;
    onward = window.setTimeout(() => {
      if (theirs || !seen || document.hidden) return;
      rested += 1;
      const to = next();
      if (to >= 0 && (rested < lines.length || lit !== began)) light(to);
      else rested = lines.length + 1;
    }, after);
  }
  function take(): void {
    theirs = true;
    window.clearTimeout(onward);
  }

  // ── Pointed at, or tabbed to ───────────────────────────────────────────────

  tape.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse" || (event.movementX === 0 && event.movementY === 0)) return;
    if (event.buttons) return;
    take();
    const at = lineAt(rows, event.clientY - tape.getBoundingClientRect().top, lit);
    if (at !== lit) light(at);
  });
  lines.forEach(({ cmd }, i) => {
    cmd.addEventListener("click", () => {
      take();
      if (i !== lit) light(i);
    });
    cmd.addEventListener("focus", () => {
      // A press focuses as well, and is a click a moment later.
      if (!cmd.matches(":focus-visible")) return;
      take();
      if (i !== lit) light(i);
    });
    cmd.addEventListener("keydown", (event) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      lines[(i + by + lines.length) % lines.length].cmd.focus();
    });
  });

  // ── Answered ───────────────────────────────────────────────────────────────

  const waiting = () => lines.filter(({ end }) => !end).length;
  function tell(): void {
    const n = waiting();
    site.isle(n ? site.t("isleWaits").replace("{n}", String(n)) : site.t("isleWatch"), n ? lines[lit].level : "low");
  }

  function answer(line: Line, how: End): void {
    take();
    line.end = how;
    const { el, cmd, key } = line;
    el.classList.add("is-over");
    cmd.dataset.end = site.t(how);
    keeper.emote(how === "allowed" ? "approve" : "deny");
    // What would have come of it stands where it said what it was; nothing here runs.
    el.querySelector(".says")!.textContent = site.t(`why${key}`);
    const said = document.createElement("span");
    said.className = "act-end";
    said.textContent = site.t(how);
    el.querySelector(".acts")!.replaceChildren(said);
    tell();
    const to = next();
    window.clearTimeout(onward);
    onward = window.setTimeout(() => (to >= 0 ? light(to) : finish()), still.matches ? 1600 : 2600);
  }

  function finish(): void {
    lines[lit].el.classList.remove("is-lit", "is-read");
    lines[lit].cmd.setAttribute("aria-expanded", "false");
    lit = lines.length;
    shine("own");
    keeper.gaze(null);
    keeper.setMood("finished");
    // The light comes to rest over the middle of what was answered.
    hand.target = aimAt(Math.floor(lines.length / 2));
    if (still.matches) {
      hand.set(hand.target);
      lamp.set(hand.target);
    }
    draw();
    swing();
    over.hidden = false;
  }
  find("[data-tape-again]").addEventListener("click", () => {
    for (const line of lines) {
      line.end = null;
      line.el.classList.remove("is-over");
      delete line.cmd.dataset.end;
      renew(line);
    }
    light(began);
    lines[began].cmd.focus({ preventScroll: true });
    tell();
  });

  /** Its words and its buttons as they were, in the language of now. */
  function renew(line: Line): void {
    const { el, cmd, key, level, end } = line;
    el.querySelector(".says")!.textContent = site.t(end ? `why${key}` : level === "low" ? "none" : `says${key}`);
    const acts = el.querySelector(".acts")!;
    if (end) {
      cmd.dataset.end = site.t(end);
      acts.querySelector(".act-end")!.textContent = site.t(end);
      return;
    }
    const deny = document.createElement("button");
    [deny.type, deny.className, deny.textContent] = ["button", "act deny", site.t("deny")];
    const allow = document.createElement("button");
    const hold = HOLD[level];
    [allow.type, allow.className] = ["button", hold ? "act allow is-held" : "act allow"];
    const word = document.createElement("span");
    word.textContent = site.t(hold ? "hold" : "allow");
    if (hold) allow.append(Object.assign(document.createElement("i"), { className: "fill" }));
    allow.append(word);
    acts.replaceChildren(deny, allow);
    arm(line);
  }

  /** The hold that is on: how it is let go of. */
  let letGo = () => {};
  /** The two buttons of a line do what they say. Held as in the app (`holdStep` in src/ui/views.ts): it fills as long as it is down, and ends on the button or not at all. */
  function arm(line: Line): void {
    const { el, level } = line;
    const [deny, allow] = [el.querySelector<HTMLButtonElement>(".deny")!, el.querySelector<HTMLButtonElement>(".allow")!];
    deny.addEventListener("click", () => answer(line, "denied"));
    const ms = HOLD[level];
    if (!ms) return void allow.addEventListener("click", () => answer(line, "allowed"));
    const fill = allow.querySelector<HTMLElement>(".fill")!;
    const word = allow.querySelector<HTMLElement>("span")!;
    let since = 0;
    let frame = 0;
    const drop = () => {
      if (!since) return;
      since = 0;
      cancelAnimationFrame(frame);
      fill.style.transform = "";
      letGo = () => {};
      // Too short: it says how long.
      word.textContent = site.t("holdHint").replace("{s}", (ms / 1000).toLocaleString(site.lang()));
    };
    const go = () => {
      const full = Math.min(1, (performance.now() - since) / ms);
      fill.style.transform = `scaleX(${full})`;
      if (full < 1) return void (frame = requestAnimationFrame(go));
      since = 0;
      letGo = () => {};
      allow.classList.add("is-full");
      answer(line, "allowed");
    };
    const begin = () => {
      take();
      word.textContent = site.t("hold");
      since = performance.now();
      letGo = drop;
      frame = requestAnimationFrame(go);
    };
    allow.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      allow.setPointerCapture(event.pointerId);
      begin();
    });
    allow.addEventListener("pointermove", (event) => {
      const box = allow.getBoundingClientRect();
      if (event.clientX < box.left - SLACK || event.clientX > box.right + SLACK || event.clientY < box.top - SLACK || event.clientY > box.bottom + SLACK) drop();
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture", "blur"]) allow.addEventListener(name, drop);
    allow.addEventListener("contextmenu", (event) => event.preventDefault());
    allow.addEventListener("keydown", (event) => {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      if (!event.repeat && !since) begin();
    });
    allow.addEventListener("keyup", (event) => (event.key === " " || event.key === "Enter") && drop());
  }

  // ── The beginning, and what may change ─────────────────────────────────────

  measure();
  for (const line of lines) arm(line);
  hand.set(aimAt(lit));
  lamp.set(hand.value);
  shine(lines[lit].level);
  draw();
  look();
  stage.classList.add("is-live");
  tell();

  new ResizeObserver(() => {
    measure();
    const at = lit < lines.length ? lit : began;
    hand.set(aimAt(at));
    lamp.set(hand.value);
    draw();
  }).observe(tape);

  // Off screen nothing goes on; back on it, the light rests a while where it is.
  new IntersectionObserver((entries) => {
    const was = seen;
    // A busy page hears of several at once: the last one is how it is.
    seen = entries[entries.length - 1].isIntersecting;
    if (seen === was) return;
    if (!seen) return void window.clearTimeout(onward);
    if (lit < lines.length && !lines[lit].end) {
      keeper.setMood(lines[lit].level === "low" ? "idle" : lines[lit].level === "medium" ? "approval" : "danger");
      goOn(RESTS[lines[lit].level]);
    }
  }, { threshold: 0.3 }).observe(stage);
  document.addEventListener("visibilitychange", () => (document.hidden || lit >= lines.length ? window.clearTimeout(onward) : goOn(RESTS[lines[lit].level])));

  // The other colours are painted when there is time for it.
  const idle = window.requestIdleCallback ?? ((then: () => void) => window.setTimeout(then, 600));
  const spare = (["own", ...LEVELS] as Lamp[]).filter((name) => !lamps[name].painted);
  const paintNext = () => {
    const name = spare.shift();
    if (!name) return;
    paint(name);
    idle(paintNext);
  };
  idle(paintNext);

  return {
    dress() {
      for (const line of lines) renew(line);
      shine(lines[lit]?.el.classList.contains("is-read") ? lines[lit].level : "own");
      tell();
      measure();
      draw();
    },
  };
}
