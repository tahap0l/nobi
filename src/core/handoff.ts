// Going on with another agent: what the next one is told of what the last one was asked and did. It is one text, put
// together here from what the island knows, and it stands in the user's own box before it goes anywhere: what they see is
// what is sent, to the agent they start with it, and nothing goes without that press.
//
// The files themselves aren't in it. The next agent works in the same folder and sees them there.

import type { TurnResult } from "./result";

/** The words around it, in the user's language. */
export interface HandWords {
  /** Who was at it, and that it goes on in the same folder. */
  began(agent: string): string;
  files(n: number): string;
  more(n: number): string;
  created: string;
  gone: string;
  tests: string;
  running: string;
  said(agent: string): string;
}

export interface HandOver {
  agent: string;
  /** What the user asked for last. */
  prompt: string;
  /** What the agent said at the end of it; null when it said nothing, or nothing that may be told on. */
  answer: string | null;
  result: TurnResult | null;
  /** How the tests stand, in a line; "" where nobody knows. */
  tests: string;
  /** What still runs. */
  running: readonly string[];
}

const MOST_FILES = 30;
/** So much of the last answer, in characters. */
const MOST_SAID = 3_000;

export function handText(over: HandOver, words: HandWords): string {
  const parts = [over.prompt.trim(), words.began(over.agent)];
  const files = over.result?.turned?.files ?? [];
  if (files.length) {
    const line = (file: (typeof files)[number]) => {
      const what = [file.created ? words.created : file.gone ? words.gone : "", file.added ? `+${file.added}` : "", file.removed ? `\u2212${file.removed}` : ""].filter(Boolean).join(" ");
      return `- ${file.file}${what ? ` (${what})` : ""}`;
    };
    const rest = files.length - MOST_FILES + over.result!.turned!.more;
    parts.push([words.files(files.length + over.result!.turned!.more), ...files.slice(0, MOST_FILES).map(line), ...(rest > 0 ? [`- ${words.more(rest)}`] : [])].join("\n"));
  }
  if (over.tests) parts.push(`${words.tests}: ${over.tests}`);
  if (over.running.length) parts.push(`${words.running}: ${over.running.join(", ")}`);
  const said = over.answer?.trim();
  if (said) {
    const cut = said.length > MOST_SAID ? `${said.slice(0, MOST_SAID).replace(/\s+\S*$/, "")} …` : said;
    parts.push([words.said(over.agent), ...cut.split("\n").map((line) => `> ${line}`.trimEnd())].join("\n"));
  }
  return parts.filter(Boolean).join("\n\n");
}
