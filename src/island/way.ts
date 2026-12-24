// Out of the way: what the folded island is, by what lies below it. A pill where it covers nothing, small over
// somebody's page, and over tabs and buttons a line of three pixels that lets every click through. What waits for
// the user is never less than the small form, whatever lies below. What does lie there Rust says
// (src-tauri/src/way.rs); this is the one place where it is weighed.

import type { AppRule, Settings } from "../core/settings-model";

/** `island-way`: what lies below the pill, and who is in front. */
export interface Below {
  /** Nothing, a window's page, or its upper or lower end: tabs, a title, buttons, a line to type in. */
  below: "nothing" | "content" | "end";
  /** Something fills the whole display: a film, a game, a talk. */
  film: boolean;
  /** What the user has said of the program in front; null: nothing. */
  rule: AppRule["how"] | null;
}

export const NOTHING_BELOW: Below = { below: "nothing", film: false, rule: null };

/** The user wants no card by itself while this program is in front: a request is folded, and in sight. */
export const isShy = ({ rule }: Below): boolean => rule === "small" || rule === "hide";

export interface Facts extends Below {
  over: Settings["islandOver"];
  /** Something waits for the user: a request, a reminder, a meeting, an agent at their mouse, a watch that is off. */
  waits: boolean;
  /** The user is at it: the pointer is on it or has called it, somebody speaks, a file is held over it, or it answers them. */
  called: boolean;
  /** The user has sent it away, and nobody has called it since. */
  sent: boolean;
  /** An agent is done, or has failed, a moment ago. */
  news: boolean;
  /** Something goes on. */
  busy: boolean;
  /** With nothing going on it steps back into the edge. */
  rests: boolean;
  /** It floats: there is no edge to look at. */
  free: boolean;
}

/** `small`: the mascot's head and a number. `line`, `dot`: what is left of it at its edge, and in the open. `none`: nothing to be seen. */
export type Form = "pill" | "small" | "line" | "dot" | "none";

const SMALLER: readonly Form[] = ["none", "dot", "line", "small", "pill"];

/** Always there while this program is in front, or everywhere. */
const isInFront = ({ rule }: Below, over: Settings["islandOver"]): boolean => (rule === "stay" ? "front" : over) === "front";

/** Whether it may be in somebody's way where it is: a wheel turned over the folded island means the page below it. */
export const gives = (way: Below, over: Settings["islandOver"]): boolean => !isInFront(way, over) && (way.below !== "nothing" || way.film);

export function form(f: Facts): Form {
  // First of all, for the pointer is still on it then.
  if (f.sent) return f.waits ? "small" : f.free && !f.film ? "dot" : "none";
  if (f.called) return "pill";
  const front = isInFront(f, f.over);
  const shy = isShy(f);
  const bare = f.below === "nothing" && !f.film;
  if (f.waits) return !shy && (front || bare) ? "pill" : "small";
  if (f.rule === "hide") return "none";
  const most = (form: Form): Form => (f.rule === "small" && SMALLER.indexOf(form) > SMALLER.indexOf("small") ? "small" : form);
  /** Out of the way of tabs and buttons, and still to be seen. */
  const line: Form = f.free ? "dot" : "line";
  // With nothing to say, a free one leaves something to find it by.
  const away: Form = f.free ? "dot" : "none";
  if (front) return most(f.news || f.busy || !f.rests ? "pill" : away);
  if (f.film) return "none";
  if (f.news) return most(f.below === "end" ? line : "pill");
  if (f.over === "needed") return "none";
  if (f.busy || !f.rests) return most(bare ? "pill" : f.below === "content" ? "small" : line);
  return away;
}

/** Whether there is anything to choose for it over other windows. In a Wayland session it sees those of X11 programs
 *  alone, and over all others it is always there. Whoever wants it only when needed can still say otherwise. */
export const hasSay = (over: Settings["islandOver"], wayland: boolean): boolean => !wayland || over === "needed";

/** What shows as the island itself; the rest is drawn in the strip that a hidden one leaves. */
export const isOut = (form: Form): boolean => form === "pill" || form === "small";
