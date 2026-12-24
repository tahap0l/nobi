// Those who can answer when an AI is asked, side by side, and the light on one of them: on the page "AI" in Settings
// (settings/mind.ts) and in the mascot's bubble (talk/who.ts). Each is known by its owner's mark where there is a file
// of it, else by the picture its program has on this computer, else by two letters (app-mark.ts); a server of one's own
// and nobody at all by a drawing of ours.

import type { Mind } from "../core/bridge";
import { appMark } from "./app-mark";
import { h, icon, rovingKeys } from "./dom";

export type Who = Mind | "off";

/** Names that are the same in every language, and their letters. */
const KNOWN: Partial<Record<Who, readonly [name: string, letters: string]>> = {
  chatgpt: ["ChatGPT", "Ch"],
  claude: ["Claude Code", "Cl"],
  codex: ["Codex", "Cx"],
  ollama: ["Ollama", "Ol"],
  openai: ["OpenAI", "Oa"],
  anthropic: ["Anthropic", "An"],
  gemini: ["Google Gemini", "Ge"],
  openrouter: ["OpenRouter", "Or"],
};
const DRAWN = {
  /** A server. */
  own: "M5 4h14v7H5zM5 13h14v7H5zM8.5 7.5h.01M8.5 16.5h.01M12 7.5h3.5M12 16.5h3.5",
  /** The moon: it sleeps. */
  off: "M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z",
  others: "M5.5 12h.01M12 12h.01M18.5 12h.01",
  now: "M5 12.5l4.5 4.5L19 7.5",
};

/** In the order in which they stand: the user's own account, programs on this computer, whoever wants a key, nobody. */
export const EVERYBODY: readonly Who[] = ["chatgpt", "claude", "codex", "ollama", "openai", "anthropic", "gemini", "openrouter", "own", "off"];

/** The names that are words. */
export type Words = Record<"own" | "off" | "others", string>;
export const nameOf = (who: Who, words: Pick<Words, "own" | "off">): string => KNOWN[who]?.[0] ?? words[who as "own" | "off"];

/** Those who stand there from the start: the user's ChatGPT account, whoever needs nothing more, and the one on show. */
export const firstOf = (ready: readonly Mind[], shown: Who): Who[] =>
  EVERYBODY.filter((who) => who === "chatgpt" || who === shown || ready.includes(who as Mind));

export interface WhoRow {
  /** What the row is, for a screen reader. */
  label: string;
  words: Words;
  first: readonly Who[];
  /** The one on show: what it needs stands below. */
  shown: Who;
  /** Who answers now: the same one, unless that needs something first. */
  answers: Who | null;
  /** Whether the others stand there, too. Without a word on it they are somewhere else, and `others` leads there. */
  all?: boolean;
  press(who: Who): void;
  others(): void;
}

export function whoRow({ label, words, first, shown, answers, all, press, others }: WhoRow): HTMLElement {
  const tile = (key: string, name: string, mark: Node[], press: () => void, how: Record<string, string | boolean | undefined>) => {
    const el = h("button", { type: "button", class: "who-one", "data-fk": `mind-${key}`, ...how },
      h("span", { class: "who-mark", "aria-hidden": "true" }, ...mark), h("span", { class: "who-name", text: name }));
    el.addEventListener("click", press);
    return el;
  };
  const one = (who: Who) => {
    const name = nameOf(who, words);
    const el = tile(who, name, KNOWN[who] ? appMark("minds", who, KNOWN[who][1], name) : [icon(DRAWN[who as "own" | "off"], 32)], () => press(who), {
      "aria-pressed": String(who === shown),
      "aria-current": who === answers ? "true" : undefined,
      hidden: !all && !first.includes(who),
    });
    if (who === answers) el.append(h("span", { class: "who-now", "aria-hidden": "true" }, icon(DRAWN.now, 11)));
    return el;
  };
  const rest = EVERYBODY.filter((who) => !first.includes(who));
  const folded = rest.length && !all;
  const row = h("div", { class: all ? "who all" : "who", role: "group", "aria-label": label, "data-fk": "mind" },
    ...first.map(one),
    ...(all === undefined ? [] : rest.map(one)),
    folded ? tile("others", words.others, [icon(DRAWN.others, 34)], others, { class: "who-one others", "aria-expanded": all === false ? "false" : undefined }) : null);
  rovingKeys(row, ".who-one:not([hidden])", () => {});
  return row;
}
