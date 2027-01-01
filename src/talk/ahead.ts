// A day of theirs that somebody mentions in a line (src/core/occasion.ts), whoever the line is for: the mascot, the notes,
// or somebody who can think. It is kept, and a chip under the answer says which day that is; its cross takes it back.
// Nothing of it goes out with a question.

import { dayKey } from "../core/agenda";
import { Bridge, IS_TAURI, type Occasion } from "../core/bridge";
import { forgetDay } from "../core/me-tell";
import { Me } from "../core/me";
import { mentioned, type Ahead, type Mention } from "../core/occasion";
import { State } from "../core/state";
import { capital, momentName } from "../core/when-said";
import { getLang } from "../i18n/core";
import { k } from "../i18n/talk";
import { keptChip } from "./does";

/** What `line` says of a day of theirs; null: nothing. It hears of none that it wouldn't speak of, or while it is to keep nothing. */
export function dayIn(line: string): Mention | null {
  const { buddy, saysDays, talkLevel, muse, museKeeps } = State.settings;
  const found = mentioned(line, new Date(), getLang(), Me.ahead());
  const ahead = buddy && saysDays && talkLevel !== "silent" && (!muse || museKeeps) ? found.ahead : null;
  return ahead || found.gone.length ? { ...found, ahead } : null;
}

/** A day of theirs, as they have mentioned it (occasion.ts), is kept until it is over. `wished`: they were wished luck at once. */
async function tellDay(day: Ahead, wished: boolean): Promise<Occasion | null> {
  const ahead = Me.ahead().filter((one) => one.kind !== day.kind || one.date !== day.date);
  const id = Math.max(0, ...ahead.map((one) => one.id)) + 1;
  Me.heard(IS_TAURI ? await Bridge.meAhead(day, wished) : { ...Me.known(), ahead: [...ahead, { ...day, id, wished }].sort((a, b) => a.date.localeCompare(b.date)) });
  return Me.ahead().find((one) => one.kind === day.kind && one.date === day.date) ?? null;
}

/** Keeps the day, and lets go of those that are off. The chip for it, where there is one now. */
export async function keepDay({ ahead, gone }: Mention): Promise<HTMLElement | null> {
  for (const { id } of gone) await forgetDay(id);
  if (!ahead) return null;
  const isToday = ahead.date === dayKey(new Date());
  // Nobody is asked how somebody else's birthday was: today there is nothing left to keep of it.
  if (isToday && ahead.kind === "birthday") return null;
  const one = await tellDay(ahead, isToday);
  return one && keptChip(`${capital(momentName(one.date, one.time))} · ${k("k.muse.kept")}`, () => void forgetDay(one.id));
}
