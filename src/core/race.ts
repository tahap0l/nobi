// One task given to several agents at once, each in a worktree of its own: which of them belong together, and what stands
// beside what. Nobody is named the winner: what one of them doesn't tell is left open, and the user looks at the rest.

import { foldersOf, isFresh, isOwnFresh, ownOf, verdictOf, type Counts, type TurnResult, type Verdict } from "./result";
import type { Session } from "./state";

export interface Race {
  at: number;
  /** The project's own folder. */
  home: string;
  prompt: string;
  /** Who works where, by the worktree's name. */
  runs: { agent: string; name: string; tree: string }[];
}

const MOST = 12;

export function readRaces(text: string | null): Race[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    const isRun = (r: unknown): r is Race["runs"][number] => ["agent", "name", "tree"].every((key) => typeof (r as Record<string, unknown> | null)?.[key] === "string");
    return Array.isArray(all) ? all.filter((r): r is Race => typeof r?.at === "number" && typeof r?.home === "string" && typeof r?.prompt === "string" && Array.isArray(r?.runs) && r.runs.every(isRun)).slice(0, MOST) : [];
  } catch {
    return [];
  }
}

/** The newest first; an older one of a worktree whose name is given anew is over. */
export function withRace(races: readonly Race[], race: Race): Race[] {
  const taken = new Set(race.runs.map((run) => run.tree));
  return [race, ...races.filter((old) => old.home !== race.home || !old.runs.some((run) => taken.has(run.tree)))].slice(0, MOST);
}

const slashes = (path: string) => path.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();

/** The worktree of Nobi's a folder lies in: the project's folder, and its name. */
export function treeAt(folder: string): { home: string; tree: string } | null {
  const m = /^(.*?)[\\/]\.nobi[\\/]worktrees[\\/]([^\\/]+)/.exec(folder);
  return m && { home: m[1], tree: m[2] };
}

export function raceOf(races: readonly Race[], folder: string): Race | null {
  const at = treeAt(folder);
  return (at && races.find((race) => slashes(race.home) === slashes(at.home) && race.runs.some((run) => run.tree === at.tree))) || null;
}

/** One of them, as far as it can be told. */
export interface Entry {
  agent: string;
  tree: string;
  /** Its session, once it has one. */
  id: string | null;
  /** Null while it is at work. */
  verdict: Verdict | null;
  /** By the user's own check, and by its own test run: two things, never added up. Null: none, or none that still holds. */
  checked: { passed: boolean; counts: Counts | null } | null;
  own: { passed: boolean; counts: Counts | null } | null;
  files: number;
  added: number;
  removed: number;
  folders: string[];
  packages: number;
  /** Things that deserve a look. */
  notes: number;
  ms: number | null;
  cost: number | null;
}

export function entriesOf(race: Race, sessions: readonly Session[], notesOf: (r: TurnResult) => { kind: string; n: number }[]): Entry[] {
  return race.runs.map((run) => {
    const s = sessions.find((one) => { const at = treeAt(one.cwd) ?? treeAt(one.root); return at?.tree === run.tree && slashes(at.home) === slashes(race.home); });
    const none = { agent: run.name, tree: run.tree, id: s?.id ?? null, verdict: null, checked: null, own: null, files: 0, added: 0, removed: 0, folders: [], packages: 0, notes: 0, ms: null, cost: null };
    const r = s?.over ? s.result : null;
    if (!s || !r?.turned) return none;
    const said = r.ran.filter((ran) => (ran.outcome === "passed" || ran.outcome === "failed") && isFresh(r, ran));
    const last = said.find((ran) => ran.outcome === "failed") ?? said[said.length - 1];
    const mine = ownOf(r);
    const sum = (key: "added" | "removed") => r.turned!.files.reduce((n, file) => n + file[key], 0);
    const notes = notesOf(r);
    const now = s.usage?.costUsd ?? null;
    return {
      ...none, verdict: verdictOf(r),
      checked: last ? { passed: last.outcome === "passed", counts: last.counts && { passed: last.counts[0], failed: last.counts[1], skipped: last.counts[2] } } : null,
      own: mine?.kind === "test" && (mine.outcome === "passed" || mine.outcome === "failed") && isOwnFresh(r, mine) ? { passed: mine.outcome === "passed", counts: mine.counts } : null,
      files: r.turned.files.length + r.turned.more, added: sum("added"), removed: sum("removed"), folders: foldersOf(r.turned.files),
      packages: notes.filter((note) => note.kind === "package").reduce((n, note) => n + note.n, 0), notes: notes.filter((note) => note.kind !== "package").length,
      ms: r.ms, cost: r.costFrom !== null && now !== null && now >= r.costFrom ? now - r.costFrom : null,
    };
  });
}
