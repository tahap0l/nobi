// Voice commands, as Rust tells of them (src-tauri/src/listen.rs): the microphone
// is open, what was said is being understood, and which command it was. Neither the
// sound nor a text of it ever comes here. What a command does is the island's to
// know (src/island/listening.ts); no command allows a request.

/** Everything that can be said, by the names listen.rs has for it (contract.rs compares the two). */
export const COMMANDS = [
  "stop", "stopAll", "deny", "allow", "status", "waiting", "open", "close", "quiet", "sound",
  "pause", "resume", "hide", "come", "write", "assistant", "settings", "dance", "trick", "focus",
] as const;
export type VoiceCommand = (typeof COMMANDS)[number];

/** What answers the question on a card: one of its options, and that the answer goes out. */
export const ANSWERS = ["option", "send"] as const;
export type Said = VoiceCommand | (typeof ANSWERS)[number];

/** A command, and the words to show for it. */
export interface Offer {
  command: Said;
  label: string;
  /** Which option of the question, from 0. */
  option?: number;
}

/** A command with its phrases, the one to show first. */
export interface Sayable {
  command: Said;
  phrases: string[];
}

/** Why nothing could be heard. */
export type ListenFault = "noModel" | "noMicrophone" | "refused" | "asked" | "noRecorder" | "silent" | "late" | "broken";

/** The `listen` event, and `listen-trial` in Settings. */
export type ListenNews =
  /** The microphone is being opened: nothing said now is heard. */
  | { state: "opening"; held: boolean }
  /** The microphone is open. `level`: how loud it is, 0 to 1. `held`: the shortcut is still down. */
  | { state: "listening"; level: number; held: boolean }
  | { state: "thinking" }
  | { state: "heard"; offer: Offer }
  /** One of these, the likeliest first. */
  | { state: "unsure"; offers: Offer[] }
  /** Something was said that is no command. */
  | { state: "unknown" }
  /** Nobody said anything. */
  | { state: "nothing" }
  | { state: "dropped" }
  | { state: "failed"; why: ListenFault };

/** What the island shows of it. */
export interface Hearing {
  phase: "opening" | "listening" | "thinking" | "done";
  held: boolean;
  /** How loud it was lately, the newest last. */
  levels: number[];
  /** What was understood, in the user's words; "" when nothing was. */
  said: string;
  /** What came of it. */
  answer: string;
  tone: "ok" | "info" | "warn" | "error";
  /** Something to pick: which command it was, which session, or a click that is asked for. */
  choices: Choice[];
  /** Phrases worth trying now. */
  hints: string[];
}

export interface Choice {
  label: string;
  go(): void;
}

/** How many of the last levels the wave draws. */
export const WAVE = 44;

/** What is worth saying as things stand, the most useful first. */
export function worthSaying(now: { waiting: number; working: number; sessions: number; paused: boolean }): VoiceCommand[] {
  if (now.waiting) return ["deny", "waiting", "stop"];
  if (now.paused) return ["resume", "status", "settings"];
  if (now.working) return ["stop", "status", "write"];
  if (now.sessions) return ["status", "write", "focus"];
  return ["assistant", "dance", "focus"];
}

/** How long an answer stays up, in milliseconds: long enough to be read. */
export function staysFor(text: string, choices: number): number {
  if (choices) return 15_000;
  return Math.min(12_000, 2_600 + 65 * text.length);
}
