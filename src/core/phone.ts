// Work from the phone: what it is told of what only the island's page knows (src-tauri/src/phone/work.rs asks for it at that
// moment, cleans and masks it, and cuts it). A session goes by its project's name. Its title, and its worktree, are called
// after what somebody has written, and stay here.

import { asksYou } from "./attention";
import type { Habit } from "./launcher";
import type { TurnFile } from "./result";
import type { FileChange, Session } from "./state";

/** How one stands. `elsewhere`: its agent asks in a window of its own, and nothing that is written may come between. */
export type Is = "works" | "waits" | "asks" | "elsewhere" | "done" | "failed" | "idle";

export interface DeskSession {
  id: string;
  name: string;
  /** What its agent is called. */
  agent: string;
  is: Is;
  /** The same in words, and what came of its turn. */
  stands: string;
  /** What its agent said last, or asks. */
  says: string;
  /** A turn runs that can be stopped from here. */
  stops: boolean;
  pictures: { id: string; file: string }[];
}

/** All there is to know for whoever works from there. */
export interface Desk {
  paused: boolean;
  sessions: DeskSession[];
  /** What is left of the plans, a line each. */
  limits: string[];
  /** What starts later, a line each. */
  planned: string[];
  /** The projects an agent can be started in, and whom: as the launcher has them. */
  places: { folder: string; name: string }[];
  agents: { id: string; name: string }[];
  last: string;
  habits: [home: string, habit: Habit][];
}

/** A file a session has changed; `diff`: there are lines to show of it. */
export interface Changed {
  file: string;
  added: number;
  removed: number;
  diff: boolean;
}

/** Once `done` is, and after `most` milliseconds all the same: whoever asks from there waits for an answer. */
export const within = (done: Promise<unknown>, most: number): Promise<unknown> =>
  Promise.race([done.catch(() => null), new Promise((over) => setTimeout(over, most))]);

/** `waits`: a request of its agent's waits here for an answer. */
export function howItIs(s: Session, waits: boolean): Is {
  if (s.state === "elsewhere") return "elsewhere";
  if (waits) return "waits";
  switch (s.state) {
    case "approval": return "waits";
    case "question": return "asks";
    case "finished": return "done";
    case "error":
    case "ratelimit": return "failed";
    case "idle": return "idle";
    case "thinking":
    case "working": return "works";
  }
}

/** What its agent said last: what it asks, why it failed, or its words as the turn ended. */
export const saysLast = (s: Session): string =>
  asksYou(s) !== null ? (s.answer?.text ?? "") : s.failure || s.answer?.text || "";

/**
 * Which one of its project each session is, for as long as it is there: a name that has been read on a phone doesn't pass
 * to another. `before`: as it was the last time.
 */
export function numbered(all: readonly { id: string; project: string }[], before: ReadonlyMap<string, number>): Map<string, number> {
  const taken = new Set<string>();
  const now = new Map<string, number>();
  const take = (id: string, project: string, no: number) => {
    taken.add(`${no} ${project}`);
    now.set(id, no);
  };
  for (const { id, project } of all) {
    const no = before.get(id);
    if (no !== undefined && !taken.has(`${no} ${project}`)) take(id, project, no);
  }
  for (const { id, project } of all) {
    if (now.has(id)) continue;
    let no = 1;
    while (taken.has(`${no} ${project}`)) no++;
    take(id, project, no);
  }
  return now;
}

const slashes = (path: string): string => path.replace(/\\/g, "/");

/** A file as its project knows it; one from outside goes by its name alone. */
export function nameIn(root: string, file: string): string {
  const [at, home] = [slashes(file), slashes(root).replace(/\/+$/, "")];
  const isWhole = at.startsWith("/") || /^[A-Za-z]:\//.test(at);
  if (!isWhole) return at.replace(/^\.\//, "");
  if (home && at.toLowerCase().startsWith(`${home.toLowerCase()}/`)) return at.slice(home.length + 1);
  return at.split("/").pop() ?? at;
}

interface Its extends Changed {
  lines: string;
}

/** What its last turn changed, as git has it; where nobody has looked, what its agent's tools have told. */
function its(s: Session): Its[] {
  const turned: readonly TurnFile[] = s.result?.turned?.files ?? [];
  const all: readonly (TurnFile | FileChange)[] = turned.length ? turned : s.changes;
  const seen = new Set<string>();
  return all.flatMap(({ file, added, removed, diff }) => {
    const name = nameIn(s.root || s.cwd, file);
    // Two of one name from outside: a press on it couldn't say which.
    const lines = seen.has(name) ? "" : diff;
    seen.add(name);
    return name ? [{ file: name, added, removed, diff: !!lines.trim(), lines }] : [];
  });
}

/** So many are told of: a phone shows a dozen of them. */
const MOST = 200;

export const changedIn = (s: Session): Changed[] => its(s).slice(0, MOST).map(({ lines: _, ...one }) => one);

/** The lines of one of them, by the name it was told by. */
export const diffIn = (s: Session, file: string): string => its(s).find((one) => one.file === file)?.lines ?? "";
