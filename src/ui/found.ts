// The past sessions that were found (past.rs), best first: in the mascot's bubble and in Settings → History. Each says
// what was asked for there, and opens on a press: the place itself, which files were changed, and what takes it up again. A
// second press shows more of the place, a third folds it.
//
// What stands in them was written by agents, by pages they have read, by anybody: it comes as pieces of text and stays
// that, one element for each.

import "./found.css";
import { dayKey } from "../core/day-key";
import type { PastFound, PastPiece, PastWord } from "../core/past";
import { capital, dayName } from "../core/when-said";
import { p } from "../i18n/past";
import { appMark } from "./app-mark";
import { h, icon } from "./dom";

/** What the window does for it, each in its own way. */
export interface FoundHands {
  search(words: PastWord[], run: number): Promise<PastFound[]>;
  more(id: number): Promise<PastPiece[] | null>;
  /** Takes it up again in the terminal; rejects with a sentence to show. */
  open(id: number): Promise<unknown>;
  copy(text: string): Promise<boolean>;
  button(text: string, act: () => void | Promise<void>, main?: boolean): HTMLButtonElement;
  /** Lays what is shown of it beside the next question; null: nobody is there to be asked. */
  ask?: ((name: string, text: string) => void) | null;
  /** Something comes to the list, or the search is over: it is read from its beginning. */
  drawn?(what: () => void): void;
}

/** Whose sessions are read (`READERS` in past.rs): as they are called, and two letters for where there is no picture. */
export const PAST_AGENTS: Record<string, readonly [name: string, letters: string]> = {
  claude: ["Claude Code", "Cl"], codex: ["Codex", "Cx"], gemini: ["Gemini CLI", "Ge"], qwen: ["Qwen Code", "Qw"],
};

/** Which of them it is, by its mark. */
export function pastMark(agent: string): HTMLElement {
  const [name, letters] = PAST_AGENTS[agent] ?? [agent, agent.slice(0, 2)];
  return h("span", { class: "found-mark", role: "img", "aria-label": name, title: name }, ...appMark("agents", agent, letters, name));
}

/** Who waits for what there is so far, by the number of the search. */
const waiting = new Map<number, (found: PastFound[]) => void>();
/** What Rust tells while it looks ("past-found"). */
export interface PastNews {
  run: number;
  found: PastFound[];
}
export const foundNews = ({ run, found }: PastNews): void => waiting.get(run)?.(found);
let runs = 0;

const FILE = "M6 3h8l4 4v14H6zM14 3v4h4";

const pieces = (all: readonly PastPiece[]) => all.map(({ text, hit }) => (hit ? h("mark", { text }) : document.createTextNode(text)));
const textOf = (all: readonly PastPiece[]) => all.map(({ text }) => text).join("");

/** Looks for `words` and shows what there is as it comes. */
export function foundView(words: PastWord[], hands: FoundHands): { el: HTMLElement; done: Promise<void> } {
  const list = h("ul", { class: "found" });
  const looks = h("div", { class: "found-looks", role: "status", "aria-label": p("p.looks") }, h("i"), h("i"), h("i"));
  const el = h("div", { class: "found-all" }, list, looks);
  const rows = new Map<number, ReturnType<typeof row>>();
  /** As they stand there, and as they came last, the best first. */
  let there: number[] = [];
  let last: PastFound[] = [];
  /** Which one is open: the best one, until the user has a hand on the list. */
  let open: number | null = null;
  let theirs = false;
  /** The hand is on the list: nothing moves under it, and what comes stands below. */
  let hand = false;
  const draw = (what: () => void) => (hand || !hands.drawn ? what() : hands.drawn(what));

  function press(id: number | null): void {
    [theirs, open] = [true, id];
    for (const [other, { opens }] of rows) if (other !== id) opens(0);
  }

  function show(found: PastFound[]): void {
    last = found;
    for (const one of found) if (!rows.has(one.id)) rows.set(one.id, row(one, hands, press));
    const best = found.map(({ id }) => id);
    if (!theirs) open = best[0] ?? null;
    // What they have open stays as well, whatever else has been found.
    there = [...new Set(hand ? [...there, ...best] : [...best, ...there.filter((id) => theirs && id === open)])];
    for (const [id, { opens, step }] of rows) if (id !== open || !step()) opens(id === open ? 1 : 0);
    draw(() => put(there.map((id) => rows.get(id)!.el)));
  }

  /** Puts them in this order and moves no others: one that is taken out for a moment loses the keyboard. */
  function put(all: HTMLElement[]): void {
    all.forEach((one, i) => { if (list.children[i] !== one) list.insertBefore(one, list.children[i] ?? null); });
    for (const gone of [...list.children].slice(all.length)) gone.remove();
  }

  // A mouse that only lies where the list came is no hand on it.
  let was = "";
  list.addEventListener("pointermove", ({ screenX, screenY }) => {
    const now = `${screenX} ${screenY}`;
    if (was && was !== now) hand = theirs = true;
    was = now;
  });
  list.addEventListener("pointerleave", () => {
    was = "";
    if (!hand) return;
    hand = false;
    show(last);
  });

  const run = ++runs;
  waiting.set(run, show);
  const done = hands.search(words, run).then(
    (found) => { show(found); if (!found.length) el.append(h("p", { class: "found-none", text: p("p.none") })); },
    (err: unknown) => { el.append(h("p", { class: "found-none", text: sentence(err) })); },
  ).then(() => { waiting.delete(run); draw(() => looks.remove()); });
  return { el, done };
}

/** What Rust has to say, or that it didn't work. */
const sentence = (err: unknown) => (err instanceof Error ? err.message : String(err ?? "")).replace(/^Error:\s*/, "").trim() || p("p.failed");

type Step = 0 | 1 | 2;

/** `pressed`: the user opens this one, or closes it. */
function row(one: PastFound, hands: FoundHands, pressed: (id: number | null) => void) {
  const where = [one.project, capital(dayName(dayKey(new Date(one.at))))].filter(Boolean).join(" · ");
  const head = h("button", { type: "button", class: "found-head", "aria-expanded": "false", "data-fk": `found:${one.id}` },
    pastMark(one.agent),
    h("span", { class: "found-words" }, h("span", { class: "found-asked" }, ...pieces(one.asked)), h("span", { class: "found-where", text: where })));
  const place = h("p", { class: "found-place", hidden: !one.place.length }, ...pieces(one.place));
  const files = one.files.length
    ? h("p", { class: "found-files" }, icon(FILE, 13), h("span", { text: [...one.files, one.others ? `+${one.others}` : ""].filter(Boolean).join(", ") }))
    : null;
  /** Says for a moment on the button itself what came of it. */
  const says = (button: HTMLButtonElement, text: string) => {
    const was = button.textContent;
    button.textContent = text;
    window.setTimeout(() => (button.textContent = was), 1_800);
  };
  const open: HTMLButtonElement | null = one.opens ? hands.button(p("p.open"), () => hands.open(one.id).then(() => says(open!, p("p.opened")), (err) => says(open!, sentence(err))), true) : null;
  const copy: HTMLButtonElement | null = one.line ? hands.button(p("p.copy"), async () => says(copy!, p((await hands.copy(one.line)) ? "p.copied" : "p.failed"))) : null;
  if (copy) copy.title = one.line;
  let shown = one.place;
  const ask = hands.ask ? hands.button(p("p.ask"), () => hands.ask!(where, [textOf(one.asked), textOf(shown)].filter(Boolean).join("\n\n"))) : null;
  const rest = h("div", { class: "found-rest", hidden: true }, place, files, h("div", { class: "acts" }, open, copy, ask));
  const el = h("li", { class: "found-one" }, head, rest);

  let step: Step = 0;
  function opens(to: Step): void {
    if (to === step) return;
    step = to;
    rest.hidden = !to;
    el.classList.toggle("open", to > 0);
    head.setAttribute("aria-expanded", String(to > 0));
    if (to < 2) shows(one.place);
  }
  function shows(what: PastPiece[]): void {
    shown = what;
    place.hidden = !what.length;
    place.classList.toggle("whole", what !== one.place);
    place.replaceChildren(...pieces(what));
  }
  async function further(): Promise<void> {
    opens(2);
    const more = await hands.more(one.id);
    // The user may have gone on to another meanwhile.
    if (step === 2 && more?.length) shows(more);
  }
  head.addEventListener("click", () => {
    if (step === 1) void further();
    else opens(step ? 0 : 1);
    pressed(step ? one.id : null);
  });
  place.addEventListener("click", () => { if (step === 1 && !getSelection()?.toString()) void further(); });
  return { el, opens, step: () => step };
}
