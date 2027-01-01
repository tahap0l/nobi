// What the mascot wears: a radio group of small portraits, each of the user's own
// mascot in that piece, under the gallery on the Mascot tab.

import { OwlEngine } from "../baykus/owl";
import { safely } from "../baykus/safely";
import { still } from "../baykus/still";
import type { MascotTheme } from "../core/mascot-theme";
import { OUTFIT_PREFS, wornNow, type Outfit, type OutfitPref } from "../core/outfit";
import { h, icon as line, rovingKeys } from "../ui/dom";
import { t } from "./i18n";
import { settings, update } from "./store";

const PORTRAIT = 52;
/** How wide the whole mascot is in it, and where its lower edge would be, as `OwlEngine.draw` has it: it goes on
 *  below the portrait, but the bow some have at their neck has to be seen as well as the tallest hat. */
const BODY = 52;
const LOW = 75;
/** A calendar page: what the season asks for. */
const SEASON = "M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4";

function portrait(theme: MascotTheme, outfit: Outfit | null): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = h("canvas", { width: Math.round(PORTRAIT * dpr), height: Math.round(PORTRAIT * dpr), "aria-hidden": "true" });
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const engine = new OwlEngine(7);
  engine.setSkin(theme);
  engine.setOutfit(outfit);
  // Let the springs settle before the one drawing.
  for (let i = 0; i < 90; i++) engine.update(1 / 60);
  still(engine, () => safely(canvas, () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, PORTRAIT, PORTRAIT);
    // Down to the chest: a head by itself wears nothing, and the feet are the same in every one.
    ctx.translate(PORTRAIT / 2 - BODY / 2, 0);
    engine.draw(ctx, BODY, LOW);
  }));
  return canvas;
}

/** What a piece is called; of the season, what it comes to today. */
function nameOf(pref: OutfitPref): string {
  if (pref !== "season") return t(`outfit.${pref}`);
  const now = wornNow(pref);
  return now ? t("outfit.seasonNow", { piece: t(`outfit.${now}`) }) : t("outfit.seasonNone");
}

export interface OutfitPickerOptions {
  /** The pointer is on a piece (the chosen one once it leaves), or it was chosen. */
  onPreview(outfit: Outfit | null): void;
  onChoose(): void;
}

export function outfitPicker(theme: MascotTheme, opts: OutfitPickerOptions): HTMLElement {
  const title = h("h3", { class: "mascot-kind-name", id: "outfit-title", text: t("outfit.title") });
  const said = h("span", { class: "outfit-name", text: nameOf(settings().mascotOutfit) });
  const picker = h("div", { class: "mascot-row", role: "radiogroup", "aria-labelledby": "outfit-title" });
  const choices: HTMLButtonElement[] = [];
  const show = (pref: OutfitPref) => {
    said.textContent = nameOf(pref);
    opts.onPreview(wornNow(pref));
  };
  const choose = (pref: OutfitPref) => {
    const changed = settings().mascotOutfit !== pref;
    // The hat it knitted today comes off for what is chosen by hand, though that was chosen before.
    if (changed || settings().knitted.day)
      update((x) => {
        x.mascotOutfit = pref;
        x.knitted.day = 0;
      });
    for (const c of choices) {
      const on = c.dataset.outfit === pref;
      c.setAttribute("aria-checked", String(on));
      c.classList.toggle("on", on);
      c.tabIndex = on ? 0 : -1;
    }
    show(pref);
    if (changed) opts.onChoose();
  };
  for (const pref of OUTFIT_PREFS) {
    const on = pref === settings().mascotOutfit;
    const b = h(
      "button",
      {
        type: "button",
        class: `mascot-choice${on ? " on" : ""}`,
        role: "radio",
        "aria-checked": String(on),
        "aria-label": nameOf(pref),
        title: nameOf(pref),
        tabindex: on ? "0" : "-1",
        "data-outfit": pref,
        "data-fk": `outfit-${pref}`,
      },
      portrait(theme, wornNow(pref)),
      pref === "season" ? h("span", { class: "outfit-season", "aria-hidden": "true" }, line(SEASON, 13)) : null,
    );
    b.addEventListener("click", () => choose(pref));
    // Pointing at a piece has the big one try it on.
    b.addEventListener("pointerenter", () => show(pref));
    b.addEventListener("pointerleave", () => show(settings().mascotOutfit));
    b.addEventListener("focus", () => show(pref));
    choices.push(b);
    picker.append(b);
  }
  rovingKeys(picker, ".mascot-choice", (b) => choose(b.dataset.outfit as OutfitPref));
  return h("div", { class: "mascot-kind outfit-kind" }, h("div", { class: "outfit-head" }, title, said), picker);
}
