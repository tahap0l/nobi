// What the user tells the mascot of themselves: in its bubble, and in Settings.

import { Bridge, IS_TAURI, type Known, type Occasion } from "./bridge";
import { Me } from "./me";
import type { Ahead } from "./occasion";

type What = "name" | "birthday" | "word";

/** What Rust makes of it, for the browser preview. */
function told(what: What, value: string, word = ""): Known {
  const known = Me.known();
  if (what !== "word") return { ...known, [what]: value };
  const { [word]: _, ...words } = known.words;
  return { ...known, words: value ? { ...words, [word]: value } : words };
}

/** What to call them, their birthday ("05-29"), or which program a `word` of theirs means; "" forgets it. */
export async function tellMe(what: What, value: string, word?: string): Promise<void> {
  Me.heard(IS_TAURI ? await Bridge.meTell(what, value, word) : told(what, value, word));
}

/** A day of theirs, as they have mentioned it (occasion.ts), is kept until it is over. `wished`: they were wished luck at once. */
export async function tellDay(day: Ahead, wished: boolean): Promise<Occasion | null> {
  const ahead = Me.ahead().filter((one) => one.kind !== day.kind || one.date !== day.date);
  const id = Math.max(0, ...ahead.map((one) => one.id)) + 1;
  Me.heard(IS_TAURI ? await Bridge.meAhead(day, wished) : { ...Me.known(), ahead: [...ahead, { ...day, id, wished }].sort((a, b) => a.date.localeCompare(b.date)) });
  return Me.ahead().find((one) => one.kind === day.kind && one.date === day.date) ?? null;
}

/** That one is none of its business any more. */
export async function forgetDay(id: number): Promise<void> {
  Me.heard(IS_TAURI ? await Bridge.meAheadForget(id) : { ...Me.known(), ahead: Me.ahead().filter((one) => one.id !== id) });
}
