// The steps of a session as its page draws them: a sign for what kind of step it was, its words, and the time where the
// minute changes. The steps themselves are lines of text, as the overview, the notifications and the mascot tell them;
// some begin with a sign of their own, a letter of whatever font has it. Here the island's own icons stand for those.

import type { Step, StepKind } from "../core/state";
import { h, icon } from "./dom";
import { hm } from "./limit-text";

type Sign = StepKind | "said" | "done" | "stopped" | "failed" | "risky" | "late" | "refused" | "again" | "paused" | "full" | "asks" | "helper" | "helped";

const PATHS: Record<Sign, string> = {
  read: "M3 12c2.6-4.4 5.6-6.5 9-6.5s6.4 2.1 9 6.5c-2.6 4.4-5.6 6.5-9 6.5S5.6 16.4 3 12zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z",
  write: "M4 20l1-4.5L16 4.5l3.5 3.5-11 11zM13.5 7l3.5 3.5",
  run: "M4 17l6-5-6-5M12 19h8",
  search: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5",
  web: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.4 12h17.2M12 3c3.2 3.4 3.2 14.6 0 18M12 3c-3.2 3.4-3.2 14.6 0 18",
  agents: "M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19.5c.5-3.4 2.4-5 5.5-5s5 1.6 5.5 5M16 6a3 3 0 0 1 0 5.2M17.5 14.8c1.8.7 2.8 2.2 3 4.7",
  said: "M4.5 5h15v11h-8.5L6.5 20v-4h-2z",
  done: "M5 12.5l4.5 4.5L19 7.5",
  stopped: "M7 7h10v10H7z",
  failed: "M17.5 6.5l-11 11M6.5 6.5l11 11",
  risky: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  late: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  refused: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM5.8 5.8l12.4 12.4",
  again: "M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 3.5v4.2h-4.2",
  paused: "M9 6v12M15 6v12",
  full: "M9 9h10v11H9zM5 15V4h10",
  asks: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  helper: "M12 6v12M6 12h12",
  helped: "M5 12.5l4.5 4.5L19 7.5",
  gone: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  back: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
};

/** What a step may begin with, in any language. */
const LETTERS: Record<string, Sign> = {
  "✎": "write", "»": "said", "✓": "done", "■": "stopped", "✗": "failed", "⚠": "risky", "⏱": "late", "⛔": "refused",
  "↻": "again", "⏸": "paused", "⧉": "full", "⏳": "asks", "+": "helper", "•": "helped",
};

/** A step's sign, and its words without the letter that stands for it. Null: it has none, and gets a dot. */
export function signOf(step: Pick<Step, "text" | "kind">): { sign: Sign | null; text: string } {
  const [letter, ...rest] = step.text.split(" ");
  const sign = Object.prototype.hasOwnProperty.call(LETTERS, letter) ? LETTERS[letter] : null;
  if (sign && rest.length) return { sign, text: rest.join(" ") };
  return { sign: step.kind ?? null, text: step.text };
}

/** The same for whoever has room for a line of text alone. */
export const signIcon = (sign: Sign, size: number): SVGSVGElement => icon(PATHS[sign], size);

/** An edit ends in how many lines came and went: in the colours the changed files have. */
function words(text: string, edits: boolean): (Node | string)[] {
  const lines = edits ? /^(.*) \+(\d+) −(\d+)$/.exec(text) : null;
  if (!lines) return [text];
  const [, what, added, removed] = lines;
  const counts = [Number(added) ? h("span", { class: "change-add", text: `+${added}` }) : null, Number(removed) ? h("span", { class: "change-del", text: `−${removed}` }) : null];
  return [what, ...counts.filter((x): x is HTMLSpanElement => !!x)];
}

/**
 * The newest first. `lit`: something goes on right now, and the first of them is it. `before`: when the step above the
 * first one was, so that a list that goes on elsewhere doesn't say its time again.
 */
export function stepList(steps: readonly Step[], lit: boolean, before?: number): HTMLElement {
  let minute = before === undefined ? "" : hm(before);
  return h(
    "ol",
    { class: `steps${lit ? " is-lit" : ""}` },
    ...[...steps].reverse().map((step) => {
      const { sign, text } = signOf(step);
      const at = hm(step.t);
      const same = at === minute;
      minute = at;
      return h(
        "li",
        { title: step.title ?? text, class: step.level ? `lvl-${step.level}` : undefined },
        h("span", { class: "step-sign", "aria-hidden": "true" }, sign ? icon(PATHS[sign], 13) : null),
        h("span", { class: "step-text" }, ...words(text, sign === "write")),
        h("time", { class: "step-time", text: same ? "" : at }),
      );
    }),
  );
}
