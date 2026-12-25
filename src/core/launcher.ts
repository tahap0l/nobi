// Starting an agent from the island (src-tauri/src/launch.rs) and the git worktrees made for it
// (src-tauri/src/worktrees.rs): what the two sides tell each other.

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
