// An answer about the user's screen, step by step: what to do, and where that is in the picture that went along. The
// bubble shows one step at a time (src/talk/steps.ts), and the place on the screen itself (src-tauri/src/point.rs).
//
// Every maker's models say a place in a way of their own; Rust has turned that into one (src-tauri/src/mind/places.rs):
// a line behind the step it belongs to, `::point {"at":[left,top,right,bottom],"off":[across,down],"name":"…"}`, in
// parts of the picture. Whatever is wrong with such a line, the words stay: then it is an answer like any other.

import type { Part } from "./look";

/** Where something is in a picture, in parts of its width and height. */
export interface Spot {
  at: readonly [left: number, top: number, right: number, bottom: number];
  /** So far off each of them may be. */
  off: readonly [across: number, down: number];
  /** What the thing is called, or "". */
  name: string;
}

export interface Step {
  say: string;
  spot: Spot | null;
}

export interface Steps {
  /** What is said before the first one, or "". */
  before: string;
  steps: Step[];
}

const MARK = "::point";
/** More than anybody goes along with. */
const MOST = 12;

const isPart = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;

/** The place a line says; null when it says none, undefined when it is a line like any other. */
export function spotIn(line: string): Spot | null | undefined {
  const t = line.trim();
  if (!t.startsWith(MARK)) return undefined;
  let said: { at?: unknown; off?: unknown; name?: unknown };
  try {
    said = JSON.parse(t.slice(MARK.length)) as typeof said;
  } catch {
    return null;
  }
  const { at, off, name } = said ?? {};
  if (!Array.isArray(at) || at.length !== 4 || !at.every(isPart) || at[2] <= at[0] || at[3] <= at[1]) return null;
  if (!Array.isArray(off) || off.length !== 2 || !off.every(isPart)) return null;
  return { at: at as unknown as Spot["at"], off: off as unknown as Spot["off"], name: typeof name === "string" ? name : "" };
}

/** The answer without its places: what is read, and what is told on. */
export const withoutSpots = (text: string): string => text.split("\n").filter((line) => spotIn(line) === undefined).join("\n");

const NUMBERED = /^ {0,3}\d{1,2}[.)]\s+(?=\S)/;
const BULLET = /^ {0,1}[-*•]\s+(?=\S)/;

/** The answer as steps; null when it says no place at all. */
export function readSteps(answer: string): Steps | null {
  const lines = answer.split("\n").filter((line) => !line.trim().startsWith("::do"));
  const begins = lines.some((line) => NUMBERED.test(line)) ? NUMBERED : BULLET;
  const before: string[] = [];
  const steps: { say: string[]; spots: Spot[] }[] = [];
  const loose: Spot[] = [];
  for (const line of lines) {
    const now = steps[steps.length - 1];
    const spot = spotIn(line);
    if (spot) (now?.spots ?? loose).push(spot);
    if (spot !== undefined) continue;
    const begin = begins.exec(line);
    if (begin) steps.push({ say: [line.slice(begin[0].length)], spots: [] });
    else (now?.say ?? before).push(line);
  }
  const all = [...loose, ...steps.flatMap((step) => step.spots)];
  if (!all.length) return null;
  const words = (of: string[]) => of.join("\n").trim();
  // No list: what is said is one step, and each further place one of its own, by its name.
  if (!steps.length) {
    const more = all.slice(1).filter((spot) => spot.name).map((spot): Step => ({ say: `**${spot.name.replace(/[*_`]/g, "")}**`, spot }));
    return { before: "", steps: [{ say: words(before), spot: all[0] }, ...more].slice(0, MOST) };
  }
  const read = steps.map((step): Step => ({ say: words(step.say), spot: step.spots[0] ?? null }));
  if (loose.length || steps.some((step) => step.spots.length > 1)) deal(all, read);
  return { before: words(before), steps: read.slice(0, MOST) };
}

/** Some say all the places at once, at the end: each goes to the step that has its name in it, or to the next without one. */
function deal(spots: Spot[], steps: Step[]): void {
  for (const step of steps) step.spot = null;
  const low = (text: string) => text.toLowerCase().replace(/[*_`"“”'‘’]/g, "");
  const free = (is: (step: Step) => boolean) => steps.find((step) => !step.spot && is(step));
  const rest = spots.filter((spot) => {
    const step = spot.name ? free((step) => low(step.say).includes(low(spot.name))) : undefined;
    if (step) step.spot = spot;
    return !step;
  });
  for (const spot of rest) {
    const step = free(() => true);
    if (step) step.spot = spot;
  }
}

/** The same place in the whole picture, of which only `part` went along. */
export const inWhole = ({ at, off, name }: Spot, part: Part): Spot => ({
  at: [part.x + at[0] * part.w, part.y + at[1] * part.h, part.x + at[2] * part.w, part.y + at[3] * part.h],
  off: [off[0] * part.w, off[1] * part.h],
  name,
});
