// What a line of Nobi's begins with: "✓ nobi finished", "✎ main.ts", "» and update the docs". The lines are text, as the
// notifications, the history and the tests have them, and a letter like that comes from whatever font has it, on a line
// and in a weight of its own. Where the island shows them, its own icons stand there instead.

import { h, icon } from "./dom";

/** The icons themselves; the steps on a session's page have some more (session-steps.ts). */
export const SIGNS = {
  write: "M4 20l1-4.5L16 4.5l3.5 3.5-11 11zM13.5 7l3.5 3.5",
  said: "M4.5 5h15v11h-8.5L6.5 20v-4h-2z",
  done: "M5 12.5l4.5 4.5L19 7.5",
  stopped: "M7 7h10v10H7z",
  failed: "M17.5 6.5l-11 11M6.5 6.5l11 11",
  risky: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  late: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M9.5 2h5M18.5 5.5l1 1",
  refused: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM5.8 5.8l12.4 12.4",
  again: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4.2h-4.2",
  paused: "M9 6v12M15 6v12",
  full: "M9 9h10v11H9zM5 15V4h10",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  news: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 3v4M17 5h4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
} as const;

export type Sign = keyof typeof SIGNS;

const LETTERS: Record<string, Sign> = {
  "✎": "write", "»": "said", "✓": "done", "■": "stopped", "✗": "failed", "⚠": "risky", "⏳": "late", "⏱": "timer", "⛔": "refused",
  "↻": "again", "⏸": "paused", "⧉": "full", "♪": "music", "☾": "moon", "✦": "news",
};

/** The sign a line begins with, and its words without the letter that stands for it. */
export function signOf(line: string): { sign: Sign | null; text: string } {
  const at = line.indexOf(" ");
  const letter = line.slice(0, at);
  if (at < 1 || !Object.prototype.hasOwnProperty.call(LETTERS, letter)) return { sign: null, text: line };
  return { sign: LETTERS[letter], text: line.slice(at + 1) };
}

const shown = new WeakMap<HTMLElement, string>();

/** Writes a line into `el`, its sign as an icon as high as the letters. Nothing is touched while it says the same. */
export function sayIn(el: HTMLElement, line: string, size = 13): void {
  if (shown.get(el) === line) return;
  shown.set(el, line);
  const { sign, text } = signOf(line);
  if (!sign) el.textContent = text;
  else el.replaceChildren(h("span", { class: "sign", "aria-hidden": "true" }, icon(SIGNS[sign], size)), text);
}
