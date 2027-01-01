// "Tell me when port 3000 opens", "şarj dolunca haber ver", "shop-web bitince söyle": something that is waited for, and
// said once when it is so (src-tauri/src/until.rs looks for it, src/island/untils.ts at the agents). Here is what a line
// asks for, by the words of until-words.ts alone, and who shows what is waited for.

import type { Lang } from "../i18n/core";
import { Bridge, IS_TAURI, onEvent } from "./bridge";
import { AGENTS, UNTIL_WORDS } from "./until-words";
import { dense, fold } from "./when";

/** What is waited for (until.rs `What`). A battery is as good as full at 99, and low at 20. */
export type What =
  | { of: "port"; port: number; opens: boolean }
  | { of: "battery"; level: number }
  | { of: "download" }
  /** "" is whichever is done first. */
  | { of: "agent"; name: string }
  | { of: "program"; name: string };

export interface Until {
  id: number;
  what: What;
  /** When it was set, ms since 1970. */
  since: number;
}

/** What came of it (until.rs `Came`). */
export interface Came {
  what: What;
  how: "" | "asks" | "failed" | "stopped";
  name: string;
}

/** What a line asks for. "end": of a session or a program by that name, whichever there is. */
export type Awaited = What | { of: "end"; name: string };

export const FULL = 99;
export const LOW = 20;

// ── A line ───────────────────────────────────────────────────────────────────

interface Rules {
  tell: { before: string; after: string }[];
  has(text: string, of: "port" | "free" | "battery" | "low" | "download" | "agent"): boolean;
  /** The longest first. */
  done: string[];
}
const ready = new Map<Lang, Rules>();

function rules(lang: Lang): Rules {
  const known = ready.get(lang);
  if (known) return known;
  const w = UNTIL_WORDS[lang];
  const f = (text: string) => fold(text, lang).replace(/-/g, " ");
  const list = (text: string) => text.split("|").filter(Boolean).map(f);
  const esc = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const any = (words: string[]) => dense(lang)
    ? new RegExp(words.map(esc).join("|") || "(?!)", "u")
    : new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${words.map((word) => (word.endsWith("~") ? `${esc(word.slice(0, -1))}[\\p{L}\\p{N}]*` : esc(word))).join("|") || "(?!)"})(?![\\p{L}\\p{N}])`, "u");
  const made: Rules = {
    tell: list(w.tell).map((shape) => { const [before, after = ""] = shape.split("…"); return { before, after }; }).sort((a, b) => b.before.length + b.after.length - a.before.length - a.after.length),
    has: ((res) => (text, of) => res[of].test(text))({
      port: any(list(w.port)), free: any(list(w.free)), battery: any(list(w.battery)), low: any(list(w.low)), download: any(list(w.download)), agent: any([...list(w.agent), ...list(AGENTS)]),
    }),
    done: list(w.done).sort((a, b) => b.length - a.length),
  };
  ready.set(lang, made);
  return made;
}

/** What `line` wants to be told of; null: of nothing that can be waited for. */
export function awaitedIn(line: string, lang: Lang): Awaited | null {
  // As long as it was: what it is about is cut out of it.
  const said = line.replace(/[.!。！?？]+\s*$/u, "").replace(/[,，、]\s*/gu, " ").replace(/\s+/g, " ").trim();
  for (const tongue of lang === "en" ? (["en"] as const) : ([lang, "en"] as const)) {
    const r = rules(tongue);
    const folded = fold(said, tongue).replace(/-/g, " ");
    const loose = dense(tongue) || tongue === "ko";
    for (const { before, after } of r.tell) {
      if (!folded.startsWith(before) || !folded.endsWith(after) || folded.length <= before.length + after.length) continue;
      const middle = said.slice(before.length, said.length - after.length);
      if (after && !loose && !/\s/.test(after[0]) && /[\p{L}\p{N}]$/u.test(middle)) continue;
      const about = aboutOf(middle.trim(), tongue, r);
      if (about) return about;
    }
  }
  return null;
}

function aboutOf(text: string, lang: Lang, r: Rules): Awaited | null {
  const folded = fold(text, lang).replace(/-/g, " ");
  const address = /(?:localhost|127\.0\.0\.1|0\.0\.0\.0)\s*:\s*(\d{1,5})/u.exec(folded) ?? (r.has(folded, "port") ? /(?:^|[^\d.])(\d{2,5})(?![\d.]\d|\d)/u.exec(folded) : null);
  if (address) {
    const port = Number(address[1]);
    return port > 0 && port < 65_536 ? { of: "port", port, opens: !r.has(folded, "free") } : null;
  }
  if (r.has(folded, "battery")) {
    const percent = /(\d{1,3})\s*%|%\s*(\d{1,3})|(?:^|\s)(\d{1,3})(?=\s|$|['’])/u.exec(folded);
    const level = percent ? Number(percent[1] ?? percent[2] ?? percent[3]) : r.has(folded, "low") ? LOW : FULL;
    return level > 0 && level <= 100 ? { of: "battery", level: Math.min(level, FULL) } : null;
  }
  if (r.has(folded, "download")) return { of: "download" };
  for (const done of r.done) {
    const [first, last] = [folded.startsWith(done), folded.endsWith(done)];
    if (!first && !last) continue;
    const name = (last ? text.slice(0, text.length - done.length) : text.slice(done.length)).trim();
    if (!dense(lang) && lang !== "ko" && !/\s/.test(last ? text[text.length - done.length - 1] ?? "" : text[done.length] ?? "")) continue;
    const bare = nameOf(name, lang);
    if (r.has(fold(bare, lang).replace(/-/g, " "), "agent")) return { of: "agent", name: "" };
    // A name is a word or three: "the meeting with the people from the bank is over" is nothing a computer could know.
    return bare && bare.split(" ").length <= 3 ? { of: "end", name: bare } : null;
  }
  return null;
}

/** "the build" is the build, and "shop-web'in" is shop-web. */
function nameOf(text: string, lang: Lang): string {
  const name = text.replace(/["“”„«»「」`]/gu, "").trim();
  if (lang === "tr") return name.replace(/['’]\p{Ll}{1,4}$/u, "").trim();
  if (lang === "ko") return name.replace(/(?:이|가|은|는)$/u, "").trim();
  return name.replace(/^(?:the|my|der|die|das|mein|meine|el|la|los|las|mi|le|les|l['’]|mon|ma|il|lo|i|gli|mio|mia|o|a|os|as|meu|minha|de|het|mijn)\s+/iu, "").trim();
}

// ── What is waited for ───────────────────────────────────────────────────────

let all: Until[] = [];
let loaded = false;
const listeners = new Set<() => void>();
function heard(next: Until[] | null): Until[] {
  if (next) {
    all = next;
    for (const fn of listeners) fn();
  }
  return all;
}
const isSame = (a: What, b: What) => JSON.stringify(a, Object.keys(a).sort()) === JSON.stringify(b, Object.keys(b).sort());

export const Untils = {
  load() {
    if (loaded) return;
    loaded = true;
    if (!IS_TAURI) return;
    void Bridge.untils().then(heard);
    void onEvent<Until[]>("untils-changed", heard);
  },
  all: (): readonly Until[] => all,
  /** Waits for it; rejects with `until_already`, `until_none` or `until_full`. */
  async set(what: What): Promise<Until | null> {
    const before = Math.max(0, ...all.map((one) => one.id));
    heard(IS_TAURI ? await Bridge.untilSet(what) : [...all.filter((one) => !isSame(one.what, what)), { id: before + 1, what, since: Date.now() }]);
    return all.find((one) => one.id > before) ?? null;
  },
  async stop(id: number) {
    heard(IS_TAURI ? await Bridge.untilStop(id) : all.filter((one) => one.id !== id));
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
