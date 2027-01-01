// Who waits for the user in a window of its own: an agent that asks there, and one whose turn ended with a question nobody
// has read. Rust hears of them as soon as that changes (src-tauri/src/knock.rs), and the mascot may go there and knock.
// A request on a card isn't one of these: that is answered on the island.

import { asksYou } from "../core/attention";
import { Bridge } from "../core/bridge";
import { State, type Session } from "../core/state";

const waitsThere = (s: Session): boolean => s.state === "elsewhere" || (s.state === "question" && (s.fresh || !asksYou(s)));

/** The one that has waited longest comes first. */
export function whoWaits(): { session: string; since: number }[] {
  if (State.paused) return [];
  return State.sessions.filter(waitsThere).sort((a, b) => a.stateSince - b.stateSince).map((s) => ({ session: s.id, since: s.stateSince }));
}

let told = "";
/** Tells Rust, when it is another one than before. */
export function tellWhoWaits(): void {
  const waits = whoWaits();
  // While nobody waits it is all the same what else stands on the island.
  const pressing = waits.length > 0 && (State.approvals.length > 0 || !!State.waitingAsk);
  const next = JSON.stringify([waits, pressing]);
  if (next === told || (!told && !waits.length)) return;
  told = next;
  void Bridge.knockWaits(waits, pressing);
}

export function hearKnocks(): void {
  // Whoever waited when this page was loaded anew waits for nobody any more, as far as it knows.
  void Bridge.knockWaits([], false);
  State.subscribe(tellWhoWaits);
}
