// Starting an agent from the island (src-tauri/src/launch.rs) and the git worktrees made for it
// (src-tauri/src/worktrees.rs): what the two sides tell each other.

import { lastPathComponent } from "./state";

/** Whose worktree a session works in: the project's name, and its own. */
export interface TreeName {
  of: string;
  name: string;
}

/** `shop-next` beside `shop` is only `next`: the project's name stands before it anyway. */
export function treeName(of: string, name: string): TreeName {
  const own = name.startsWith(of) ? /^[-_. ]+(.+)$/.exec(name.slice(of.length))?.[1] : null;
  return { of, name: own ?? name };
}

/** Where a tool keeps a project's worktrees in its folder. */
const INSIDE = /^(.*?)[\\/]\.(?:nobi|claude|qwen)[\\/]worktrees[\\/]([^\\/]+)(.*)$/;

/** The worktree a folder lies in, as far as its path says. Of any other place the relay tells (`names_of` in hook/src/main.rs). */
export function treeIn(folder: string): TreeName | null {
  const [, home, name] = INSIDE.exec(folder) ?? [];
  const of = lastPathComponent(home ?? "");
  return of ? treeName(of, name) : null;
}

/** The project's own folder for one in such a worktree (`at_home` in src-tauri/src/worktrees.rs); any other as it is. */
export function atHome(folder: string): string {
  const [, home, , below] = INSIDE.exec(folder) ?? [];
  return home ? home + below : folder;
}

/** An agent on this computer that can be started from here. */
export interface LaunchAgent {
  /** As in Settings: `AgentProvider`, or `claude`. */
  id: string;
  name: string;
}

/** A folder an agent may start in, as far as a worktree of its own goes. */
export interface LaunchPlace {
  /** The project's own folder: what the user chooses is remembered by it. */
  home: string;
  /** The branch or commit a new worktree begins with. */
  from: string;
  /** Files with changes in no commit; null where there are too many to count. */
  changes: number | null;
  /** Files with settings of this computer's that git doesn't have, from the project's folder. */
  settings: string[];
  /** Those Nobi made there that are there still. */
  left: Worktree[];
}

/** A worktree that Nobi made. */
export interface Worktree {
  path: string;
  name: string;
  branch: string;
  /** The agent it was made for, by its id. */
  agent: string;
  at: number;
  /** It goes by itself once nobody works in it any more. */
  leaves: boolean;
}

/** A file that goes along with the first message. */
export interface LaunchFile {
  id: string;
  name: string;
  what: "picture" | "folder" | "file";
}

export interface LaunchWish {
  folder: string;
  prompt: string;
  agent: string;
  /** In a worktree of its own. */
  tree: boolean;
  /** What comes along into it that git doesn't have. */
  along: { settings: boolean; changes: boolean };
  /** What the task is to keep to (bounds.rs). */
  bounds?: import("./bounds").Bounds;
}

/** What came of giving a worktree back. */
export type GivenBack =
  /** It is gone. `branch` has commits nobody else has, so it stays; `kept`: what brings the rest back (`undoRestore`). */
  | { is: "gone"; branch: string; commits: number; kept: string | null }
  /** This would go with it. `print` is the yes to it; `keptDays`: for so long it can come back. */
  | { is: "asks"; files: string[]; more: number; print: string; keptDays: number }
  /** Somebody works in it. It goes when they are done. */
  | { is: "waits"; who: string };

/** One that was to go has gone, or stays after all as there is more in it by now. */
export interface WorktreeLeft {
  path: string;
  name: string;
  gone: boolean;
  branch: string;
  commits: number;
  kept: string | null;
}

// ── What was chosen last ─────────────────────────────────────────────────────

/** Where in a project an agent works: in a new worktree, in the checkout itself, or in a worktree that is there, by its path. */
export type Where = "new" | "here" | { path: string };

/** What the user has chosen for a project, kept by its folder. */
export interface Habit {
  /** Agents work in the checkout itself there. */
  here?: boolean;
  /** Files with settings that come along into a new worktree, by their names: one that turns up later isn't among them. */
  along?: string[];
}

/** So many projects are remembered, the last one used first. */
const MOST_HABITS = 40;

export function readHabits(stored: string | null): Map<string, Habit> {
  const habits = new Map<string, Habit>();
  try {
    const all: unknown = JSON.parse(stored ?? "[]");
    for (const [home, habit] of Array.isArray(all) ? (all as [unknown, Habit | null][]) : []) {
      if (typeof home !== "string" || typeof habit !== "object" || !habit) continue;
      const along = Array.isArray(habit.along) ? habit.along.filter((name) => typeof name === "string") : [];
      habits.set(home, { here: habit.here === true, along });
    }
  } catch {
    /* nothing that can be read: as if nothing had been chosen */
  }
  return habits;
}

export function withHabit(habits: ReadonlyMap<string, Habit>, home: string, now: Habit): Map<string, Habit> {
  const others = [...habits].filter(([other]) => other !== home);
  return new Map([[home, { ...habits.get(home), ...now }] as const, ...others].slice(0, MOST_HABITS));
}

/** Whether all that is offered to come along is what the user has said may. */
export const comesAlong = (settings: readonly string[], habit: Habit | undefined): boolean =>
  settings.length > 0 && settings.every((name) => habit?.along?.includes(name));

/** Those of Nobi's worktrees where no session is at work, the newest first. */
export function idleTrees(left: readonly Worktree[], sessions: readonly { cwd: string }[]): Worktree[] {
  const under = (folder: string, tree: string) => folder === tree || folder.startsWith(`${tree}/`) || folder.startsWith(`${tree}\\`);
  return left.filter((tree) => !sessions.some((s) => under(s.cwd, tree.path))).sort((a, b) => b.at - a.at);
}

/**
 * Whether what `agent` does shows on the island. `hooks`: who is connected, null where nobody knows; of the agents that
 * came later it names only those that are.
 */
export const showsHere = (agent: string, hooks: object | null): boolean =>
  !hooks || (hooks as Record<string, boolean | undefined>)[agent] === true;
