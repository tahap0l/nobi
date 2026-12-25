// The lantern's light as it goes out and comes back. What the island shows lies in the dark until the light has reached
// it, which goes out from the mascot: words near it are read first, the far end of a line last. Folding, it goes back
// into the lantern before the island closes.
//
// The beam is turned like a lamp in somebody's hand: onto what matters in the view, away from a card that goes and back
// for the next, in that one's colour. While a yes is held it closes on what will run.
//
// The dark is a veil in the island's own colour over the view and the beam, with a hole where the light is. It is a small
// picture that is stretched: nothing under it is painted anew while the light travels. The heading stands above it, and
// at rest there is no veil.

import { cone, hood, HOOD } from "../baykus/lantern";
import { Tracked } from "../core/anim";
import { prefersReducedMotion } from "../core/motion";
import { D, easeIn, easeOut } from "../core/tempo";
import { h } from "../ui/dom";

/** So far has the light to go (px) until the last corner of the tallest island is out of the dark. */
export const FAR = 725;
/** Another view in the open island: what lies nearest to the mascot is seen at once, so that it never shows nothing. */
export const NEAR = 150;
/** Opening, the light waits until the pill's words are gone and the mascot is on its way. */
const AFTER_WORDS_MS = 55;
/** So far (degrees) is the beam turned away while one card makes way for another. */
const AWAY = -26;
/** How wide the beam is, in percent: as the island opens, at the end of a hold, and as a held yes goes out. */
const [SLIT, CLOSED, OPEN_WIDE] = [30, 34, 128];
/** Response and damping (`Tracked.springTo`): the beam turned onto something, and thrown back after it was away. */
const [TURN, THROW] = [[0.44, 0.88], [0.46, 0.66]] as const;

/** Where in the island the light comes from, how large that is, and how far to the right of its corner lies what it holds. */
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  off?: number;
}

/**
 * How large the veil's picture is drawn for a light that reaches `front` px far: never so small that a corner of the
 * island would lie beyond it (the light is a little larger then).
 */
export function hoodScale(front: number, { x, y, w, h: tall }: Place): number {
  const { r, left, top, width, height } = HOOD;
  return Math.max(front / r, x / left, y / top, (w - x) / (width - left), (tall - y) / (height - top));
}

/** A card that waits for an answer, among what the light falls on (island.ts `lit`): a request's, or a question's. */
const isCard = (what: string) => what.startsWith("approval") || what.startsWith("ask");

/** The lantern in one colour: its beam, and what it gives off all round. */
const lamp = () => {
  const beam = h("canvas", { class: "stage-beam" });
  return { el: h("div", { class: "stage-light" }, beam, h("div", { class: "stage-halo" })), beam };
};

export class Light {
  /** Lies over what the open island shows (style.css, `#veil`). */
  readonly veil = h("div", { id: "veil", "aria-hidden": "true" });
  private readonly picture = h("canvas");
  /** Twice, so that one colour goes as the other comes. */
  private readonly lamps = [lamp(), lamp()];
  /** Where a held beam falls. */
  private readonly pool = h("div", { class: "stage-pool" });
  readonly beams = h("div", { class: "stage-lights" }, ...this.lamps.map((l) => l.el), this.pool);
  private lit = 0;
  /** Where the beam points (degrees, 0 is up), how far it is turned away from there, how wide it is and how bright (percent). */
  private readonly aim = new Tracked(90);
  private readonly away = new Tracked(0);
  private readonly wide = new Tracked(100);
  private readonly glow = new Tracked(100);
  private turned = "";
  private glows = "";
  /** How far the light has come, px from the mascot's middle. */
  private readonly front = new Tracked(0);
  /** With "reduce motion" nothing travels: what is new comes out of the dark as a whole (0 to 100). */
  private readonly fade = new Tracked(100);
  private readonly all = [this.front, this.fade, this.aim, this.away, this.wide, this.glow];
  /** What it falls on: a view, or a card of it; null while the island shows none. */
  private on: string | null = null;
  private readonly content: HTMLElement;
  /** A yes is being held; and where the beam goes back to when it is let go of. */
  private held = false;
  private rests = 90;
  private colourOf = "";
  private painted = false;
  /** The lantern is turned away: its colour changes without anybody seeing it. */
  private unseen = false;
  private colour = "";
  private drawn = "";
  private seen = "0";

  constructor(content: HTMLElement) {
    this.content = content;
    content.style.opacity = this.seen;
    this.veil.append(this.picture);
    this.veil.hidden = true;
  }

  /** Something is on its way. */
  get moves(): boolean {
    return this.all.some((one) => one.animating);
  }

  /**
   * The lantern burns in this colour from now on (`name` is a lamp of the style sheet, `colour` changes with it, the
   * tone and the mascot). Its beam is painted once it is to be seen: a calm one has none.
   */
  burns(name: string, colour: string, beams: boolean) {
    if (colour !== this.colourOf) {
      this.colourOf = colour;
      this.painted = false;
      this.beams.classList.toggle("unseen", this.unseen);
      this.lit = 1 - this.lit;
      this.lamps[this.lit].el.dataset.lamp = name;
      if (!this.held) this.pool.dataset.lamp = name;
      this.lamps.forEach((l, i) => l.el.classList.toggle("on", i === this.lit));
    }
    if (!beams || this.painted) return;
    this.painted = true;
    const { el, beam } = this.lamps[this.lit];
    cone(beam, getComputedStyle(el).getPropertyValue("--lamp"), document.documentElement.dataset.tone === "day");
  }

  /** The beam is turned onto something else in the view, `aim` degrees from straight up. */
  pointsAt(aim: number) {
    if (Math.abs(aim - this.aim.target) < 0.4) return;
    if (this.on === null || this.held || this.calm) {
      if (!this.held) this.aim.jump(aim);
      this.rests = aim;
    } else {
      this.rests = aim;
      this.aim.springTo(aim, ...TURN);
    }
  }

  /** A yes is held just now. */
  get isHeld(): boolean {
    return this.held;
  }

  /** What will run lies there (px from the mascot's middle, and how large), `aim` degrees from straight up. */
  falls(on: { x: number; y: number; w: number; h: number }, aim: number) {
    if (this.calm) return;
    this.held = true;
    this.aim.springTo(aim, ...TURN);
    // Larger than what it falls on, as a light is.
    const [w, tall] = [on.w * 1.12, on.h + 64];
    const st = this.pool.style;
    [st.left, st.top, st.width, st.height] = [on.x + (on.w - w) / 2, on.y - 32, w, tall].map((v) => `${Math.round(v)}px`);
    this.pool.dataset.lamp = this.lamps[this.lit].el.dataset.lamp;
    this.pool.classList.add("on");
  }

  /** So much of the hold is done (0 to 1), and the beam closes by that. Let go of (null), it opens again at once. */
  holds(done: number | null, now: number) {
    if (!this.held) return;
    if (done === null) {
      this.held = false;
      this.pool.classList.remove("on");
      this.wide.curveTowards(100, D.move, now, easeOut);
      this.aim.springTo(this.rests, ...TURN);
      return;
    }
    this.wide.jump(100 + (CLOSED - 100) * done);
  }

  /** The card has been answered, and is up for as long as it `stays`: its light goes with it. After a held yes it opens wide first. */
  leaves(sealed: boolean, stays: number, now: number) {
    this.held = false;
    this.pool.classList.remove("on");
    if (this.calm) return;
    if (sealed) this.wide.springTo(OPEN_WIDE, ...THROW);
    const ms = Math.min(D.fast, stays);
    this.away.curveTowards(AWAY, ms, now, easeIn, stays - ms);
    this.glow.curveTowards(0, ms, now, easeIn, stays - ms);
  }

  /** No turning about for somebody who asked for less of it, nor in a picture. */
  private get calm(): boolean {
    return !!document.documentElement.dataset.still || prefersReducedMotion();
  }

  /** The island shows `what` from now on (null: nothing, it is closing), and the light goes with that. */
  shows(what: string | null, now: number) {
    const was = this.on;
    if (what === was) return;
    this.on = what;
    if (document.documentElement.dataset.still) return this.jump();
    if (prefersReducedMotion()) {
      this.front.jump(FAR);
      if (what === null) this.fade.curveTowards(0, D.fast, now, easeIn);
      else {
        // Nothing to be read for a moment is worse than a change that is seen.
        if (was !== null) this.fade.jump(30);
        this.fade.curveTowards(100, D.state, now, easeOut);
      }
      return;
    }
    this.fade.jump(100);
    this.paint();
    this.held = false;
    this.pool.classList.remove("on");
    if (what === null) return this.front.curveTowards(0, D.fast, now, easeIn);
    if (was === null) {
      if (!this.front.animating) this.front.jump(0);
      this.front.curveTowards(FAR, D.light, now, easeOut, AFTER_WORDS_MS);
      this.away.jump(0);
      this.glow.jump(100);
      this.wide.jump(SLIT);
      this.wide.springTo(100, ...THROW);
      return;
    }
    this.front.jump(Math.min(this.front.value, NEAR));
    this.front.curveTowards(FAR, D.move, now, easeOut);
    // Another card, or none any more: the lantern is turned to what is next.
    if (isCard(was) || isCard(what)) {
      this.away.jump(AWAY);
      this.away.springTo(0, ...THROW);
      this.glow.jump(0);
      this.glow.curveTowards(100, D.state, now, easeOut);
      this.wide.jump(100);
    }
  }

  /** All of it at once: the first picture, and pictures that are to stand still. */
  jump() {
    this.front.jump(this.on === null ? 0 : FAR);
    this.fade.jump(this.on === null ? 0 : 100);
    this.aim.jump(this.aim.target);
    this.away.jump(0);
    this.wide.jump(100);
    this.glow.jump(100);
  }

  step(dt: number, now: number, at: Place) {
    this.unseen = this.glow.value === 0;
    for (const one of this.all) one.step(dt, now);
    this.turn();
    const dark = this.on === null && !this.moves;
    const seen = dark ? "0" : (this.fade.value / 100).toFixed(3);
    if (seen !== this.seen) {
      this.seen = seen;
      this.content.style.opacity = seen;
    }
    const lies = !dark && this.front.value < FAR;
    if (this.veil.hidden === lies) this.veil.hidden = !lies;
    if (!lies) return;
    const scale = hoodScale(this.front.value, at);
    const drawn = `translate(${(at.x - (at.off ?? 0) - HOOD.left * scale).toFixed(1)}px, ${(at.y - HOOD.top * scale).toFixed(1)}px) scale(${scale.toFixed(3)})`;
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    this.picture.style.transform = drawn;
  }

  private turn() {
    const turned = `rotate(${(this.aim.value + this.away.value).toFixed(2)}deg) scaleX(${(this.wide.value / 100).toFixed(3)})`;
    if (turned !== this.turned) {
      this.turned = turned;
      for (const { beam } of this.lamps) beam.style.transform = turned;
    }
    const glows = (this.glow.value / 100).toFixed(3);
    if (glows === this.glows) return;
    this.glows = glows;
    this.beams.style.opacity = glows;
  }

  /** In the colour the island has by day or by night. */
  private paint() {
    const colour = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    if (colour === this.colour) return;
    this.colour = colour;
    hood(this.picture, colour);
  }

  /** For the tools that film it. */
  now() {
    const [front, fade, aim, away, wide, glow] = this.all.map((one) => Math.round(one.value));
    return { on: this.on, front, fade, aim, away, wide, glow };
  }
}
