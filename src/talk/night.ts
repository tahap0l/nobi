// "Good night" in the bubble (src/core/night.ts): up to three lines under its own, each with one press. What was
// pressed is marked, and pressed again it is taken back.

import { isPastMidnight } from "../core/bedtime";
import { Bridge } from "../core/bridge";
import { Computer } from "../core/controls";
import { nightOf, remindOf, takeAlong, type First, type Night } from "../core/night";
import { State } from "../core/state";
import { capital, dayName } from "../core/when-said";
import { k } from "../i18n/talk";
import { CONTROL_ICONS } from "../ui/cards/controls";
import { h, icon } from "../ui/dom";
import { workNow } from "./chat";
import { ICONS } from "./icons";

/** Does it, and gives the way back; null: there is none; false: it couldn't. */
type Press = () => Promise<(() => Promise<unknown>) | null | false>;

function press(path: string, text: string, does: Press, title = text): HTMLButtonElement {
  const el = h("button", { type: "button", class: "night-do", title, "aria-label": title, "aria-pressed": "false" }, icon(path, 15), h("span", { text }));
  let back: (() => Promise<unknown>) | null = null;
  const looks = (done: boolean) => {
    el.setAttribute("aria-pressed", String(done));
    el.replaceChild(icon(done ? ICONS.check : path, 15), el.firstElementChild!);
  };
  el.addEventListener("click", () => {
    el.disabled = true;
    const was = el.getAttribute("aria-pressed") === "true";
    const go = was ? back!().then(() => looks(false)) : does().then((way) => {
      if (way === false) return el.replaceWith(h("span", { class: "night-no", text: k("k.act.failed") }));
      back = way;
      looks(true);
    });
    void go.catch(() => undefined).finally(() => { el.disabled = el.getAttribute("aria-pressed") === "true" && !back; });
  });
  return el;
}

const line = (label: string, text: string, does: HTMLElement | null) =>
  h("div", { class: "night-line" }, h("div", {}, h("span", { class: "note", text: label }), h("span", { class: "night-what", text })), does);

const some = ([one, ...more]: readonly string[]) => one + (more.length ? ` +${more.length}` : "");

function first(it: First, day: string): HTMLElement {
  return line(capital(dayName(day)), [it.time, it.text].filter(Boolean).join(" "), it.remind ? press(ICONS.bell, it.remind, () => remindOf(it, day), k("k.night.remind", { time: it.remind })) : null);
}

/** Awake until they are done; where that can't be, or is so already, there is nothing to press. */
async function works(names: readonly string[]): Promise<HTMLElement> {
  const now = await Computer.read();
  const can = now ? now.cup && !now.awake : false;
  return line(k("k.night.works"), some(names), can ? press(CONTROL_ICONS.cup, k("k.night.awake"), async () => {
    if (!(await Computer.act({ do: "awake", wish: "done" }))) return false;
    // "Off" would end a choice of theirs as well, where there is one.
    return State.settings.awakeAgents ? null : () => Computer.act({ do: "awake", wish: "off" });
  }, k("k.night.awakeUntil")) : null);
}

/** What the day leaves; null where that is nothing. */
export async function nightList(at = new Date()): Promise<HTMLElement | null> {
  const night: Night | null = nightOf(at, workNow());
  if (!night) return null;
  const { left, next, waits } = night;
  return h("div", { class: "night" },
    left.length ? line(k("k.night.left"), some(left.map((note) => capital(note.text))), press(ICONS.day, k(isPastMidnight(at) ? "k.night.today" : "k.night.tomorrow"), () => takeAlong(left, at))) : null,
    night.works.length ? await works(night.works) : null,
    waits ? line(k("k.night.waits"), waits, press(ICONS.go, k("k.show"), async () => { void Bridge.buddyOpenIsland(); return null; })) : null,
    night.first ? first(night.first, next) : null);
}
