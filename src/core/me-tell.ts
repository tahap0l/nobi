// What the user tells the mascot of themselves: in its bubble, and in Settings.

import { Bridge, IS_TAURI, type Known } from "./bridge";
import { Me } from "./me";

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

/** That one is none of its business any more. */
export async function forgetDay(id: number): Promise<void> {
  Me.heard(IS_TAURI ? await Bridge.meAheadForget(id) : { ...Me.known(), ahead: Me.ahead().filter((one) => one.id !== id) });
}
