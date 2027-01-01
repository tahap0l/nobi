// Today's one thing in the bubble (src/core/one.ts): a line with a circle to tick. It stands over the tiles for as long as
// it isn't done, under "bugünün işi: …" with a cross, and is the answer to "what was I going to do today?".

import { Agenda } from "../core/agenda";
import type { AgendaItem } from "../core/bridge";
import { makeOne, theOne, theOneDone } from "../core/one";
import type { OneSaid } from "../core/one-said";
import { capital } from "../core/when-said";
import { k } from "../i18n/talk";
import { h, icon } from "../ui/dom";
import { gestures } from "./chat";
import { dayView, say, trouble, wayBack } from "./does";
import { ICONS } from "./icons";

/** What was ticked while the bubble is open: it stays there as done, and is gone when it opens again. */
let ticked = "";
export const forgetOne = () => { ticked = ""; };

function row(note: AgendaItem, cross: HTMLElement | null = null): HTMLElement {
  const text = capital(note.text);
  const tick = h("button", { type: "button", role: "checkbox", class: "one-tick", title: text, "aria-label": text }, icon(ICONS.check, 12));
  const el = h("div", { class: "one" }, tick, h("span", { text: [note.time, text].filter(Boolean).join(" ") }), cross);
  let done = note.done;
  const looks = () => {
    el.classList.toggle("done", done);
    tick.setAttribute("aria-checked", String(done));
  };
  tick.addEventListener("click", () => {
    done = !done;
    ticked = done ? note.id : "";
    looks();
    if (done) gestures("cheer", text);
    void Agenda.tick(note, done).catch((err: unknown) => { done = !done; looks(); el.after(trouble(err)); });
  });
  looks();
  return el;
}

/** Over the tiles of the empty bubble. */
export function oneRow(): HTMLElement | null {
  const note = theOne() ?? (ticked ? Agenda.all().find((one) => one.id === ticked && one.done) : undefined);
  return note ? row(note) : null;
}

/** What a line says of it (one-said.ts). */
export async function one(said: OneSaid): Promise<HTMLElement> {
  if (said.is === "set") {
    const { note, back } = await makeOne(said.text, said.time);
    const cross = wayBack(h("button", { type: "button", title: k("k.undo"), "aria-label": k("k.undo") }, icon(ICONS.close, 13)));
    const el = h("div", { class: "turn-body" }, row(note, cross));
    cross.addEventListener("click", () => void back().then(() => el.replaceChildren(say(k("k.undone"), "answer dim")), (err: unknown) => el.append(trouble(err))));
    gestures("yes", note.text);
    return el;
  }
  const note = theOne();
  if (said.is === "done" && note) {
    await Agenda.tick(note);
    ticked = note.id;
    gestures("cheer", note.text);
  }
  const is = said.is === "done" && note ? { ...note, done: true } : note ?? theOneDone();
  // Nothing was said of one: then what the day has is what there was to do.
  return is ? h("div", { class: "turn-body" }, row(is)) : dayView(null);
}
