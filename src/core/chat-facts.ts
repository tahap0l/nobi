// What is so just now, as far as the mascot may speak of it in small talk (chat.ts): who works, what ended, who waits,
// what plays, what comes next, the sky. The island's page knows the sessions and tells them on when the bubble asks
// (src/island/chat-facts.ts); the rest the bubble has itself (src/talk/chat.ts). Nothing of it is written down.

import type { Around } from "./chat";

/** What only the island's page knows. */
export interface IslandFacts {
  /** The names of the sessions at work. */
  works: string[];
  /** What ended and nobody has looked at yet, the latest first. */
  done: { name: string; failed: boolean }[];
  /** Who has waited longest for the user, and for how long. */
  waits: { name: string; ms: number } | null;
  /** So long agents have been at work without a break. */
  longMs: number;
  /** The requests of today, answered by the user. */
  decided: { allowed: number; denied: number } | null;
}
export const NO_FACTS: IslandFacts = { works: [], done: [], waits: null, longMs: 0, decided: null };

export interface ChatFacts extends Omit<IslandFacts, "longMs"> {
  /** Null: not long enough for a word. */
  longMs: number | null;
  /** "2 h 10 min", as the language writes it. */
  longText: string;
  waitsText: string;
  song: string | null;
  timer: { text: string; left: string } | null;
  next: { what: string; when: string } | null;
  /** The day has something in it. */
  hasDay: boolean;
  sky: "rain" | "snow" | "hot" | "cold" | "clear" | null;
  degrees: string;
  /** Hats it has knitted this month. */
  hats: number;
}

/** Two names are said at once, not ten. */
const MOST_NAMES = 2;

/** Names come from outside, and one of them is a line of text at most. */
const name = (v: unknown): string => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>{}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) : "");
const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** What the island's page said, if it is of that shape. */
export function readFacts(raw: string): IslandFacts {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 20) : []);
    const waits = o.waits as { name?: unknown; ms?: unknown } | null;
    const decided = o.decided as { allowed?: unknown; denied?: unknown } | null;
    return {
      works: list(o.works).map(name).filter(Boolean),
      done: list(o.done).map((one) => ({ name: name((one as { name?: unknown })?.name), failed: (one as { failed?: unknown })?.failed === true })).filter((one) => one.name),
      waits: waits && name(waits.name) ? { name: name(waits.name), ms: count(waits.ms) } : null,
      longMs: count(o.longMs),
      decided: decided ? { allowed: count(decided.allowed), denied: count(decided.denied) } : null,
    };
  } catch {
    return NO_FACTS;
  }
}

/**
 * The pools there is something for just now, what matters most first. `news`: asked what goes on. `aside`: said beside
 * something else, once an hour each: there nobody is counted, and what is so all day long is left out.
 */
export function factsWorth(f: ChatFacts, a: Pick<Around, "did" | "felt">, how: "news" | "aside"): string[] {
  const failed = f.done.find((one) => one.failed);
  const fine = f.done.filter((one) => !one.failed);
  const work = [
    f.waits ? "fact.waits" : "", failed ? "fact.failed" : "", fine.length === 1 ? "fact.done" : fine.length > 1 ? "fact.dones" : "",
    f.works.length === 1 ? "fact.works" : f.works.length > 1 ? "fact.many" : "",
  ];
  if (how === "news") return [...work, f.timer ? (f.timer.text ? "fact.timer" : "fact.timers") : ""].filter(Boolean);
  return [
    ...work.slice(0, 3), f.timer ? (f.timer.text ? "fact.timer" : "fact.timers") : "", f.song ? "fact.song" : "", f.next ? "fact.next" : "",
    f.sky && f.sky !== "clear" ? `fact.${f.sky}` : "", a.felt === "stroked" ? "fact.stroked" : "", f.hats ? "fact.hat" : "", f.sky === "clear" ? "fact.clear" : "",
    a.did ? `did.${a.did}` : "",
  ].filter(Boolean);
}

/** What stands in the slots of `pool`. A slot that nothing stands for has no line (`candidates` in chat-lines.ts). */
export function varsOf(pool: string, a: Around): Record<string, unknown> {
  const { facts: f } = a;
  const fine = f.done.filter((one) => !one.failed).map((one) => one.name);
  switch (pool.split("@")[0]) {
    case "time": return { time: a.clock };
    case "date": return { date: a.day };
    case "fact.works": return { session: f.works[0] };
    case "fact.many": return { n: f.works.length };
    case "fact.done": case "self.done": return { session: fine[0] };
    case "fact.dones": return { sessions: a.listed(fine.slice(0, MOST_NAMES), fine.length - MOST_NAMES) };
    case "fact.failed": return { session: f.done.find((one) => one.failed)?.name };
    case "fact.waits": return f.waits ? { session: f.waits.name, time: f.waitsText } : {};
    case "fact.long": return { time: f.longText };
    case "fact.decided": return f.decided ? { asked: f.decided.allowed + f.decided.denied, ...f.decided } : {};
    case "fact.song": return { song: f.song };
    case "fact.timer": return f.timer ? { timer: f.timer.text, left: f.timer.left } : {};
    case "fact.timers": return f.timer ? { left: f.timer.left } : {};
    case "fact.next": return f.next ?? {};
    case "fact.hot": case "fact.cold": return { degrees: f.degrees };
    case "fact.hat": case "self.hat": return { n: f.hats };
    default: return a.name ? { name: a.name } : {};
  }
}
