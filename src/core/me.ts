// What the mascot knows about the user, because they told it (src-tauri/src/me.rs): what to call them, their
// birthday, which program a word of theirs means, and the days that are ahead of them. Told it is by `me-tell.ts`,
// for the bubble and Settings.

import { Bridge, IS_TAURI, onEvent, type Known, type Occasion } from "./bridge";

let known: Known = { name: "", birthday: "", words: {} };
let loaded = false;
const listeners = new Set<() => void>();

export const Me = {
  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) return;
    void Bridge.meRead().then(Me.heard);
    void onEvent<Known>("me-changed", Me.heard);
  },
  /** Nothing in it: it knows nothing. */
  known: () => known,
  /** The days ahead that they have mentioned (occasion.ts). */
  ahead: (): readonly Occasion[] => known.ahead ?? [],
  heard(next: Known | null) {
    if (!next) return;
    known = next;
    for (const fn of listeners) fn();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

/** Whether it is their birthday ("05-29"). Who was born on 29 February has one every year (me.rs says the same). */
export function isBirthday(birthday: string, now: Date): boolean {
  const leap = new Date(now.getFullYear(), 1, 29).getMonth() === 1;
  const today = [now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  return (birthday === "02-29" && !leap ? "02-28" : birthday) === today;
}
