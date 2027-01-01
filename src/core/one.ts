// The one thing that today is for: no list beside the agenda, but its star ("important, first in its day") on a note of
// today. Said by word it takes the star from whatever had it, as it is one thing; the folded island and the bubble keep
// it in sight until it is ticked.

import { Agenda, dayKey } from "./agenda";
import { fresh, momentOf } from "./agenda-rules";
import type { AgendaItem } from "./bridge";
import { fold } from "./when";
import { getLang } from "../i18n/core";

/** It, where there is one that isn't done; of several that were given a star by hand the first. */
export const theOne = (now = new Date()): AgendaItem | undefined => Agenda.on(dayKey(now)).find((note) => note.star && !note.done);

/** And where it is done, that. */
export const theOneDone = (now = new Date()): AgendaItem | undefined => Agenda.on(dayKey(now)).find((note) => note.star && note.done);

/** From now on that is it. Gives the note, and the way back. */
export async function makeOne(text: string, time: string | null, now = new Date()): Promise<{ note: AgendaItem; back: () => Promise<void> }> {
  const today = dayKey(now);
  const flat = (words: string) => fold(words, getLang()).trim();
  const were = Agenda.on(today).filter((note) => note.star && !note.done);
  // What stands there already isn't written down twice.
  const there = Agenda.on(today).find((note) => !note.done && !note.repeat && flat(note.text) === flat(text));
  const note: AgendaItem = there ? { ...there, star: true, ...(time ? { time } : {}) } : { id: Agenda.newId(), text, date: today, time, done: false, star: true };
  await Agenda.put(fresh(note, momentOf(now)));
  for (const one of were) if (one.id !== note.id) await Agenda.put({ ...one, star: false });
  return {
    note,
    back: async () => {
      await (there ? Agenda.put(there) : Agenda.remove(note.id));
      for (const one of were) if (one.id !== note.id) await Agenda.put(one);
    },
  };
}
