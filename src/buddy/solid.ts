// A click beside the mascot is meant for what lies under its window, which is a box and twice as
// large as what is drawn in it. Rust lets the mouse past there (src-tauri/src/beside.rs) and has to know
// for that which part of the window the mascot fills: this says it, whenever that has changed.
//
// The mascot is drawn once more for it, small and out of sight: reading the picture on the screen back
// could mean fetching it from the graphics card. That happens twice a second at most, and only while the
// mascot moves; the room left round it is enough for a breath.

import { covers, outlineOf, rectsOf, type Outline } from "./outline";

/** The small picture's pixels to one of the page's. */
export const FINE = 0.5;
/** Room round the drawing, in the page's pixels: hands aren't that exact. */
const ROOM = 8;
const EVERY_MS = 450;
/** An outline this much larger than it has to be is made anew: a wing has come down again. */
const LOOSE = 1.3;

/** x, y, width, height in the window, in the page's pixels. */
export type Part = [number, number, number, number];

const area = ({ mask }: Outline) => mask.reduce((sum, shown) => sum + shown, 0);

/** Whether an outline made earlier still fits what is drawn: all of it inside, and not much too large. */
export function fits(outline: Outline, pixels: Uint8ClampedArray, now: Outline): boolean {
  return covers(outline, pixels, now.width, now.height) && area(outline) <= LOOSE * area(now);
}

/** An outline in the small picture as parts of the window; `left` and `top` are where the picture begins in it. */
export function partsOf(outline: Outline, left: number, top: number): Part[] {
  return rectsOf(outline).map(([x, y, w, h]) => [left + x / FINE, top + y / FINE, w / FINE, h / FINE]);
}

export function isOn(parts: Part[], x: number, y: number): boolean {
  return parts.some(([left, top, w, h]) => x >= left && x < left + w && y >= top && y < top + h);
}

export class Solid {
  private readonly picture: CanvasRenderingContext2D | null;
  private readonly tell: (parts: Part[] | null) => void;
  private outline: Outline | null = null;
  private corner: [number, number] = [0, 0];
  /** What Rust was told last; null: all of the window takes the mouse. */
  private parts: Part[] | null = null;
  private lookedAt = -Infinity;

  /** For a drawing of so many of the page's pixels. */
  constructor(width: number, height: number, tell: (parts: Part[] | null) => void) {
    const canvas = document.createElement("canvas");
    canvas.width = width * FINE;
    canvas.height = height * FINE;
    this.picture = canvas.getContext("2d", { willReadFrequently: true });
    this.tell = tell;
  }

  /** Something moves in the window, or nobody knows yet what will be there: all of it takes the mouse. */
  whole(): void {
    this.outline = null;
    this.lookedAt = -Infinity;
    if (!this.parts) return;
    this.parts = null;
    this.tell(null);
  }

  /**
   * For a moment nothing of it is in the window, which is `tall`, and it will be back: the mouse goes past all of
   * it. Rust takes a window with no part at all for one that is solid, so the part it is told of lies under it.
   */
  none(tall: number): void {
    this.outline = null;
    this.lookedAt = -Infinity;
    this.parts = [[0, tall + ROOM, 1, 1]];
    this.tell(this.parts);
  }

  /** Has the mascot drawn into the small picture, and tells what has changed. `at`: where the drawing begins in the window. */
  look(now: number, at: { left: number; top: number }, draw: (small: CanvasRenderingContext2D) => void, soon = false): void {
    const { picture } = this;
    if (!picture || (!soon && now - this.lookedAt < EVERY_MS)) return;
    this.lookedAt = now;
    const { width, height } = picture.canvas;
    picture.setTransform(1, 0, 0, 1, 0, 0);
    picture.clearRect(0, 0, width, height);
    draw(picture);
    const pixels = picture.getImageData(0, 0, width, height).data;
    const next = outlineOf(pixels, width, height, Math.round(ROOM * FINE));
    const stands = Math.abs(at.left - this.corner[0]) < 1 && Math.abs(at.top - this.corner[1]) < 1;
    if (this.outline && stands && fits(this.outline, pixels, next)) return;
    this.outline = next;
    this.corner = [at.left, at.top];
    this.parts = partsOf(next, at.left, at.top);
    this.tell(this.parts);
  }

  /** Whether nothing is drawn at that place of the window, as far as is known. */
  isBeside(x: number, y: number): boolean {
    return this.parts !== null && this.parts.length > 0 && !isOn(this.parts, x, y);
  }
}
