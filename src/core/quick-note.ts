// A note for the agenda as it is typed in one line: "16:00 Call the bank", "Call the
// bank 4pm", "@9 stand-up". The time may stand at either end.

import { readClockTime } from "./clock-time";

export interface QuickNote {
  text: string;
  /** "HH:MM", or null when it names none. */
  time: string | null;
}

/**
 * What reads as a time without a doubt. A bare number doesn't ("9 eggs"), and with a
 * dot only a first word does ("14.30 Toplantı"): "pay 12.50" is money.
 */
const SURE = /^(?:\d{1,2}:\d{2}(?:\s?[ap]\.?m\.?)?|\d{1,2}\s?[ap]\.?m\.?|@\d{1,2}(?:[:.]\d{2})?)$/i;
const DOTTED = /^\d{1,2}\.\d{2}$/;

const timeOf = (word: string, first: boolean): string | null =>
  SURE.test(word) || (first && DOTTED.test(word)) ? readClockTime(word.replace(/^@/, "")) || null : null;

export function readNote(raw: string): QuickNote {
  const text = raw.replace(/\s+/g, " ").trim();
  // "2 pm" is two words.
  for (const [rule, first] of [[/^(\S+ [ap]\.?m\.?)(?= )\s*(.+)$/i, true], [/^(\S+)\s+(.+)$/, true]] as const) {
    const m = rule.exec(text);
    const time = m && timeOf(m[1], first);
    if (m && time) return { text: m[2], time };
  }
  for (const rule of [/^(.+)\s(\S+ [ap]\.?m\.?)$/i, /^(.+)\s(\S+)$/]) {
    const m = rule.exec(text);
    const time = m && timeOf(m[2], false);
    if (m && time) return { text: m[1], time };
  }
  return { text, time: null };
}

/** A time that has just been typed at the start, and the text after it: it becomes a chip of its own. */
export function leadingTime(raw: string): { time: string; rest: string } | null {
  const m = /^\s*(\S+(?: [ap]\.?m\.?)?)\s+(.*)$/is.exec(raw);
  const time = m && timeOf(m[1], true);
  return m && time ? { time, rest: m[2] } : null;
}
