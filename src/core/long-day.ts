// How long agents have been at work without a break worth the name. After two hours the
// mascot yawns when a turn ends, and once more every three quarters of an hour: a word
// about the time without a word or a number.

const BREAK_MS = 20 * 60_000;
export const LONG_MS = 2 * 3_600_000;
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

  /** So long they have been at it by now, in milliseconds; 0 while they rest. */
  lasts(now: number): number {
    return now - this.last > BREAK_MS ? 0 : now - this.since;
  }

  /** A turn has ended. True when it is time for a yawn. */
  rests(now: number): boolean {
    this.works(now);
    if (now - this.since < LONG_MS || now - this.yawned < AGAIN_MS) return false;
    this.yawned = now;
    return true;
  }
}

/** Agents at work today, for the mascot that gets tired of it and may be asked how long. */
export const workday = new LongDay();
