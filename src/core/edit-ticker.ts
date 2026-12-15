// The live edit ticker: the folded island names the file a session just
// changed, with the lines it added and removed, for a few seconds. Display
// only — it never opens the island and never outranks a waiting request.

/** How long one edit stays on the pill. */
export const TICK_MS = 4000;

export interface Tick {
  /** The file's name, without its folders. */
  file: string;
  /** The session that made the edit. */
  session: string;
  added: number;
  removed: number;
  created: boolean;
  until: number;
}

export interface TickLine {
  /** What the pill says before the counts. */
  label: string;
  added: string;
  removed: string;
}

/**
 * The pill's line for a tick, or null once it has run out. The session is
 * named only when more than one is running: with one there is nothing to tell
 * apart. `created` is the wording for a new file, with `{file}` in it.
 */
export function tickLine(tick: Tick | null, now: number, sessions: number, created: string): TickLine | null {
  if (!tick || tick.until <= now || !tick.file) return null;
  // A function, so a `$&` in the file's name stays what it is.
  const file = tick.created ? created.replace("{file}", () => tick.file) : tick.file;
  const who = sessions > 1 && tick.session ? `${tick.session} · ` : "";
  // A new file removes nothing: "−0" would only be noise.
  const removed = tick.created && !(tick.removed > 0) ? "" : `−${count(tick.removed)}`;
  return { label: `✎ ${who}${file}`, added: `+${count(tick.added)}`, removed };
}

function count(n: number): string {
  return String(Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
}
