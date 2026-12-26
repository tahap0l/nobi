// The bounds of a task (src-tauri/src/bounds.rs): where it is to keep to, what it leaves alone, what it asks about, and
// how long it may take. They add questions, and take none away.

export interface Bounds {
  only: string[];
  keep: string[];
  /** It asks before it goes to the network, and before a command that is none of the project's checks. */
  network: boolean;
  commands: boolean;
  /** 0: as long as it takes. */
  minutes: number;
}

export const NO_BOUNDS: Bounds = { only: [], keep: [], network: false, commands: false, minutes: 0 };
/** What a press on the time goes through. */
export const MINUTES = [0, 15, 30, 60, 120] as const;

/** "src/login, tests/login" and one a line: names, each once. */
export const namesIn = (line: string): string[] => [...new Set(line.split(/[,;\n]+/).map((name) => name.trim()).filter(Boolean))].slice(0, 20);

export const isBound = (b: Bounds): boolean => b.only.length + b.keep.length + b.minutes > 0 || b.network || b.commands;
/** How many things it says. */
export const boundsCount = (b: Bounds): number => b.only.length + b.keep.length + Number(b.network) + Number(b.commands) + Number(b.minutes > 0);

export const nextMinutes = (now: number): number => MINUTES[(MINUTES.indexOf(now as (typeof MINUTES)[number]) + 1) % MINUTES.length];
