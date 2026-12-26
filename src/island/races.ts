// The tasks that were given to several agents at once (core/race.ts), kept in the island's own storage: only a convenience,
// so a full or missing one is no trouble.

import { raceOf, readRaces, withRace, type Race } from "../core/race";

const KEY = "nobi.races";

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let races = readRaces(read());

export function began(race: Race): void {
  races = withRace(races, race);
  try {
    localStorage.setItem(KEY, JSON.stringify(races));
  } catch {
    /* off or full */
  }
}

/** The task a session's folder belongs to, when several agents have it. */
export const raceAt = (folder: string): Race | null => raceOf(races, folder);
