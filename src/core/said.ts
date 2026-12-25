// What scripts, jobs and agents say on the island (src-tauri/src/said.rs): a line (`nobi notify`), a question (`nobi
// ask`), and a line that fills up (`nobi progress`). Rust keeps them and says what stands there; this is how the
// island orders them. Everything in one but its numbers is somebody else's text.

export interface Said {
  id: number;
  kind: "notify" | "ask" | "progress";
  /** Who says it; "" where nobody can be named. */
  from: string;
  /** The folder it was said in, where that tells anything. */
  place: string;
  title: string;
  body: string;
  /** Since when, ms since the epoch; and when a question's time is over. */
  at: number;
  until: number;
  /** The answers to pick from; with none, and no `text`, it is a yes or no question. */
  options: string[];
  text: boolean;
  /** 0 to 100. */
  percent: number;
  /** The processes above it, nearest first: the way to its window. */
  parents: number[];
}

/** The user's answer, in Rust's words. */
export type SaidAnswer = { yes: boolean } | { option: number } | { text: string };

/** What Rust tells: all that stands there, and which of it is new, if the island is to say so. */
export interface SaidNews {
  all: Said[];
  news?: { id: number; sound: boolean | null; quiet: string | null };
}

/** The questions that wait, the oldest first: each has been told that it is on the island. */
export const questions = (all: readonly Said[]): Said[] => all.filter((s) => s.kind === "ask");

/** The question to put before the user: the oldest one they haven't set aside. */
export const atHand = (all: readonly Said[], later: ReadonlySet<number>): Said | null =>
  questions(all).find((s) => !later.has(s.id)) ?? null;

/** The one after `id`, round and round. */
export function nextOf(all: readonly Said[], id: number): Said | null {
  const waiting = questions(all);
  const at = waiting.findIndex((s) => s.id === id);
  return waiting[(at + 1) % waiting.length] ?? null;
}

/** The rows under the sessions: what still wants an answer, what moves, and what has been said, the latest first. */
export function rowsOf(all: readonly Said[]): Said[] {
  const latest = (kind: Said["kind"]) => all.filter((s) => s.kind === kind).reverse();
  return [...questions(all), ...latest("progress"), ...latest("notify")];
}

/** Lines the user hasn't had before their eyes yet: those after the last one they saw. */
export const unseen = (all: readonly Said[], seen: number): number =>
  all.filter((s) => s.kind === "notify" && s.id > seen).length;

/** The line that fills up which moved last, for the one place the pill has. */
export const filling = (all: readonly Said[]): Said | null => all.filter((s) => s.kind === "progress").pop() ?? null;

/** A name that is too long for its line, cut in its middle: a script is told by its ending as well. */
export function shortName(name: string, most = 28): string {
  const letters = Array.from(name);
  if (letters.length <= most) return name;
  const end = Math.floor(most * 0.4);
  return `${letters.slice(0, most - 1 - end).join("")}…${letters.slice(-end).join("")}`;
}

/** How many answers stand side by side: words that take more than a line look better with room. */
export function columnsFor(options: readonly string[]): "wide" | "half" | "" {
  const longest = Math.max(0, ...options.map((option) => Array.from(option).length));
  return longest > 42 ? "wide" : longest > 17 || options.length === 2 ? "half" : "";
}

/** A question whose time is nearly up says so, in seconds. */
export const LAST_SECONDS = 60;
export function secondsLeft(s: Said, now: number): number | null {
  const left = Math.ceil((s.until - now) / 1000);
  return left <= LAST_SECONDS ? Math.max(0, left) : null;
}
