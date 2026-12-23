// The question form for Claude's own AskUserQuestion tool: one block per
// question, the options as toggle buttons and a box for an answer of your own.
//
// Every string here comes from Claude: text nodes only, never innerHTML, and
// what would hide or reorder something in it is marked (src/ui/reveal.ts) —
// the answer sent is the option's exact label, so the card must show it as it
// is.

import { t } from "../i18n/island";
import { h } from "./dom";
import { revealed } from "./island-reveal";

interface QuestionOption {
  label: string;
  description: string;
}

interface Question {
  /**
   * The question exactly as Claude sent it, spaces and all: the answer is filed
   * under it, and Rust looks it up the same way.
   */
  key: string;
  /** What the card shows. */
  text: string;
  header: string;
  options: QuestionOption[];
  multi: boolean;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * The questions in an AskUserQuestion input. Every entry whose `question` is a
 * string is one: Rust wants an answer for each of them (pipe.rs), so none may be
 * left off the card, however odd it looks.
 */
function questionsOf(input: Record<string, unknown>): Question[] {
  const list = Array.isArray(input.questions) ? input.questions : [];
  const out: Question[] = [];
  for (const q of list) {
    if (!q || typeof q !== "object" || Array.isArray(q)) continue;
    const r = q as Record<string, unknown>;
    if (typeof r.question !== "string") continue;
    const options = (Array.isArray(r.options) ? r.options : [])
      .map((o) => {
        const x = (o ?? {}) as Record<string, unknown>;
        return { label: str(x.label).trim(), description: str(x.description).trim() };
      })
      .filter((o) => o.label);
    out.push({ key: r.question, text: r.question.trim(), header: str(r.header).trim(), options, multi: r.multiSelect === true });
  }
  return out;
}

export interface QuestionForm {
  el: HTMLElement;
  /** Question (as sent) → answer; null while any question is unanswered. */
  answers(): Record<string, string> | null;
  /** How far along the form is, and the first question still without an answer. */
  progress(): { answered: number; total: number; open: HTMLElement | null };
  /** The `n`th option of the question at hand, by key or by voice; false when there is none. */
  pick(n: number): boolean;
  /** The question at hand and its options, as they are shown; null when it has none. */
  atHand(): { question: string; options: string[]; multi: boolean } | null;
}

export interface QuestionFormHooks {
  /** An answer changed. */
  changed(): void;
  /** Enter in the last open answer box: keys cannot send, so the card says how. */
  enter(): void;
  /**
   * Brings a question into the card's view, scrolling the card's body alone
   * (a plain focus would scroll the island around it too).
   */
  reveal?(block: HTMLElement): void;
}

/**
 * One block per question: the options as toggle buttons (one or several, as the
 * question allows) and a box for an answer of your own. Which answer goes out is
 * always the one on screen: for a single choice, typing clears the highlighted
 * option and picking one clears the typed text; for several, the typed answer is
 * added to the picks, as Claude Code's own "Other" does, and the form says so.
 */
export function questionForm(input: Record<string, unknown>, hooks: QuestionFormHooks): QuestionForm {
  const questions = questionsOf(input);
  const picks = questions.map(() => new Set<string>());
  const others: HTMLInputElement[] = [];
  const blocks: HTMLElement[] = [];
  const syncs: (() => void)[] = [];
  const el = h("div", { class: "q-form" });
  /** The question the keys and the voice speak to: the first that is open, or the one touched last. */
  let hand = 0;

  /** The one after `i` that has no answer, or an earlier one; -1 when all have. */
  const openAfter = (i: number) => {
    const after = questions.findIndex((_, j) => j > i && !answerOf(j));
    return after >= 0 ? after : questions.findIndex((_, j) => j < i && !answerOf(j));
  };
  const turnTo = (i: number) => {
    hand = i;
    blocks.forEach((block, j) => block.classList.toggle("at-hand", j === i));
  };

  const answerOf = (i: number): string => {
    const own = others[i].value.trim();
    const chosen = questions[i].options.map((o) => o.label).filter((l) => picks[i].has(l));
    if (questions[i].multi) return [...chosen, own].filter(Boolean).join(", ");
    return own || chosen[0] || "";
  };

  questions.forEach((q, i) => {
    const buttons: HTMLButtonElement[] = [];
    const other = h("input", {
      class: "q-other",
      type: "text",
      maxlength: 500,
      placeholder: t(q.multi ? "q.otherMulti" : "q.other"),
      "aria-label": t(q.multi ? "q.otherMulti" : "q.other"),
      "data-typing": "",
    }) as HTMLInputElement;
    const added = h("div", { class: "q-note", text: t("q.ownAdded") });
    const block = h("div", { class: "q-block" });
    others.push(other);
    blocks.push(block);

    const sync = () => {
      for (const b of buttons) {
        const on = picks[i].has(b.dataset.label ?? "");
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      }
      added.hidden = !(q.multi && picks[i].size > 0 && other.value.trim());
      block.classList.toggle("answered", !!answerOf(i));
      // Pointed out as missing (Send pressed too soon) until it has an answer.
      if (answerOf(i)) block.classList.remove("missing");
    };
    syncs.push(sync);

    other.addEventListener("input", () => {
      // One answer at a time for a single choice: the typed one wins and the
      // highlight goes, so the card never shows two.
      if (!q.multi && other.value.trim()) picks[i].clear();
      sync();
      hooks.changed();
    });
    other.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      // Keys never send (Rust wants a real click); Enter moves to the next open
      // question, or back to an earlier one still open.
      const next = openAfter(i);
      if (next < 0) {
        hooks.enter();
        return;
      }
      others[next].focus({ preventScroll: true });
      turnTo(next);
      hooks.reveal?.(blocks[next]);
    });

    for (const o of q.options) {
      // The label as it will be sent stays in `data-label`; on screen, what
      // would hide or reorder something in it is marked. No tooltip: one would
      // draw the description's raw text.
      const b = h(
        "button",
        { class: "q-opt", type: "button", "data-label": o.label, "aria-pressed": "false" },
        h("span", { class: "q-opt-label" }, revealed(o.label, "prose")),
        o.description ? h("span", { class: "q-opt-desc" }, revealed(o.description, "prose")) : null,
      ) as HTMLButtonElement;
      b.addEventListener("click", () => {
        const answered = !!answerOf(i);
        turnTo(i);
        if (q.multi) {
          if (picks[i].has(o.label)) picks[i].delete(o.label);
          else picks[i].add(o.label);
        } else {
          picks[i].clear();
          picks[i].add(o.label);
          other.value = "";
        }
        sync();
        hooks.changed();
        // One answer is all this question takes: on to the next. Somebody who changes an
        // answer is looking at this one.
        const next = q.multi || answered ? -1 : openAfter(i);
        if (next < 0) return;
        turnTo(next);
        hooks.reveal?.(blocks[next]);
      });
      buttons.push(b);
    }

    block.append(
      h(
        "div",
        { class: "q-head" },
        q.header ? h("span", { class: "q-tag" }, revealed(q.header, "prose")) : null,
        q.multi ? h("span", { class: "q-multi", text: t("q.multi") }) : null,
      ),
      q.text
        ? h("div", { class: "q-text" }, revealed(q.text, "prose"))
        : h("div", { class: "q-text q-empty", text: t("q.emptyText") }),
    );
    // Named by its question: "Dark, toggle button" alone doesn't say what it answers.
    const named = q.text || q.header || t("q.emptyText");
    if (buttons.length) block.append(h("div", { class: `q-opts${q.multi ? " several" : ""}`, role: "group", "aria-label": named }, ...buttons));
    block.append(other, added);
    el.append(block);
    sync();
  });

  if (blocks.length) turnTo(0);
  const options = () => [...(blocks[hand]?.querySelectorAll<HTMLButtonElement>(".q-opt") ?? [])];

  return {
    el,
    pick(n) {
      const option = options()[n - 1];
      option?.click();
      return !!option;
    },
    atHand() {
      const q = questions[hand];
      return q?.options.length ? { question: q.text, options: q.options.map((o) => o.label), multi: q.multi } : null;
    },
    answers() {
      if (!questions.length) return null;
      const out: Record<string, string> = {};
      for (let i = 0; i < questions.length; i++) {
        const answer = answerOf(i);
        if (!answer) return null;
        out[questions[i].key] = answer;
      }
      return out;
    },
    progress() {
      const open = questions.findIndex((_, i) => !answerOf(i));
      const answered = questions.filter((_, i) => answerOf(i)).length;
      return { answered, total: questions.length, open: open >= 0 ? blocks[open] : null };
    },
  };
}
