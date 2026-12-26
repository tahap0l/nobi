// Stroking a mascot: the pointer goes to and fro over it, with no button down. Passing over
// it, resting on it or circling around something beside it is none.

/** It turns so many times, each time after a way of this share of the mascot's width, all within this long. */
const TURNS = 3;
const WAY = 0.14;
const WITHIN_MS = 1_700;
/** A hand that goes on pleases it again after this long: the hearts of the last time are gone by then. */
const AGAIN_MS = 1_900;

/** Three turns within this long are no stroke any more: a finger that tickles. */
const TICKLES_MS = 380;
/** With these it has something more important to show than how it feels. */
const BUSY: ReadonlySet<string> = new Set(["approval", "danger", "question", "error", "listening"]);

export class Stroke {
  /** The furthest point of the way it is on now, and which way that is. */
  private far = NaN;
  private way = 0;
  /** When it turned. */
  private turns: number[] = [];
  private pleased = -Infinity;
  /** When the hand last turned on it, and whether its last turns came so fast that it tickles. */
  turnedAt = -Infinity;
  quick = false;

  /** The pointer is over the mascot, at `x` of one so wide. True when it has just been stroked. */
  move(x: number, width: number, now: number, mood = "idle"): boolean {
    const gone = x - this.far;
    if (Number.isNaN(gone)) {
      this.far = x;
      return false;
    }
    if (gone * this.way > 0) {
      this.far = x;
      return false;
    }
    if (Math.abs(gone) < WAY * width) return false;
    const turned = this.way !== 0;
    this.way = Math.sign(gone);
    this.far = x;
    if (!turned) return false;
    this.turns = [...this.turns.filter((at) => now - at < WITHIN_MS), now];
    this.turnedAt = now;
    if (this.turns.length >= TURNS) this.quick = now - this.turns[this.turns.length - TURNS] < TICKLES_MS;
    if (this.turns.length < TURNS || now - this.pleased < AGAIN_MS || BUSY.has(mood)) return false;
    this.turns = [];
    this.pleased = now;
    return true;
  }

  /** The pointer has left it, or a button went down. */
  leave(): void {
    this.far = NaN;
    this.way = 0;
    this.turns = [];
    this.turnedAt = -Infinity;
  }
}
