// The lantern's light as it goes out and comes back. What the island shows lies in the dark until the light has reached
// it, which goes out from the mascot: words near it are read first, the far end of a line last. Folding, it goes back
// into the lantern before the island closes.
//
// The dark is a veil in the island's own colour over the view and the beam, with a hole where the light is. It is a small
// picture that is stretched: nothing under it is painted anew while the light travels. The heading stands above it, and
// at rest there is no veil.

import { hood, HOOD } from "../baykus/lantern";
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

export class Light {
  /** Lies over what the open island shows (style.css, `#veil`). */
  readonly veil = h("div", { id: "veil", "aria-hidden": "true" });
  private readonly picture = h("canvas");
  /** How far the light has come, px from the mascot's middle. */
  private readonly front = new Tracked(0);
  /** With "reduce motion" nothing travels: what is new comes out of the dark as a whole (0 to 100). */
  private readonly fade = new Tracked(100);
  /** What it falls on: a view, or a card of it; null while the island shows none. */
  private on: string | null = null;
  private readonly content: HTMLElement;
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
    return this.front.animating || this.fade.animating;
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
    if (what === null) return this.front.curveTowards(0, D.fast, now, easeIn);
    if (was === null) {
      if (!this.front.animating) this.front.jump(0);
      this.front.curveTowards(FAR, D.light, now, easeOut, AFTER_WORDS_MS);
      return;
    }
    this.front.jump(Math.min(this.front.value, NEAR));
    this.front.curveTowards(FAR, D.move, now, easeOut);
  }

  /** All of it at once: the first picture, and pictures that are to stand still. */
  jump() {
    this.front.jump(this.on === null ? 0 : FAR);
    this.fade.jump(this.on === null ? 0 : 100);
  }

  step(dt: number, now: number, at: Place) {
    this.front.step(dt, now);
    this.fade.step(dt, now);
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

  /** In the colour the island has by day or by night. */
  private paint() {
    const colour = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    if (colour === this.colour) return;
    this.colour = colour;
    hood(this.picture, colour);
  }

  /** For the tools that film it. */
  now() {
    return { on: this.on, front: Math.round(this.front.value), fade: Math.round(this.fade.value) };
  }
}
