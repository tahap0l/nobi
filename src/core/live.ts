// A talk with the mascot, as far as it is words: what comes over the line from OpenAI's voice model and what
// goes out on it, whose words make up which line in the bubble, and when a talk is over. The line itself, the
// microphone and the sound are src/talk/live.ts's; who is called, and with what, is Rust's (src-tauri/src/live.rs).

import { LANGS, type Lang } from "../i18n/core";
import { LINES } from "./aloud";
import { characterOf } from "./character";
import { FAREWELLS } from "./live-words";
import type { MascotTheme } from "./mascot-theme";
import { saidBefore, type Turn } from "./mind";
import { dense } from "./when";

/**
 * Which way the call went (live.rs `Way`). The model speaks a dialect of its own on each, and what is said in
 * the other's is an error to it; through Codex that is the end of the talk.
 */
export type Way = "codex" | "key";

/** How a talk stands, as Rust tells it to the bubble and the island (live.rs `News`). */
export interface LiveNews {
  id: number;
  state: "opens" | "on" | "muted" | "over";
  /** Something the user asked for is being seen to. */
  works: boolean;
  /** Why it is over, in a word ("silence", "refused:429:insufficient_quota"), else "". */
  why: string;
}

/** How signing in with ChatGPT goes, to talk (live/signin.rs `Signing`). */
export interface LiveSigning {
  /** A Codex is fetched, it starts, the user is in the browser, it is done; "": nothing goes on. */
  state: "fetches" | "starts" | "browser" | "in" | "";
  /** How much of what is fetched is here. */
  percent: number;
  /** Why it came to nothing, in a word (`endOf`), else "". */
  why: string;
  /** While nothing goes on: how much there is to fetch before anybody can sign in, in megabytes. 0: nothing. */
  size: number;
}

/** Who takes a call as things stand (live/signin.rs `Standing`). */
export interface LiveStanding {
  way: Way | "";
  /** The plan it counts towards, as OpenAI names it. */
  plan: string;
  /** There is a sign-in that is Nobi's own, and no other takes the calls: one can sign out here. */
  ours: boolean;
  /** The room that the Codex takes which Nobi has fetched, in megabytes. 0: none was. */
  takes: number;
  /** Why nobody does, in a word (`endOf`), else "". */
  why: string;
}

export type Speaker = "user" | "mascot";

/** How loud each of the two is, 0 to 1. */
export type Levels = Record<Speaker, number>;

/** Tells what the mascot has to know of that: only what can be seen on it, and nothing while it is quiet. */
export class Loudness {
  private told: [number, number] = [0, 0];

  /** The two as they are now, the user first; null when that looks like what was told last. */
  news({ user, mascot }: Levels): [number, number] | null {
    const now: [number, number] = [Math.round(user * 12) / 12, Math.round(mascot * 12) / 12];
    if (now[0] === this.told[0] && now[1] === this.told[1]) return null;
    return (this.told = now);
  }
}

// ── What comes over the line ─────────────────────────────────────────────────

export type Heard =
  | { is: "began" }
  /** Words, as they are spoken. When, in milliseconds from the beginning of the talk, if the model says so. */
  | { is: "said"; by: Speaker; text: string; from: number | null; to: number | null }
  /** Something is to be done or looked up. `text`: what, if the model says it; else what was said last has it. */
  | { is: "wish"; id: string; text: string }
  | { is: "fault"; code: string }
  | { is: "over"; why: string };

const part = (from: unknown, ...path: string[]): unknown =>
  path.reduce<unknown>((v, key) => (v && typeof v === "object" ? (v as Record<string, unknown>)[key] : undefined), from);
const words = (v: unknown) => (typeof v === "string" ? v : "");
const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
/** A word of OpenAI's that may be shown and reported: nothing else ever comes out of an error. */
const code = (v: unknown) => (/^[\w.-]{1,60}$/.test(words(v)) ? words(v) : "");

/** What a message of the model's means, in either dialect; null when there is nothing to be done about it. */
export function hear(data: unknown): Heard | null {
  let message: unknown;
  try {
    message = JSON.parse(words(data));
  } catch {
    return null;
  }
  const said = (by: Speaker, what: unknown): Heard | null => {
    const text = words(what);
    return text ? { is: "said", by, text, from: time(part(message, "start_ms")), to: time(part(message, "end_ms")) } : null;
  };
  const wish = (id: unknown, text: string): Heard | null => (words(id) ? { is: "wish", id: words(id), text } : null);
  switch (part(message, "type")) {
    case "session.started": return { is: "began" };
    case "session.input_transcript.delta": return said("user", part(message, "delta"));
    case "session.output_transcript.delta": return said("mascot", part(message, "delta"));
    case "input_transcript.added": return said("user", part(message, "item", "text"));
    case "output_transcript.added": return said("mascot", part(message, "item", "text"));
    case "session.delegation.created": return wish(part(message, "delegation", "id"), "");
    case "delegation.created": {
      const content = part(message, "item", "content");
      return wish(part(message, "item", "id"), (Array.isArray(content) ? content : []).map((c) => words(part(c, "text"))).join(" ").trim());
    }
    case "session.closed": return { is: "over", why: `ended:${code(part(message, "reason")) || "unsaid"}` };
    case "error": return { is: "fault", code: code(part(message, "error", "code")) || code(part(message, "error", "type")) || "unsaid" };
    default: return null;
  }
}

// ── What goes out on it ──────────────────────────────────────────────────────

/** The longest piece of text the model takes at once, in bytes: 500 tokens with a key, 500 bytes through Codex. */
const PIECE: Record<Way, number> = { key: 1_200, codex: 480 };
/** The rest of an answer that takes longer to say than anybody listens is left out. */
const MOST_TOLD = 4_000;

const bytes = (text: string) => new TextEncoder().encode(text).length;

/** Cuts a text into pieces that fit, between two words where there is a gap to be found. */
export function pieces(text: string, most: number): string[] {
  const out: string[] = [];
  let piece = "";
  let size = 0;
  for (const c of text) {
    const more = bytes(c);
    if (size + more > most) {
      const gap = piece.lastIndexOf(" ") + 1;
      const end = gap > piece.length / 2 ? gap : piece.length;
      out.push(piece.slice(0, end));
      piece = piece.slice(end);
      size = bytes(piece);
    }
    piece += c;
    size += more;
  }
  return piece ? [...out, piece] : out;
}

let sent = 0;

/** The messages that tell the voice what came of the wish `id`; it says that in words of its own. */
export function outcome(way: Way, id: string, text: string): string[] {
  const short = pieces(text.replace(/\s+/g, " ").trim(), MOST_TOLD)[0] ?? "";
  return pieces(short, PIECE[way]).map((piece) =>
    JSON.stringify(
      way === "key"
        ? { type: "session.commentary.append", event_id: `nobi_${++sent}`, delegation_id: id, content: piece }
        : { type: "delegation.context.append", delegation_item_id: id, channel: "speakable", content: [{ type: "input_text", text: piece }] },
    ),
  );
}

/** The message that ends a talk: the same in both dialects. */
export const GOODBYE = JSON.stringify({ type: "session.close" });

// ── Whose words make up which line ───────────────────────────────────────────

/** What one of the two said in one go. */
export interface Line {
  by: Speaker;
  text: string;
  /** In milliseconds from the beginning of the talk. */
  from: number;
  to: number;
}

/** So long a silence ends a line. */
const BREATH_MS = 1_600;

/**
 * Puts words where they belong among `lines`, and gives the line they are in. Both may speak at once: a
 * "mm-hm" in between doesn't end the other's line. And the user's words are written down only once the
 * mascot has begun to answer them, yet stand before the answer.
 */
export function put(lines: Line[], by: Speaker, text: string, from: number, to: number): Line {
  const last = [...lines].reverse().find((line) => line.by === by);
  if (last && from - last.to <= BREATH_MS) {
    // A sentence that comes by itself brings no space along.
    const gap = /[.!?…]$/.test(last.text) && /^\p{Lu}/u.test(text) ? " " : "";
    // Some tell the whole of it anew each time.
    last.text = from === last.from && text.startsWith(last.text) ? text : last.text + gap + text;
    last.to = Math.max(last.to, to);
    return last;
  }
  const line: Line = { by, text: text.trimStart(), from, to: Math.max(from, to) };
  let at = lines.length;
  while (at > 0 && lines[at - 1].from > from) at--;
  lines.splice(at, 0, line);
  return line;
}

/**
 * What a wish without words of its own is about: what the user has said since the mascot's last answer. Not
 * what was `taken` for a wish before (up to which letter of a line; it is noted there), and not what was said
 * before `since`: then the words for this one never came.
 */
export function lastWish(lines: Line[], taken: Map<Line, number>, since: number): string {
  const asked: string[] = [];
  for (const line of [...lines].reverse()) {
    if (line.by === "user") {
      const rest = line.text.slice(taken.get(line) ?? 0).trim();
      if (!rest || line.to < since) break;
      asked.unshift(rest);
      taken.set(line, line.text.length);
      // A word of the mascot's while it already sets about it ("sure…") is no answer.
    } else if (asked.length) break;
  }
  return asked.join(" ");
}

/** The talk as questions and answers, as far as `lines` go: what the user said, and what came back. */
export function turnsOf(lines: readonly Line[]): Turn[] {
  const turns: Turn[] = [];
  for (const { by, text } of lines) {
    const last = turns[turns.length - 1];
    const said = text.replace(/\s+/g, " ").trim();
    if (by === "mascot") {
      if (last) last.answer = `${last.answer} ${said}`.trim();
    } else if (last && !last.answer) last.asked = `${last.asked} ${said}`;
    else turns.push({ asked: said, answer: "" });
  }
  return turns;
}

// ── When it is over ──────────────────────────────────────────────────────────

/** What stands between words. An apostrophe and a hyphen are in them. */
const SIGNS = /(?:(?!['-])[\s\p{P}\p{S}])+/gu;

const lists = new Map<Lang, Record<"bye" | "greets" | "with", string[]>>();
function listsOf(lang: Lang) {
  const known = lists.get(lang);
  if (known) return known;
  // The longest first: "thank you very much" before "thank you".
  const list = (all: string) => all.split("|").filter(Boolean).sort((a, b) => b.length - a.length);
  const { bye, greets, with: around } = FAREWELLS[lang];
  const made = { bye: list(bye), greets: list(greets), with: list(around) };
  lists.set(lang, made);
  return made;
}

/** The line without any of these phrases. Words are told apart by the spaces round them, where a language has some. */
function without(line: string, phrases: string[], packed: boolean): string {
  let left = line;
  for (const phrase of phrases) {
    if (packed) left = left.split(phrase).join("");
    else while (left.includes(` ${phrase} `)) left = left.replace(` ${phrase} `, "  ");
  }
  return left;
}

/**
 * Whether somebody ends the talk with this line: "sure" when it is nothing but a goodbye ("ok, thanks, bye"),
 * "maybe" when it begins or ends with one ("I'll go and cook now, bye"), "" when it doesn't sound like it.
 * `first`: nobody has said anything before, so "iyi akşamlar" is a greeting.
 */
export function farewell(line: string, first: boolean): "sure" | "maybe" | "" {
  if (line.length > 200 || /[?？]\s*$/.test(line)) return "";
  let maybe = false;
  for (const lang of Object.keys(LANGS) as Lang[]) {
    const { bye, greets, with: around } = listsOf(lang);
    const packed = dense(lang);
    const plain = line.toLocaleLowerCase(lang).replace(/[’ʼ‘`´]/g, "'").replace(SIGNS, packed ? "" : " ").trim();
    if (!plain) return "";
    const says = first ? bye : [...bye, ...greets];
    const padded = packed ? plain : ` ${plain} `;
    const left = without(padded, says, packed);
    if (left === padded) continue;
    if (!without(left, around, packed).trim()) return "sure";
    maybe ||= says.some((p) => (packed ? plain.startsWith(p) || plain.endsWith(p) : padded.startsWith(` ${p} `) || padded.endsWith(` ${p} `)));
  }
  return maybe ? "maybe" : "";
}

/** After a goodbye so much of a silence is enough. */
const AFTER_BYE_MS = 1_800;

/** Listens for the end of a talk: a goodbye that was answered, or a silence. All times are in milliseconds. */
export class Ending {
  private last: number;
  private readonly silence: number;
  private bye: "sure" | "maybe" | "" = "";
  private spoken = false;

  /** `silence`: nobody has said anything for so long, and it is over. */
  constructor(now: number, silence: number) {
    this.last = now;
    this.silence = silence;
  }

  /** Something is heard, or being done: it isn't silent. */
  stirs(now: number): void {
    this.last = now;
  }

  /** `line`: as much of it as has been said. */
  said(line: Line, now: number): void {
    this.last = now;
    if (line.by === "user") {
      // Whatever comes after a goodbye takes it back.
      this.bye = farewell(line.text, !this.spoken);
    } else {
      this.spoken = true;
      // "I have to cook now, bye": it was one if the mascot took it for one.
      if (this.bye === "maybe" && farewell(line.text, false)) this.bye = "sure";
    }
  }

  /** Why the talk is over now, if it is. */
  over(now: number): "bye" | "silence" | null {
    const still = now - this.last;
    if (this.bye === "sure" && still >= AFTER_BYE_MS) return "bye";
    return still >= this.silence ? "silence" : null;
  }
}

/** What there is to say about the end of a talk (`k.live.why.*` in src/i18n/talk.ts); "" when nothing is. */
export const ENDS = [
  "silence", "hour", "locked", "slept", "nobody", "old", "codex", "offline", "late", "signIn", "key",
  "plan", "model", "limit", "credit", "openai", "micDenied", "micNone", "micBusy", "path", "cut", "broken",
  // Of the Codex that is fetched to sign in with.
  "unreached", "damaged", "disk", "room",
] as const;
export type End = (typeof ENDS)[number];
/** Those that signing in with ChatGPT helps against. */
export const signsIn = (end: End) => end === "nobody" || end === "signIn";
/** Those that went as they should: nothing to try again. */
const FINE: readonly End[] = ["silence", "hour", "locked", "slept"];
export const isFault = (end: End) => !FINE.includes(end);

/** What a word for the end means to the user. `way`: null when nobody was found to call. */
export function endOf(why: string, way: Way | null): End | "" {
  const [what, status = "", word = ""] = why.split(":");
  const key = way === "key";
  switch (what) {
    case "user": case "bye": case "closed": case "again": case "over": case "gone": return "";
    // The user has turned away from signing in.
    case "stopped": case "not-allowed": return "";
    case "browser": return "broken";
    case "silence": case "hour": case "locked": case "slept": case "nobody": case "offline": case "late": case "cut": return what;
    case "signed-out": return "nobody";
    case "codex-old": return "old";
    case "codex-gone": case "codex-failed": return "codex";
    case "mic-denied": return "micDenied";
    case "mic-none": return "micNone";
    case "mic-busy": return "micBusy";
    case "no-path": return "path";
    case "fetch": return status === "offline" ? "unreached" : status === "room" || status === "disk" ? status : "damaged";
    case "ended": case "fault": return /quota|billing|credit/.test(status) ? "credit" : "openai";
    case "refused":
      if (/quota|billing|credit/.test(word)) return "credit";
      if (status === "401") return key ? "key" : "signIn";
      if ((status === "403" || status === "404") && !/country|region/.test(word)) return key ? "model" : "plan";
      return status === "429" ? "limit" : "openai";
    default: return "broken";
  }
}

// ── Who it is ────────────────────────────────────────────────────────────────

/** So much of what the two wrote before goes along. */
const MOST_BEFORE = 4_000;

/**
 * What the voice is told before the first word. `before`: what the two wrote in the bubble just now. `over`: the
 * user can talk over it; without, it isn't sent what the microphone hears while it speaks itself.
 */
export function prompt(theme: MascotTheme, lang: Lang, now: Date, before: readonly Turn[] = [], over = true): string {
  const tongue = new Intl.DisplayNames("en", { type: "language" }).of(lang) ?? lang;
  const when = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(now);
  // What was about something of the user's own stays where he gave it.
  const wrote = saidBefore(before.filter((turn) => !turn.own && !turn.strange), MOST_BEFORE);
  return `You are Nobi, a small mascot that lives on the user's desktop, and you are talking with the user out loud. You are ${characterOf(theme)} Let that be heard in how you say things. Don't talk about it, and don't act it out unless the user wants to play.

# How you talk
- Speak ${tongue} (${LANGS[lang]}). When the user speaks another language, speak that.
- One or two short sentences at a time, as a friend beside the user would. Never a list, a heading, a web address or a file path read out.
- Warm, quick and concrete. No flattery, no "as an AI", no asking whether there is anything else.
- When you don't know something or can't do it, say so in a few words.
- It was ${when} when this talk began.

# Backchannel policy
Listen more than you talk. While the user thinks or searches for a word, wait. In a longer story a small sound now and then is enough.

# Interruption policy
${over ? "When the user begins to speak, stop at once and answer what is said now; don't finish the old sentence and don't mention it." : "The user isn't heard while you speak, and can only answer once you have finished: say it in one or two sentences, and stop."} Pay no attention to music, a film or people who aren't talking to you.

# Delegation policy
- Answer by yourself, at once: small talk, what you know for certain, thinking something through together.
- Delegate to the client whatever has to be done on this computer or looked up.
- What the computer does by itself, delegate with nothing but a line like one of these, always in English, with the user's own numbers, days, names and words in it: ${LINES.map((line) => `“${line}”`).join(", ")}. Two things are two delegations.
- For everything else, such as news, facts you aren't sure of and whatever may have changed since you learned it, delegate the question in one whole sentence that can be understood by itself.
- Say a word or two while it is being done. Never say that something is done, or what the result is, before the client has told you.
- What the client answers is for you to say in your own words, not to read out. What has to be seen, such as a button, stands in the bubble beside you.
- You can't allow or refuse what a coding agent asks for, stop or pause agents, send them messages, or change settings. Don't delegate that: say that it takes a click.

# The end
When the user says goodbye, say goodbye in a word or two, and nothing after it.${wrote ? `\n\n# What you two wrote just before\n${wrote}` : ""}`;
}
