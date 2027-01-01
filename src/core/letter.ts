// The letter the mascot brings when a long run has ended while its user was at something else: what its seal says, and
// what stands in it. The island writes it (src/island/letters.ts), Rust finds the moment (src-tauri/src/letter.rs), the
// mascot has it in its hand (src/baykus/envelope.ts), and the bubble shows it (src/talk/letter.ts).

import type { Verdict } from "./result";

/** How sure the result is, the most pressing first (letter.rs `SEALS`); "said": a turn that only talked, of which nobody can say more. */
export const SEALS = ["failed", "asks", "untested", "partly", "verified", "said"] as const;
export type Seal = (typeof SEALS)[number];
export const isSeal = (word: unknown): word is Seal => SEALS.includes(word as Seal);

/** A turn of so many minutes is a long run. */
export const LONG_TURN_MS = 10 * 60_000;

/** One run that is over. */
export interface LetterRow {
  /** The session's id, for the way to its page. */
  session: string;
  name: string;
  seal: Seal;
  /** The agent's own first line, what it asks, or why it broke off. */
  says: string;
  /** What came of it, as far as anybody looked: "Verified · 14 passed · 3 files". */
  is: string;
}

export interface Letter {
  rows: LetterRow[];
  /** So many more than fit. */
  more: number;
}

/** Its first sentence; "Done." says too little to stand alone, and takes the next one along. No end is one before a small letter ("e.g. the"). */
export const oneSentence = (line: string): string => /^.{12,}?(?:[.!?…؟](?=\s+[^\p{Ll}\s])|[。！？])/u.exec(line)?.[0] ?? line;

/** What can be said of one. `verdict`: of a turn that changed or ran something; null: it only talked. */
export function sealOf(asks: boolean, failed: boolean, verdict: Verdict | null): Seal {
  if (failed) return "failed";
  if (asks) return "asks";
  if (verdict === null) return "said";
  return verdict === "failed" || verdict === "partly" || verdict === "verified" ? verdict : "untested";
}

/** The seal of them all is the one that needs its user most. */
export const sealOfAll = (seals: readonly Seal[]): Seal => SEALS.find((seal) => seals.includes(seal)) ?? "said";

/** So many are read in passing. */
const MOST = 3;

export function letterOf(rows: readonly LetterRow[]): Letter {
  const sorted = [...rows].sort((a, b) => SEALS.indexOf(a.seal) - SEALS.indexOf(b.seal));
  return { rows: sorted.slice(0, MOST), more: Math.max(0, sorted.length - MOST) };
}
