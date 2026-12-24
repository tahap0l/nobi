// Computer use: an agent's hands on the user's computer, or in their browser.
//
// Rust says with a call whose screen it clicks or types on (risk/screen.rs `hands_on`). From
// the first such call of a turn the island says so, until the turn is over or none has come
// for a while: whoever sees the pointer move wants to know who moves it, and how to stop it.

import { quoted } from "../i18n/core";
import type { RiskAssessment } from "./bridge";
import { SESSION_QUIET_MS, type Session } from "./state";

export type Screen = "computer" | "browser";

export interface Hands {
  on: Screen;
  /** When they last did something there. */
  at: number;
  /** Something was done there: before that, the first call may still wait for leave. */
  begun: boolean;
}

/** A call that works `on` is about to run, or (`done`) has. */
export function reaches(s: Session, on: Screen | undefined, done: boolean, now: number): void {
  if (on) s.hands = { on, at: now, begun: done || !!s.hands?.begun };
}

/** The agent asks: about its first click, which nobody has allowed yet, or about something else. */
export function waitsForLeave(s: Session): void {
  if (!s.hands?.begun) s.hands = null;
}

/** Whose screen the session's agent works right now; null for none. */
export function handsOn(s: Session, now: number): Screen | null {
  const busy = s.state === "working" || s.state === "thinking";
  return s.hands && busy && now - s.hands.at < SESSION_QUIET_MS ? s.hands.on : null;
}

const words = (x: unknown): string => {
  const said = (x as { action_summary?: unknown } | null | undefined)?.action_summary;
  return typeof said === "string" ? said.trim() : "";
};

/** What the agent itself says a call of it does ("Opens the Filters menu"); of a batch the first, and how many more there are. "" when it says nothing. */
export function saysOf(input: Record<string, unknown>): string {
  const steps: unknown[] = Array.isArray(input.actions) ? input.actions : [];
  // `{action, …}` in a batch of the computer's, `{name, input}` in one of the browser's.
  const all = [input, ...steps.flatMap((step) => [step, (step as { input?: unknown } | null)?.input])].map(words).filter(Boolean);
  if (!all.length) return "";
  return all.length > 1 ? `${quoted(all[0])} +${all.length - 1}` : quoted(all[0]);
}

/** The same of a request: of a batch, the step that makes it as risky as it is. */
export function asksFor(risk: RiskAssessment, input: Record<string, unknown>): string {
  const [worst] = risk.findings;
  return (worst?.category.startsWith("screen_") && worst.detail) || saysOf(input);
}
