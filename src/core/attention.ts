// Which session needs its user most: the order of the island's list, and whom the
// pill shows. Pure, so that both agree and a test can say why.

import type { Session, SessionState } from "./state";

/**
 * What stands still until somebody answers comes first, then what went wrong,
 * then what is done and hasn't been looked at. A session at work needs nobody.
 */
const RANK: Record<SessionState, number> = {
  approval: 0, elsewhere: 1, question: 2, error: 3, ratelimit: 4, finished: 5, working: 6, thinking: 6, idle: 8,
};
/** Done, or failed, or it asked something as it ended, and the user has seen it. */
const SEEN = 7;

/** What a session's agent asked the person as its turn ended, until they answer; null while it works, and where it only told. */
export function asksYou(s: Session): string | null {
  return s.state === "question" && s.over ? (s.answer?.asks ?? null) : null;
}

export function rank(s: Session): number {
  const own = !s.fresh && (s.state === "error" || s.state === "finished" || asksYou(s)) ? SEEN : RANK[s.state];
  // Something it read gives it orders, or it goes around in circles: worth a look whatever it does.
  return s.traps.length || s.circle ? Math.min(own, RANK.error) : own;
}

/** Nothing goes on until its user has answered it. */
export const needsUser = (s: Session): boolean => rank(s) <= RANK.question;

/** Nothing goes on, and nothing is asked: it takes less room in the list. */
export function rests(s: Session): boolean {
  const r = rank(s);
  return r === RANK.finished || r >= SEEN;
}

/** Sorts sessions by how much they need their user. */
export function byNeed(a: Session, b: Session): number {
  const r = rank(a);
  const apart = r - rank(b);
  if (apart) return apart;
  // The one that has waited longest.
  if (r <= RANK.ratelimit) return a.stateSince - b.stateSince;
  // The latest news.
  if (r === RANK.finished) return b.stateSince - a.stateSince;
  // They are heard from every second: in the order they began, no row changes places under the mouse.
  if (r === RANK.working) return a.startedAt - b.startedAt;
  return b.lastEventAt - a.lastEventAt;
}

/** The sessions whose agent asks in a window of its own: nothing on the island can answer them. */
export function askingElsewhere(sessions: Session[]): Session[] {
  return sessions.filter((s) => s.state === "elsewhere").sort((a, b) => a.stateSince - b.stateSince);
}
