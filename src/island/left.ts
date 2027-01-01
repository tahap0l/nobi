// Looks what sessions left running (running.rs) while somebody has them in front of them: every few seconds for as long
// as a session's page is open, now and then while the list is, and once as a turn ends, for the words that say so. At any
// other time nobody looks. How full the context of a session at work is by now is asked for along with it.

import { IslandBridge } from "../core/bridge";
import { lookAt, sameLefts, stillRunning } from "../core/left";
import { State, type Session } from "../core/state";
import { COMPACT_FROM } from "../ui/gauges";

/** Between two looks at a page, and at the list. */
const PAGE_MS = 2_500;
const LIST_MS = 10_000;

let busy = false;
let last = { what: "", at: -Infinity };

/** Looks at these once. What came of it is in their state, and told if it is news. */
export async function look(all: Session[]): Promise<void> {
  // What runs on another machine runs there.
  const sessions = all.filter((s) => !s.far);
  const seen = sessions.length ? await IslandBridge.sessionsLeft(sessions.map(lookAt)) : null;
  let news = false;
  seen?.forEach((left, i) => {
    const s = sessions[i];
    if (State.session(s.id) !== s || sameLefts(s.left, left)) return;
    s.left = left;
    news = true;
  });
  if (news) State.notify();
}

function every(what: string, wait: number, does: () => Promise<unknown>) {
  const now = performance.now();
  // Paused, nobody is watched.
  if (State.paused || busy || (last.what === what && now - last.at < wait)) return;
  last = { what, at: now };
  busy = true;
  void does().finally(() => { busy = false; });
}

/** This session's page is open: to be called as often as it is drawn. */
export function lookAtPage(s: Session) {
  if (s.far) return;
  every(s.id, PAGE_MS, async () => {
    await look([s]);
    if (!s.over || (s.usage?.context ?? 0) < COMPACT_FROM) return;
    const way = await IslandBridge.sessionCompacts(s.id);
    if (!way || s.compacts === way) return;
    s.compacts = way;
    State.notify();
  });
}

/** The list is open. Of a session at rest only what it left running can still change. */
export function lookAtList() {
  every("", LIST_MS, () => look(State.sessions.filter((s) => stillRunning(s) || (!s.agent && !s.over))));
}
