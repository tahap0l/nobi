// Where the pointer has been on the screen since it was pressed, and how fast it went as it let go of what it carried.
// The page hears of it from the press on; Rust begins to look only once it has heard that something is carried.

/** The speed is that of the last moment: a hand that has stopped lets go of a thing still (hold.rs LATELY). */
const LATELY_MS = 90;
/** Less than this says nothing of a speed. */
const LEAST_MS = 20;

export class Trail {
  private been: [at: number, x: number, y: number][] = [];

  pressed(at: number, x: number, y: number) {
    this.been = [[at, x, y]];
  }

  moved(at: number, x: number, y: number) {
    this.been.push([at, x, y]);
  }

  /** In pixels a second, for one that is let go of `at` this time. Between two places it was at the first of them. */
  speed(at: number): [number, number] {
    const last = this.been[this.been.length - 1];
    if (!last) return [0, 0];
    let then = this.been[0];
    for (const place of this.been) if (place[0] <= at - LATELY_MS) then = place;
    const took = Math.max(LEAST_MS, Math.min(LATELY_MS, at - then[0])) / 1000;
    return [(last[1] - then[1]) / took, (last[2] - then[2]) / took];
  }
}
