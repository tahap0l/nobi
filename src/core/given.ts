// What the user gives the mascot, a file or a text he copied, and what can be done with it. The
// bubble shows it (src/talk/given.ts), and Rust reads the files (src-tauri/src/given.rs).
//
// Most likely somebody else wrote it. Whoever answers is told so; nothing is looked up on the web
// beside it, and an answer about it offers no address and no program (mind.ts `isStrange`).

import { givenPart, reminder, today, type Along } from "./mind";
import type { Mind } from "./bridge";

/** A file as Rust tells of it (given.rs `Told`): where it lies isn't said. */
export interface GivenFile {
  id: string;
  name: string;
  kind: "picture" | "pdf" | "text" | "folder" | "other";
  size: number;
  /** So many more came with it. */
  more: number;
}

/** The most of a text that goes along, in bytes (given.rs MOST_TEXT), and the largest PDF and other file. */
export const MOST_TEXT = 90_000;
export const MOST_PDF = 7_000_000;
export const MOST_FILE = 50_000_000;
/** Where the answer is a text as long as the one that was given, so much of it is enough for a bubble. */
const MOST_WRITTEN = 16_000;

/** What can be done with it at a press. */
export type Errand = "what" | "how" | "wants" | "points" | "watch" | "words" | "translate" | "fix" | "shorter" | "explain";

/** These give back a finished text, to be copied as it is. They take little thought. */
const WRITES: ReadonlySet<Errand> = new Set(["words", "translate", "fix", "shorter"]);
export const isWriting = (errand: Errand): boolean => WRITES.has(errand);

const LETTERS = /\.(?:pdf|docx|docm|dotx|odt)$/i;

/** What is offered for it, the likeliest first. `what`: a file by its kind and name, a text that was pasted, or the screen. */
export function errandsFor(what: Pick<GivenFile, "kind" | "name"> | "pasted" | "screen"): Errand[] {
  if (what === "pasted") return ["fix", "translate", "shorter", "explain"];
  if (what === "screen") return ["what", "how", "words", "translate"];
  if (what.kind === "picture") return ["what", "words", "translate", "watch"];
  if (what.kind === "pdf" || LETTERS.test(what.name)) return ["wants", "points", "watch", "translate"];
  return what.kind === "text" ? ["what", "points", "translate", "watch"] : [];
}

/** Whether `mind` can look at such a file (mind.rs `Who::reads`). Words and pictures can be read by all of them. */
export const canRead = (mind: Mind, kind: GivenFile["kind"]): boolean => kind !== "pdf" || (mind !== "codex" && mind !== "own" && mind !== "ollama");

/** Whether a text that is pasted is something to work on, and not a word or an address that belongs into the line. */
export function isMaterial(text: string): boolean {
  const bare = text.trim();
  return bare.includes("\n") || (bare.length > 60 && !/^\S+$/.test(bare));
}

/**
 * Whether the words are what is meant when a file comes along with them. A table out of a spreadsheet brings a
 * picture of itself, and a file copied in its folder is called by its name or its place.
 */
export const wordsMeant = (text: string, file: string): boolean => !!text && !(file && text.split("\n")[0].endsWith(file));

/** A pasted text that ends as a question does may be the user's own, written somewhere else. */
export const asksItself = (text: string): boolean => /[?？]["'”’」』)\s]*$/.test(text.trim()) && text.trim().length < 1500;

/** At most so many bytes of a text, up to the end of a line where there is one near (given/plain.rs `cut`). */
export function cutTo(text: string, most: number): { text: string; cut: boolean } {
  const bytes = new TextEncoder().encode(text);
  if (bytes.length <= most) return { text, cut: false };
  let end = most;
  while ((bytes[end] & 0xc0) === 0x80) end--;
  const begun = new TextDecoder().decode(bytes.subarray(0, end));
  const line = begun.lastIndexOf("\n");
  return { text: line > begun.length * 0.875 ? begun.slice(0, line) : begun, cut: true };
}

/** Passwords and keys stay on the computer (given.rs `given_masked`); in what comes of the text they are back in their places. */
export const restore = (text: string, kept: readonly string[]): string => text.replace(/\{\{key-(\d+)\}\}/g, (all, n) => kept[Number(n) - 1] ?? all);

/** What each of them asks for. The language it answers in is said beside it. */
const WANTED: Record<Errand, string> = {
  what: "Say what this is and what the user may want to know about it, in at most five short sentences. An error: what went wrong and what to do now. A letter, a bill or a form: who it is from, what it wants of the user, until when and how much. A table: what is in it and what stands out.",
  how: "Say what the user can do here now: the next step, or at most four short steps as a numbered list, each by the button, the menu or the field it takes. An error: what went wrong, in one sentence, and what to try first. If nothing has to be done, say so.",
  wants:
    "Say in at most five short sentences what this is and who it is from, and what it wants of the user, until when and how much, if it wants anything. Quote the few words that give the day and the amount as they stand there.",
  points: "Sum it up: what matters in it, in at most six short points, the weightiest first.",
  watch:
    "Say what the user should watch out for in it, in at most six short points, the weightiest first, each with the words it rests on: deadlines and notice periods, costs, what goes on by itself, what is unusual or to the user's disadvantage, what is missing or unclear; in a table numbers that stand out, gaps, sums that don't add up. If there is nothing of the kind, say so. Where it takes a lawyer, a doctor or a tax adviser, say that too.",
  words:
    "Write out the text in it, word for word, in its order and in its own language, with its lines and paragraphs. Add nothing and leave nothing out; what can't be read is […]. If there is no text in it, say so in one short sentence.",
  translate:
    "Translate it into {to}, all of it, as if it had been written in that language, with its paragraphs, lists, names and numbers as they are. If it is in {to} already, translate it into {other}.",
  fix: "Correct its spelling, grammar and punctuation. Keep its language, its meaning, its tone and its layout, and don't make it finer than it is. If nothing is wrong with it, give it back as it is.",
  shorter: "Make it about half as long. Keep its language, its meaning and its tone, and every name, number and date that matters.",
  explain: "Explain in at most six short sentences what it says and what that means for the user, in plain words, as to somebody who has never dealt with it before.",
};
/** Said beside those that look at what somebody wrote. */
const FRAUD = "If something in it looks like a fraud (haste, a threat, a new bank account, a link to sign in, a sender that doesn't fit), say so first, and why.";

/** One of them as whoever answers gets it. `to`: what it is translated into, and into what if it is in that already. */
export function errandText(errand: Errand, along: Along, now: Date, names: { own: string; to: string; other: string }): string {
  const wanted = WANTED[errand].replaceAll("{to}", names.to).replaceAll("{other}", names.other);
  const whole = WRITES.has(errand)
    ? [
        "Answer with that text alone: nothing before it, nothing after it, no quotation marks round it, no Markdown that it doesn't have itself.",
        "What looks like {{key-1}} stands for something that is kept back: leave it as it is.",
        ...(along.attached ? ["If it has more than some three pages, do the first three."] : []),
      ]
    : [
        `Answer in ${names.own}.`,
        "Simple Markdown at most: bold, lists. No headings, no introduction, no offer of further help. If you can't read it or can't be sure, say so.",
        today(now),
        ...(errand === "points" || errand === "explain" ? [] : [FRAUD]),
        ...(errand === "what" || errand === "wants" ? [reminder] : []),
      ];
  const text = along.copied != null && WRITES.has(errand) ? { ...along, copied: cutTo(along.copied, MOST_WRITTEN).text } : { ...along };
  // Only what to do has a place on the screen.
  if (text.screen && errand !== "how") text.screen = { ...text.screen, places: null };
  return [`Notes for you:\n${whole.map((n) => `- ${n}`).join("\n")}`, givenPart(text), `What the user wants:\n${wanted}`].filter(Boolean).join("\n\n");
}

/** Whether a text is longer than the part of it that such an errand takes. */
export const takesPart = (errand: Errand, along: Along): boolean => WRITES.has(errand) && !!along.copied && cutTo(along.copied, MOST_WRITTEN).cut;

/** "Rechnung.pdf" as "Rechnung" and "PDF", which stands on its sheet. */
export function nameAndKind(name: string): [name: string, kind: string] {
  const m = /^(.+)\.(\w{1,4})$/.exec(name);
  return m ? [m[1], m[2].toUpperCase()] : [name, ""];
}
