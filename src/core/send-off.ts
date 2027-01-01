// "codex: fix the login test, in shop-web", "ask claude to fix the login test in shop-web": a line that puts an agent to
// work. It says who, what and where, and all three are only proposed: the bubble shows them (src/talk/send-off.ts), and
// nothing begins before its user presses for it. The words that are left are the message the agent gets, as they were typed;
// no part of a line ever becomes a command.
//
// Pure: who can be sent, and where, comes with the call (chat-facts.ts).

import type { Lang } from "../i18n/core";
import type { LaunchAgent } from "./launcher";
import { SEND_WORDS, type SendWords } from "./send-off-words";

/** A project an agent can start in: its folder, and the names it goes by. */
export interface SendPlace {
  folder: string;
  name: string;
}

export interface SendOff {
  agent: LaunchAgent;
  /** What it is to do. */
  task: string;
  /** The folder the line names; null: it names none. */
  folder: string | null;
  /** The line can mean nothing else. */
  sure: boolean;
}

/** Nobody types so much (signs); what the launcher takes is its own matter (launch.rs). */
const MOST = 4000;

const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** What an agent is called: "Claude Code", "Claude", and in Settings. */
function namesOf({ id, name }: LaunchAgent): string[] {
  const short = name.replace(/^GitHub /i, "").replace(/ (?:CLI|Code|Agent)$/i, "");
  return [...new Set([name, short, id].map((one) => one.toLowerCase()))].filter((one) => one.length > 1);
}

/** The pattern for one form of it over the whole line. `who`: the agent's names, the longest first. */
function shape(form: string, words: SendWords, who: string): RegExp {
  const source = form.replace("@>", `(${who})${words.to ?? ""}`).replace("@", `(${who})`).replace("…", "(?<what>[^]+)");
  return new RegExp(`^(?:${words.please ? `${words.please}|` : ""})${source}$`, "iu");
}

/** "codex: …" is the same in every language, whatever its comma looks like. */
const CALLED = "@(?:さん)?\\s*(?:[:：]|[,，、](?!\\s*[,，、]))\\s*…";

/** Two words at least, or as much in a language that writes without spaces. */
const isTask = (task: string): boolean => /[\p{L}\p{N}]\s+\S/u.test(task) || (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(task) && [...task].length >= 4);

/** Without what only joined it to the rest. */
const trimmed = (text: string): string => text.replace(/^[\s,;:，、：]+|[\s,;，、]+$/g, "").trim();

interface Found {
  agent: LaunchAgent;
  task: string;
  sure: boolean;
}

function told(line: string, agents: readonly LaunchAgent[], langs: readonly Lang[]): Found | null {
  const called = agents.flatMap((agent) => namesOf(agent).map((name) => ({ name, agent }))).sort((a, b) => b.name.length - a.name.length);
  if (!called.length) return null;
  const who = called.map(({ name }) => literal(name).replace(/[ -]/g, "[ -]?")).join("|");
  const same = (a: string) => a.toLowerCase().replace(/[ -]/g, "");
  const match = (form: string, words: SendWords, sure: boolean): Found | null => {
    const m = shape(form, words, who).exec(line);
    const task = trimmed(m?.groups?.what ?? "");
    if (!m || !isTask(task)) return null;
    const agent = called.find(({ name }) => same(name) === same(m[1]) || same(name) === same(m[2] ?? ""))?.agent;
    return agent ? { agent, task, sure } : null;
  };
  // A question is rather one for somebody who answers in the bubble.
  const asks = /[?？؟]\s*$/.test(line);
  const first = match(CALLED, { please: "", tells: [] }, !asks);
  if (first) return first;
  for (const sure of [true, false]) {
    for (const lang of langs) {
      const words = SEND_WORDS[lang];
      for (const form of (sure ? words.tells : words.maybe) ?? []) {
        const found = match(form, words, sure);
        if (found) return found;
      }
    }
  }
  return null;
}

/** So many signs of a project's name are its own, and no word of any sentence: "shop-web", "nobi2", "MyApp". */
const isNoWord = (name: string): boolean => /[-_.\d]|\p{Ll}\p{Lu}/u.test(name);

/** The project that `text` names where it says where, and what is left of it; one named anywhere else is meant as well, and stays in it. */
function placed(text: string, places: readonly SendPlace[], langs: readonly Lang[]): { folder: string; rest: string } | null {
  const named = [...places].sort((a, b) => b.name.length - a.name.length).map(({ folder, name }) => ({ folder, name, at: literal(name).replace(/(?:\\.|[-_ .])+/g, "[-_ .]?") }));
  for (const { folder, at } of named) {
    for (const lang of langs) {
      const { before, noun, after } = SEND_WORDS[lang];
      const kind = noun ? `(?:${noun})` : "";
      const shapes = [
        ...(before ? [`${before}\\s*(?:${kind ? `${kind}\\s+` : ""})?${at}(?:${kind ? `\\s+${kind}` : ""})?${after ? `(?:${after})?` : ""}`] : []),
        ...(after ? [`${at}${after}`] : []),
      ];
      for (const shape of shapes) {
        const tail = new RegExp(`(^|[\\s,;，、])${shape}[\\s.!。]*$`, "iu").exec(text);
        if (tail) return { folder, rest: trimmed(text.slice(0, tail.index)) };
        const head = new RegExp(`^${shape}(?=[\\s,:：、，]|[^\\p{L}\\p{N}_-]|[\\u3040-\\u9fff\\uac00-\\ud7af])`, "iu").exec(text);
        if (head) return { folder, rest: trimmed(text.slice(head[0].length)) };
      }
    }
    // Behind a comma its name alone says where, and before a colon.
    const alone = new RegExp(`[,;，、]\\s*${at}[\\s.!。]*$`, "iu").exec(text);
    if (alone) return { folder, rest: trimmed(text.slice(0, alone.index)) };
  }
  for (const { folder, name, at } of named) {
    if (isNoWord(name) && new RegExp(`(?:^|[^\\p{L}\\p{N}_-])${at}(?![\\p{L}\\p{N}_-])`, "iu").test(text)) return { folder, rest: text };
  }
  return null;
}

/** What `line` has somebody do, if it has; null: it is about something else. Only of `agents`, which are there and connected. */
export function sendOffOf(line: string, agents: readonly LaunchAgent[], places: readonly SendPlace[], lang: Lang): SendOff | null {
  // A task of several lines stays one.
  const text = line.replace(/[^\S\n]+/g, " ").trim();
  if (!text || text.length > MOST) return null;
  const langs: Lang[] = lang === "en" ? ["en"] : [lang, "en"];
  // Where it is stands at either end of the line, or next to the task.
  const at = placed(text, places, langs);
  const without = at && at.rest !== text ? told(at.rest, agents, langs) : null;
  const whole = told(text, agents, langs);
  if (at && without && (without.sure || !whole?.sure)) return { ...without, folder: at.folder };
  if (!whole) return null;
  const inside = placed(whole.task, places, langs);
  return inside && isTask(inside.rest) ? { ...whole, task: inside.rest, folder: inside.folder } : { ...whole, folder: null };
}
