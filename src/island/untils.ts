// An agent that somebody waits for ("tell me when shop-web is done", src/core/until.ts): the island has the sessions
// before it, and tells Rust when one of them is done, asks something or has failed. Nothing is looked at while nobody waits.

import { Bridge } from "../core/bridge";
import { State, type Session } from "../core/state";
import type { Until } from "../core/until";
import { Untils } from "../core/untils";

const HOW: Partial<Record<Session["state"], string>> = { finished: "", question: "asks", elsewhere: "asks", error: "failed" };

/** The session that `one` waited for, if it has come to an end since. */
export const isOver = (one: Until, sessions: readonly Session[]): Session | undefined =>
  one.what.of !== "agent" ? undefined : sessions.filter((s) => HOW[s.state] !== undefined && s.stateSince >= one.since && (one.what.of === "agent" && (!one.what.name || s.name === one.what.name)))
    .sort((a, b) => a.stateSince - b.stateSince)[0];

/** Those that Rust has been told of, and hasn't taken off the list yet. */
const told = new Set<number>();

export function lookWhoIsDone(): void {
  const all = Untils.all();
  for (const id of told) if (!all.some((one) => one.id === id)) told.delete(id);
  for (const one of all) {
    const session = told.has(one.id) ? undefined : isOver(one, State.sessions);
    if (!session) continue;
    told.add(one.id);
    void Bridge.untilOver(one.id, HOW[session.state]!, session.name);
  }
}

export function watchAgents(): void {
  Untils.load();
  Untils.subscribe(lookWhoIsDone);
  State.subscribe(lookWhoIsDone);
}
