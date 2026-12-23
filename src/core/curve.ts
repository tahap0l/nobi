// The shape of a curve through a few numbers: the weather's warm and cold hours. Pure.

/** A path through `points` that never swings past them (a monotone cubic, after Fritsch and Carlson). */
export function smooth(points: readonly (readonly [x: number, y: number])[]): string {
  const n = points.length;
  if (!n) return "";
  const r = (v: number) => Math.round(v * 10) / 10;
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  // Level where it turns, else between the slopes on both sides: the harmonic mean stays below them.
  const lean = points.map((_, i) => {
    const [a, b] = [slope[i - 1], slope[i]];
    if (a === undefined || b === undefined) return a ?? b ?? 0;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  let path = `M${r(points[0][0])} ${r(points[0][1])}`;
  for (let i = 1; i < n; i++) {
    const [[x0, y0], [x1, y1]] = [points[i - 1], points[i]];
    const third = (x1 - x0) / 3;
    path += `C${r(x0 + third)} ${r(y0 + lean[i - 1] * third)} ${r(x1 - third)} ${r(y1 - lean[i] * third)} ${r(x1)} ${r(y1)}`;
  }
  return path;
}

/** Where a curve turns by at least `by`: its highs and lows, in their order, the first and the last of them included. */
export function turns(values: readonly number[], by: number): { at: number; high: boolean }[] {
  const found: { at: number; high: boolean }[] = [];
  let [low, high] = [0, 0];
  /** Which way it goes; not known until it has gone far enough. */
  let up: boolean | null = null;
  values.forEach((value, i) => {
    if (up !== false && value > values[high]) high = i;
    if (up !== true && value < values[low]) low = i;
    if (up !== true && value - values[low] >= by) {
      found.push({ at: low, high: false });
      [up, high] = [true, i];
    } else if (up !== false && values[high] - value >= by) {
      found.push({ at: high, high: true });
      [up, low] = [false, i];
    }
  });
  if (values.length) found.push(up === false ? { at: low, high: false } : { at: high, high: true });
  return found;
}

/** From cold to hot: °C and its colour. The same by day and by night, as a line or a bar on either. */
const WARMTH: readonly (readonly [celsius: number, r: number, g: number, b: number])[] = [
  [-12, 134, 116, 240], [-2, 84, 134, 246], [6, 58, 164, 232], [12, 52, 180, 160], [18, 226, 176, 40], [26, 244, 134, 46], [34, 230, 72, 58],
];

/** The colour of a temperature. */
export function warmth(celsius: number): string {
  const last = WARMTH.length - 1;
  const next = WARMTH.findIndex(([from]) => celsius < from);
  if (next === 0) return `rgb(${WARMTH[0].slice(1).join(", ")})`;
  if (next < 0) return `rgb(${WARMTH[last].slice(1).join(", ")})`;
  const [a, b] = [WARMTH[next - 1], WARMTH[next]];
  const part = (celsius - a[0]) / (b[0] - a[0]);
  return `rgb(${[1, 2, 3].map((i) => Math.round(a[i] + (b[i] - a[i]) * part)).join(", ")})`;
}
