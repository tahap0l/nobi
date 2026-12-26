// The shelf's card (core/shelf.ts): what was dropped on the island, as small sheets. One is dragged out again, or all
// of them at once; a press on one asks the mascot what it is; the small cross puts it away.

import { nameAndKind } from "../../core/given";
import { Shelf, type Tile } from "../../core/shelf";
import { colon, getLang } from "../../i18n/core";
import { t } from "../../i18n/island";
import { h, icon } from "../dom";
import { plainly, reveal } from "../island-reveal";
import { LINE_ICONS, step, type Card } from "./shared";

/** Line pictures of 24 × 24, as in the bubble. */
const FOLDER = "M3.5 6h6l2 2.5h9V19h-17z";
const SHEET = "M6.5 3.5h7.5l4 4V20.5H6.5zM13.5 3.5V8H18";
const PILE = "M8 7h11v13H8zM5 16.5V4h10.5";
/** So far the mouse goes before a press becomes a drag. */
const AWAY = 5;

/** A press on `el` that goes somewhere takes `ids` along; one that doesn't is a click as ever. */
function handsOut(el: HTMLElement, ids: () => string[]) {
  let from: [x: number, y: number] | null = null;
  let went = false;
  el.addEventListener("pointerdown", (e) => {
    went = false;
    from = e.button === 0 ? [e.clientX, e.clientY] : null;
    if (from) el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!from || !(e.buttons & 1) || Math.hypot(e.clientX - from[0], e.clientY - from[1]) < AWAY) return;
    from = null;
    went = true;
    void Shelf.carry(ids());
  });
  for (const over of ["pointerup", "pointercancel"]) el.addEventListener(over, () => { from = null; });
  el.addEventListener("click", (e) => { if (went) e.stopImmediatePropagation(); }, true);
}

export function buildShelf(): Card {
  const list = h("div", { class: "shelf-list", role: "list" });
  const el = h("section", { class: "shelf" }, list);
  let shown = "";
  /** The button of each thing, in their order. */
  let things: { id: string; button: HTMLButtonElement }[] = [];

  const isHere = (tile: Tile) => !Shelf.isGone(tile.id);
  const everybody = () => Shelf.tiles().filter(isHere).map((tile) => tile.id);

  function one(tile: Tile): HTMLElement {
    // A program is a folder, too, on macOS.
    const [name, kind] = tile.folder && !/\.app$/.test(tile.name) ? [tile.name, ""] : nameAndKind(tile.name);
    const said = h("span", { class: "shelf-name" });
    reveal(said, name);
    const sheet = h("span", { class: "shelf-sheet" }, kind || icon(tile.folder ? FOLDER : SHEET, 19));
    const where = [plainly(tile.name), plainly(tile.inside)].filter(Boolean).join(" · ");
    const here = isHere(tile);
    // The mascot reads files, no folders.
    const asks = here && !tile.folder;
    const what = asks ? t("shelf.ask") : here ? "" : t("shelf.gone");
    const button = h("button", {
      type: "button", class: "shelf-thing", "aria-disabled": asks ? undefined : "true",
      title: [what, where].filter(Boolean).join("\n"), "aria-label": [what, plainly(tile.name)].filter(Boolean).join(" "),
      onclick: () => { if (asks) Shelf.ask(tile.id); },
      onkeydown: ((e: KeyboardEvent) => { if (e.key === "Delete" || e.key === "Backspace") Shelf.putAway([tile.id]); }) as EventListener,
    }, sheet, said);
    if (here) handsOut(button, () => [tile.id]);
    things.push({ id: tile.id, button });
    return h("div", { class: `shelf-tile${here ? "" : " gone"}`, role: "listitem" }, button,
      asks ? h("span", { class: "shelf-ask", "aria-hidden": "true", text: "?" }) : null,
      cross(t("shelf.away") + colon() + plainly(tile.name), () => [tile.id]));
  }

  const cross = (label: string, ids: () => string[]) => {
    const button = step(LINE_ICONS.close, label, () => Shelf.putAway(ids()), 9);
    button.classList.add("shelf-away");
    return button;
  };

  /** All of them in one go. */
  function pile(n: number): HTMLElement {
    const thing = h("div", { class: "shelf-thing", title: t("shelf.all") },
      h("span", { class: "shelf-sheet" }, icon(PILE, 19)), h("span", { class: "shelf-name", text: `${t("shelf.all")} · ${n}` }));
    handsOut(thing, everybody);
    return h("div", { class: "shelf-tile shelf-pile" }, thing, cross(t("shelf.clear"), () => Shelf.tiles().map((tile) => tile.id)));
  }

  // A mouse has only a wheel that goes up and down.
  list.addEventListener("wheel", (e) => {
    if (e.deltaX || list.scrollWidth <= list.clientWidth) return;
    e.preventDefault();
    list.scrollLeft += e.deltaY;
  }, { passive: false });

  return {
    el,
    want: () => Shelf.look(),
    draw(open) {
      if (!open) return;
      const all = Shelf.tiles();
      const key = JSON.stringify([getLang(), all, all.map(isHere)]);
      if (key !== shown) {
        shown = key;
        // One was put away from the keyboard: it goes on with the next.
        const at = things.findIndex(({ button }) => button === document.activeElement);
        things = [];
        list.replaceChildren(...all.map(one));
        el.replaceChildren(list, ...(all.length > 1 ? [pile(all.length)] : []));
        if (at >= 0) things[Math.min(at, all.length - 1)]?.button.focus();
      }
      el.classList.toggle("near", Shelf.near);
      for (const { id, button } of things) button.classList.toggle("goes", Shelf.carried.includes(id));
    },
  };
}
