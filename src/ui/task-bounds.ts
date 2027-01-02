// The bounds of the next task, in the launcher: folded away, and gone again once it was started (core/bounds.ts).

import { boundsCount, isBound, namesIn, nextMinutes, NO_BOUNDS, type Bounds } from "../core/bounds";
import { t } from "../i18n/island";
import { h, icon } from "./dom";

const FENCE_ICON = "M4 20V8l3-3 3 3v12M14 20V8l3-3 3 3v12M4 11.5h16M4 16h16";
const CHECK_ICON = "M5 12.5l4.5 4.5L19 7";
const PLUS_ICON = "M12 5v14M5 12h14";

export interface TaskBounds {
  el: HTMLElement;
  /** There is somebody to start, in a folder. `held`: each of them can be stopped before a call; else it can only be told of. */
  show(on: boolean, held?: boolean): void;
  now(): Bounds;
  /** Where it is to work and what not to touch, for the message: whoever knows it doesn't have to be stopped. */
  words(): string;
  /** The task has begun: the next one has none. */
  sent(): void;
  /** One that is planned is being changed: these are its. */
  set(to: Bounds | undefined): void;
}

export const spanOf = (minutes: number): string => (minutes % 60 ? t("time.min", { n: minutes }) : t("time.h", { n: minutes / 60 }));

/** `changed`: it is taller or smaller. `back`: the cursor goes back to the message. */
export function buildTaskBounds(changed: () => void, back: () => void): TaskBounds {
  let bounds: Bounds = { ...NO_BOUNDS };
  let on = false;
  let held = true;
  let open = false;
  const fold = h("button", { class: "asst-chip", type: "button", "aria-expanded": "false" }, h("span"));
  const chips = h("div", { class: "asst-choices" }, fold);
  const line = (key: "only" | "keep") => {
    const input = h("input", { class: "bounds-line", type: "text", spellcheck: "false", autocomplete: "off", placeholder: t(`bd.${key}Place`), "aria-label": t(`bd.${key}`) });
    input.addEventListener("input", () => {
      bounds = { ...bounds, [key]: namesIn(input.value) };
      paint();
    });
    // Enter is for this line, and starts nothing.
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") return;
      e.stopPropagation();
      if (e.key === "Enter") back();
    });
    return input;
  };
  const only = line("only");
  const keep = line("keep");
  const asks = h("div", { class: "asst-choices bounds-asks" });
  const sheet = h("div", { class: "bounds-sheet", hidden: true },
    h("label", {}, h("span", { text: t("bd.only") }), only),
    h("label", {}, h("span", { text: t("bd.keep") }), keep),
    asks);
  const el = h("div", { class: "notes", hidden: true }, h("div", { class: "asst-row" }, icon(FENCE_ICON, 14), chips), sheet);

  const toggle = (text: string, is: boolean, press: () => void) => {
    const chip = h("button", { type: "button", class: `asst-chip asst-with${is ? " on" : ""}`, "aria-pressed": String(is) }, icon(is ? CHECK_ICON : PLUS_ICON, 11), h("span", { text }));
    chip.addEventListener("click", () => {
      press();
      paint();
    });
    return chip;
  };
  const paint = () => {
    el.hidden = !on;
    const n = boundsCount(bounds);
    fold.replaceChildren(h("span", { text: n && !open ? `${t("bd.title")} · ${n}` : t("bd.title") }));
    fold.setAttribute("aria-expanded", String(open));
    fold.classList.toggle("on", open || n > 0);
    sheet.hidden = !open;
    const at = [...asks.children].indexOf(document.activeElement as HTMLElement);
    asks.replaceChildren(
      toggle(t(held ? "bd.network" : "bd.networkTold"), bounds.network, () => (bounds = { ...bounds, network: !bounds.network })),
      toggle(t(held ? "bd.commands" : "bd.commandsTold"), bounds.commands, () => (bounds = { ...bounds, commands: !bounds.commands })),
      toggle(bounds.minutes ? t("bd.time", { time: spanOf(bounds.minutes) }) : t("bd.noTime"), bounds.minutes > 0, () => (bounds = { ...bounds, minutes: nextMinutes(bounds.minutes) })),
    );
    if (at >= 0) (asks.children[at] as HTMLElement).focus();
    changed();
  };
  fold.addEventListener("click", () => {
    open = !open;
    paint();
    if (open) only.focus();
    else back();
  });

  return {
    el,
    show(is, can = true) {
      if (is === on && can === held && el.hidden === !is && asks.childElementCount) return;
      [on, held] = [is, can];
      paint();
    },
    now: () => (on && isBound(bounds) ? bounds : NO_BOUNDS),
    words() {
      if (!on) return "";
      const said = [bounds.only.length ? t("bd.sayOnly", { names: bounds.only.join(", ") }) : "", bounds.keep.length ? t("bd.sayKeep", { names: bounds.keep.join(", ") }) : ""];
      return said.filter(Boolean).join("\n");
    },
    sent() {
      [bounds, open] = [{ ...NO_BOUNDS }, false];
      only.value = keep.value = "";
      paint();
    },
    set(to) {
      [bounds, open] = [{ ...NO_BOUNDS, ...to }, false];
      [only.value, keep.value] = [bounds.only.join(", "), bounds.keep.join(", ")];
      paint();
    },
  };
}
