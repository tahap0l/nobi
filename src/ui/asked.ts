// What a script or an agent asks (`nobi ask`, core/said.ts), on a card of its own.
//
// It is no request and must not be taken for one: the words stand in a bubble that somebody else holds up, under the
// name of whoever asks, in a light nothing of Nobi's has. No level, no hold, no "Allow", and the answers stand where
// the text ends, not in the corner where a request is decided. An answer goes back to whoever asked and does nothing
// else (src-tauri/src/said.rs).
//
// Every word but the buttons' own comes from outside: text nodes only, and what would hide something in it is marked.

import { columnsFor, nextOf, questions, secondsLeft, shortName, type Said, type SaidAnswer } from "../core/said";
import { State } from "../core/state";
import { colon } from "../i18n/core";
import { t } from "../i18n/island";
import { CARD_H, HEADER_H, VIEW_GAP } from "../island/layout";
import { h, icon, rovingKeys, submits } from "./dom";
import { FAREWELL_MS } from "./farewell";
import { plainly, revealed } from "./island-reveal";
import type { ViewHost } from "./views";

export interface AskedActions {
  /** Hands the answer to whoever asked. */
  answer(id: number, answer: SaidAnswer): void;
  /** Puts it away without one, as a line of theirs. */
  putAway(id: number): void;
  /** Turns to a question: its card comes up. */
  turnTo(id: number): void;
  /** Sets every question aside: the island folds, and they go on waiting. */
  askLater(): void;
  /** Brings up the window somebody speaks from. */
  goThere(parents: number[]): void;
}

/** Somebody speaks: a bubble with a prompt in it. */
export const SAYS = "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM8 9l2.5 2L8 13M13 13h3.5";
const WINDOW = "M3 5h18v14H3zM3 9h18";
const CLOSE = "M18 6 6 18M6 6l12 12";
const SEND = "M5 12h13M12 5l7 7-7 7";
const NEXT = "M9 18l6-6-6-6";
const TICK = "M5 13l4 4L19 7";

/** So long the answers take no press once a card has come up: it was meant for what stood there before (as in views.ts). */
const ARM_MS = 400;
/** An answer is on its way: no second one until then. */
const SENDING_MS = 1_500;
/** The longest answer Rust passes on (said.rs `MAX_ANSWER`). */
const MAX_ANSWER = 4_000;
/** The box grows with its text up to here, and then scrolls. */
const MAX_BOX = 84;

/** What was being written, for each question: the card may give way to a request, and is built anew with the language. */
const drafts = new Map<number, string>();

/** Whoever says it, by the name it goes by. */
export const saidBy = (s: Said): string => (s.from ? shortName(s.from) : t("said.someone"));

export function buildAsked(actions: AskedActions): ViewHost {
  const who = h("span", { class: "ask-who" });
  const place = h("span", { class: "ask-place" });
  const left = h("span", { class: "ask-left", hidden: true });
  const tool = (path: string, label: string, onclick: () => void) =>
    h("button", { class: "icon-btn", type: "button", title: label, "aria-label": label, onclick }, icon(path, 15));
  const count = h("span");
  const next = h("button", { class: "ask-next", type: "button", title: t("said.next"), onclick: () => turn() }, count, icon(NEXT, 12));
  const go = tool(WINDOW, t("sd.goto"), () => shown && actions.goThere(shown.parents));
  const close = tool(CLOSE, t("said.close"), () => shown && actions.putAway(shown.id));

  const title = h("div", { class: "ask-title", id: "ask-title" });
  const body = h("div", { class: "ask-body", tabindex: "0" });
  const answers = h("div", { class: "ask-answers", role: "group", "aria-labelledby": "ask-title" });
  const box = h("textarea", {
    class: "ask-box", rows: 1, maxlength: MAX_ANSWER, enterkeyhint: "send", "aria-labelledby": "ask-title",
    // A text field: the island takes the keyboard for it on a click, never on its own.
    "data-typing": "",
  }) as HTMLTextAreaElement;
  const send = h("button", { class: "ask-send", type: "submit", title: t("said.send"), "aria-label": t("said.send") }, icon(SEND, 14));
  const form = h("form", { class: "ask-form", "data-typing": "" }, box, send);
  // Out of sight: what a screen reader says when a question comes up.
  const announcer = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const el = h(
    "div",
    { class: "view view-ask", tabindex: "-1", role: "group", "aria-labelledby": "ask-title" },
    h("div", { class: "ask-head" }, h("span", { class: "ask-mark", "aria-hidden": "true" }, icon(SAYS, 16)), who, place, h("span", { class: "grow" }), left, next, go, close),
    h("div", { class: "ask-bubble" }, title, body, answers, form),
    announcer,
  );

  let shown: Said | null = null;
  let armedAt = Infinity;
  let sentAt = -Infinity;
  /** What the answer was given with; and the card is a picture of that, and takes no other. */
  let given: HTMLElement | null = null;
  let leaving = false;

  const buttons = () => [...answers.querySelectorAll<HTMLButtonElement>("button")];
  const turn = () => {
    const other = shown && nextOf(State.said, shown.id);
    if (other) actions.turnTo(other.id);
  };
  const reply = (answer: SaidAnswer, by: HTMLElement) => {
    const now = performance.now();
    if (!shown || leaving || now < armedAt || now - sentAt < SENDING_MS) return;
    sentAt = now;
    given = by;
    actions.answer(shown.id, answer);
  };

  const fit = () => {
    box.style.height = "";
    if (box.scrollHeight) box.style.height = `${Math.min(MAX_BOX, box.scrollHeight)}px`;
    send.disabled = !box.value.trim();
  };
  box.addEventListener("input", () => {
    if (shown) drafts.set(shown.id, box.value);
    fit();
    State.notify();
  });
  box.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    submits(form);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = box.value.trim();
    if (text) reply({ text }, send);
  });
  rovingKeys(answers, "button", (button) => button.focus());
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || !el.isConnected) return;
    if (State.mode !== "expanded" || State.view !== "ask") return;
    e.preventDefault();
    actions.askLater();
  });

  // What goes on below its edge fades out there.
  const cue = () => [body, answers].forEach((box) => box.classList.toggle("runs-on", box.scrollHeight - box.scrollTop - box.clientHeight > 4));
  for (const box of [body, answers]) box.addEventListener("scroll", cue, { passive: true });

  /** An answer in the sender's words. Those of a request's card stand in quotes: this allows nothing. */
  const offered = (option: string) => {
    const words = revealed(option, "prose");
    const cards = [t("ap.allow"), t("ap.deny"), "Allow", "Deny"].map((word) => word.toLowerCase());
    if (cards.includes(option.trim().toLowerCase())) {
      words.prepend("“");
      words.append("”");
    }
    return words;
  };
  const answer = (label: string | DocumentFragment, says: SaidAnswer) => {
    const button = h("button", { class: "ask-answer", type: "button", onclick: () => reply(says, button) }, h("span", {}, label));
    return button;
  };

  /** Everything that stays as it is for as long as the question stands. */
  const draw = (s: Said) => {
    who.textContent = t("said.asks", { name: saidBy(s) });
    who.title = s.from;
    place.textContent = s.place;
    place.hidden = !s.place;
    go.hidden = !s.parents.length;
    title.replaceChildren(revealed(s.title, "prose"));
    body.hidden = !s.body;
    body.replaceChildren(revealed(s.body, "prose"));
    body.scrollTop = 0;
    const isPlain = !s.options.length && !s.text;
    answers.replaceChildren(
      ...(isPlain
        ? [answer(t("said.yes"), { yes: true }), answer(t("said.no"), { yes: false })]
        : s.options.map((option, i) => answer(offered(option), { option: i }))),
    );
    answers.hidden = !isPlain && !s.options.length;
    answers.dataset.columns = isPlain ? "half" : columnsFor(s.options);
    answers.scrollTop = 0;
    form.hidden = !s.text;
    box.placeholder = t(s.options.length ? "said.writeOwn" : "said.write");
    // With nothing to pick, the keys begin in the box.
    box.toggleAttribute("data-keys-first", s.text && !s.options.length);
    box.value = drafts.get(s.id) ?? "";
    send.replaceChildren(icon(SEND, 14));
    for (const it of [send, form, answers]) it.classList.remove("answer", "answers");
    given = null;
    fit();
  };

  /** Which one of how many. */
  const tally = () => {
    const waiting = questions(State.said);
    next.hidden = waiting.length < 2;
    count.textContent = `${waiting.findIndex((s) => s.id === shown?.id) + 1}/${waiting.length}`;
    for (const id of drafts.keys()) if (!waiting.some((s) => s.id === id)) drafts.delete(id);
  };
  const tick = () => {
    const seconds = shown ? secondsLeft(shown, Date.now()) : null;
    left.hidden = seconds === null;
    if (seconds !== null) left.textContent = t("time.s", { n: seconds });
  };

  let isUp = false;
  return {
    el,
    height: () => Math.min(CARD_H, HEADER_H + el.offsetHeight + VIEW_GAP),
    sync() {
      if (leaving) return;
      const s = State.asked;
      const up = State.mode === "expanded" && State.view === "ask";
      if (up && s && (!isUp || s.id !== shown?.id)) {
        armedAt = performance.now() + ARM_MS;
        announcer.textContent = "";
        requestAnimationFrame(() => (announcer.textContent = `${t("said.asks", { name: saidBy(s) })}${colon()}${plainly(s.title)}`));
      }
      isUp = up;
      if (s && s.id !== shown?.id) {
        shown = s;
        sentAt = -Infinity;
        draw(s);
      }
      if (!s) shown = null;
      tally();
      tick();
      cue();
    },
    tick,
    leave(how) {
      if (!shown || document.documentElement.dataset.still) return 0;
      leaving = true;
      el.dataset.leaves = how;
      if (given && how === "allow") {
        given.classList.add("answer");
        given.parentElement?.classList.add("answers");
        if (given === send) send.replaceChildren(icon(TICK, 15));
        else given.firstElementChild?.append(icon(TICK, 12));
      }
      return FAREWELL_MS[how];
    },
    left() {
      leaving = false;
      delete el.dataset.leaves;
      // Whatever stands there next is drawn anew.
      shown = null;
    },
    key(key) {
      const button = /^[1-9]$/.test(key) ? buttons()[Number(key) - 1] : key.startsWith("Arrow") ? buttons()[0] : undefined;
      // Chosen by its number, given with Enter: a stray key answers nothing.
      button?.focus();
      return !!button;
    },
  };
}
