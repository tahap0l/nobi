// How loud a talk is, as a wave that runs through the bubble's line: each stroke in the colour of whoever was
// heard then, so that it shows who listens to whom.

import type { Levels } from "../core/live";

/** A stroke, the gap after it and the least it is high, in CSS pixels. */
const STROKE = 3;
const GAP = 3;
/** A new stroke comes so often. */
const STEP_MS = 60;

export class WaveView {
  readonly el = document.createElement("canvas");
  private readonly read: () => Levels;
  private strokes: Levels[] = [];
  private timer: number | undefined;

  constructor(read: () => Levels) {
    this.read = read;
    this.el.className = "live-wave";
    this.el.setAttribute("aria-hidden", "true");
  }

  /** Asks for a stroke some sixteen times a second. Not at every frame of the screen: a talk may take an hour. */
  start(): void {
    this.timer ??= window.setInterval(() => this.draw(this.read()), STEP_MS);
  }

  stop(): void {
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.strokes = [];
  }

  private draw(level: Levels): void {
    const { el, strokes } = this;
    const [width, height] = [el.clientWidth, el.clientHeight];
    const pen = el.getContext("2d");
    if (!pen || !width) return;
    const k = window.devicePixelRatio || 1;
    if (el.width !== Math.round(width * k) || el.height !== Math.round(height * k)) {
      el.width = Math.round(width * k);
      el.height = Math.round(height * k);
    }
    const most = Math.floor((width + GAP) / (STROKE + GAP));
    strokes.push(level);
    strokes.splice(0, strokes.length - most);
    const style = getComputedStyle(el);
    const colour = (name: string) => `rgb(${style.getPropertyValue(name)})`;
    const [user, mascot] = [colour("--hear-rgb"), colour("--accent-rgb")];
    pen.setTransform(k, 0, 0, k, 0, 0);
    pen.clearRect(0, 0, width, height);
    pen.lineWidth = STROKE;
    pen.lineCap = "round";
    for (let i = 0; i < most; i++) {
      const stroke = strokes[strokes.length - most + i] ?? { user: 0, mascot: 0 };
      const loud = Math.max(stroke.user, stroke.mascot);
      // Without its round ends: one that is silent is a dot.
      const tall = Math.max(0.01, loud * (height - STROKE));
      const x = i * (STROKE + GAP) + STROKE / 2;
      pen.strokeStyle = stroke.mascot >= stroke.user && loud > 0 ? mascot : user;
      // The older ones fade away.
      pen.globalAlpha = (loud > 0 ? 0.95 : 0.4) * (0.25 + (0.75 * (i + 1)) / most);
      pen.beginPath();
      pen.moveTo(x, (height - tall) / 2);
      pen.lineTo(x, (height + tall) / 2);
      pen.stroke();
    }
  }
}
