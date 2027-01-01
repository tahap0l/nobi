// What the parts of the finishing card share (finish.ts): whose page it is, how a step is pressed, and why one wasn't done.

import type { Anchor } from "../core/bridge";
import { named, type Sorry, type Stand } from "../core/finish";
import type { Session } from "../core/state";
import type { Came } from "../island/finish";
import { t } from "../i18n/island";
import { h, icon } from "./dom";

export const BRANCH = "M6 4v11M18 8a2 2 0 100-4 2 2 0 000 4zM6 20a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM18 8c0 5-5 4.5-10.5 7.5";
export const CHEVRON = "M9 6l6 6-6 6";
export const CLOSE = "M6 6l12 12M18 6L6 18";
export const OUT = "M8 16L17 7M9.5 7H17v7.5";

/** Names in a sentence; the rest is a number. */
const MOST_NAMED = 4;

export interface Desk {
  /** Something runs here for the user: no other step begins. */
  readonly busy: boolean;
  /** What was pressed can't be done from here; whoever can is a press away. */
  readonly held: boolean;
  /** Draws the card anew. */
  again(): void;
  /** What there is to say of the last press; null for nothing. */
  say(what: Sorry | string | null): void;
  /** Puts the open part away. */
  shut(): void;
  /**
   * Has done what `button` was pressed for. Null where nothing came of it, and then the card says why. `did`: what to say of
   * it to somebody who has left the page meanwhile.
   */
  press<T>(button: HTMLElement, did: string, does: (anchor: Anchor) => Promise<Came<T>>): Promise<T | null>;
  /** The user runs it: it goes on the clipboard, and the session's window comes up. */
  toTerminal(line: string | null): void;
  /** It stands in the box for the session's agent, for the user to send. */
  toAgent(text: string): void;
}

/** A part of the card that opens under its station. */
export interface Panel {
  el: HTMLElement;
  opens(s: Session, stand: Stand): void;
  shuts(s: Session): void;
  sync(s: Session, stand: Stand): void;
}

/** What each of Rust's words for a refusal says to the user (`WHY` in finish.rs). Some can't come from this page: it has no button for them. */
export const WHY = {
  since: "fin.w.since", nothing: "fin.w.since", none: "fin.w.since", pushfirst: "fin.w.since",
  git: "fin.w.git", gh: "fin.w.git", failed: "fin.w.git", message: "fin.w.git", title: "fin.w.git",
  uncommitted: "wt.asks", key: "fin.w.key", underway: "fin.w.underway", busy: "fin.w.busy", branch: "fin.w.branch", taken: "fin.w.taken",
  who: "fin.w.who", orders: "fin.w.orders", hook: "fin.w.hook", sign: "fin.w.sign", late: "fin.w.late", stopped: "fin.w.stopped",
  nogit: "fin.w.nogit", much: "fin.w.much", main: "fin.w.main", behind: "fin.w.behind", refused: "fin.w.refused", login: "fin.w.login",
  offline: "fin.w.offline", submodule: "fin.w.submodule", remote: "fin.w.remote", nogh: "fin.w.nogh", ghout: "fin.w.ghout",
  open: "fin.w.open", press: "res.w.press", someone: "fin.w.someone",
} as const;

/** Why a step wasn't done, in a line: the sentence, and what it is about. */
export function sentence(sorry: Sorry): string {
  // `.husky/pre-commit` is what the hook of that name runs.
  const { names, more } = named([...new Set([...sorry.changed, ...sorry.names].map((name) => name.slice(name.lastIndexOf("/") + 1)))], MOST_NAMED);
  const what = names.join(", ") + (more ? ` +${more}` : "");
  return [t(WHY[sorry.why as keyof typeof WHY] ?? WHY.git), what].filter(Boolean).join(sorry.why === "uncommitted" ? " " : " · ");
}

/** What a hook, git or gh has said that the user needs to see beside that. */
export const SAYS_MORE: ReadonlySet<string> = new Set(["hook", "sign", "git", "gh", "refused", "login", "offline", "who", "submodule"]);

/** What can't be done from here the user does in their terminal, or has the agent do. */
export const BY_OTHERS: ReadonlySet<string> = new Set(["orders", "remote", "hook", "sign", "login", "behind", "refused", "submodule", "who"]);

export const button = (text: string, kind = ""): HTMLButtonElement => h("button", { class: `btn btn-small${kind ? ` ${kind}` : ""}`, type: "button", text });

/** A box to tick with its word beside it. */
export function tick(text: string, on: boolean, turns: (on: boolean) => void): { el: HTMLLabelElement; box: HTMLInputElement } {
  const box = h("input", { class: "check", type: "checkbox", checked: on });
  box.addEventListener("change", () => turns(box.checked));
  return { el: h("label", { class: "fin-tick" }, box, h("span", { text })), box };
}

/** The branch the work goes on, or the name for a new one. */
export interface BranchLine {
  el: HTMLElement;
  input: HTMLInputElement;
  /** `main`: the work may stay on that one, and `stays`: it does. */
  sync(branch: string, propose: string, main: string, stays: boolean): void;
}

export function branchLine(writes: (name: string) => void, stay: (on: boolean) => void): BranchLine {
  const input = h("input", {
    class: "res-line fin-branch", type: "text", maxlength: 200, spellcheck: "false", autocomplete: "off", autocapitalize: "off",
    "data-typing": "", "aria-label": t("fin.newBranch"), title: t("fin.newBranch"),
  });
  const own = h("span", { class: "fin-at" });
  const stays = h("button", { class: "res-chip", type: "button" });
  let on = false;
  input.addEventListener("input", () => writes(input.value));
  stays.addEventListener("click", () => stay(!on));
  return {
    el: h("div", { class: "fin-on" }, icon(BRANCH, 13), own, input, stays),
    input,
    sync(branch, propose, main, is) {
      on = is;
      own.hidden = !!propose;
      own.textContent = branch;
      input.hidden = !propose;
      input.disabled = is;
      stays.hidden = !propose || !main;
      stays.textContent = main;
      stays.classList.toggle("is-on", is);
      stays.setAttribute("aria-pressed", String(is));
    },
  };
}

/** As tall as its text, up to `max`; then it scrolls. */
export function fit(box: HTMLTextAreaElement, max: number): void {
  box.style.height = "";
  if (box.scrollHeight) box.style.height = `${Math.min(max, box.scrollHeight)}px`;
}
