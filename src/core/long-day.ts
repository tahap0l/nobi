// How long agents have been at work without a break worth the name. After two hours the
// mascot yawns when a turn ends, and once more every three quarters of an hour: a word
// about the time without a word or a number.

const BREAK_MS = 20 * 60_000;
const LONG_MS = 2 * 3_600_000;
const AGAIN_MS = 45 * 60_000;

export class LongDay {
  private since = 0;
  private last = -Infinity;
  private yawned = -Infinity;

  /** An agent does something. */
  works(now: number): void {
    if (now - this.last > BREAK_MS) {
      this.since = now;
      this.yawned = -Infinity;
    }
    this.last = now;
  }

  /** A turn has ended. True when it is time for a yawn. */
  rests(now: number): boolean {
    this.works(now);
    if (now - this.since < LONG_MS || now - this.yawned < AGAIN_MS) return false;
    this.yawned = now;
    return true;
  }
}
