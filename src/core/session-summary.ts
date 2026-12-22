// What a session did in its last turn, said in one line when it finishes:
// files changed, lines added and removed, tools run, requests answered and how
// long it took. Pure, and counted from what the island already saw: nothing is
// read from disk, stored or sent anywhere.

/** The session counters the summary reads. */
export interface TurnCounters {
  tools: number;
  approved: number;
  denied: number;
  automatic: number;
  /** Commands, edits and requests to other services that ran with nobody asked. */
  unasked: number;
  /** Files its commands deleted, as far as Nobi keeps them. */
  deleted: number;
}

/** A turn being counted: where the session's counters stood when it began, and the files it changed since. */
export interface Turn extends TurnCounters {
  at: number;
  files: Map<string, { added: number; removed: number }>;
}

export interface TurnSummary {
  ms: number;
  files: number;
  added: number;
  removed: number;
  tools: number;
  approved: number;
  denied: number;
  automatic: number;
  unasked: number;
  deleted: number;
}

/** The most files a turn tells apart; past it the count stops and the lines still add up. */
export const MAX_TURN_FILES = 500;
const OVERFLOW = "\u0000more";

const count = (n: unknown): number => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

export function startTurn(s: TurnCounters, now: number): Turn {
  return {
    at: now,
    tools: count(s.tools),
    approved: count(s.approved),
    denied: count(s.denied),
    automatic: count(s.automatic),
    unasked: count(s.unasked),
    deleted: count(s.deleted),
    files: new Map(),
  };
}

/** Adds one change to the turn; a file changed twice is one file. */
export function noteChange(turn: Turn, file: string, added: number, removed: number): void {
  const key = turn.files.has(file) || turn.files.size < MAX_TURN_FILES ? file : OVERFLOW;
  const prev = turn.files.get(key);
  turn.files.set(key, { added: (prev?.added ?? 0) + count(added), removed: (prev?.removed ?? 0) + count(removed) });
}

/** The turn so far. A counter that went back (an answer that never arrived is taken back) reads as zero. */
export function summariseTurn(turn: Turn, s: TurnCounters, now: number): TurnSummary {
  let added = 0;
  let removed = 0;
  for (const f of turn.files.values()) {
    added += f.added;
    removed += f.removed;
  }
  const since = (key: keyof TurnCounters) => Math.max(0, count(s[key]) - turn[key]);
  return {
    ms: Math.max(0, now - turn.at),
    files: turn.files.has(OVERFLOW) ? MAX_TURN_FILES : turn.files.size,
    added,
    removed,
    tools: since("tools"),
    approved: since("approved"),
    denied: since("denied"),
    automatic: since("automatic"),
    unasked: since("unasked"),
    deleted: since("deleted"),
  };
}

/** Whether there is anything to say: a turn that only talked gets no summary. */
export function hasWork(t: TurnSummary): boolean {
  return t.files + t.tools + t.approved + t.denied + t.automatic > 0;
}
