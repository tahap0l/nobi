// What the mascot wears: two groups of small portraits side by side, each of the user's own mascot in that piece,
// under the gallery on the Mascot tab. One piece for its head and one for its body, each a radio group of its own.

import { OwlEngine } from "../baykus/owl";
import { safely } from "../baykus/safely";
import { still } from "../baykus/still";
import type { MascotTheme } from "../core/mascot-theme";
import { GARMENT_PREFS, HEAD_PREFS, alsoNow, wornNow, type Garment, type GarmentPref, type Outfit, type OutfitPref } from "../core/outfit";
import { h, icon as line, rovingKeys } from "../ui/dom";
import { t } from "./i18n";
import { settings, update } from "./store";

const PORTRAIT = 52;
/** How wide the whole mascot is in it, and where its lower edge would be, as `OwlEngine.draw` has it: it goes on
 *  below the portrait, but the bow some have at their neck has to be seen as well as the tallest hat. */
const BODY = 45;
const LOW = 78;
/** The same for what is worn on the body: all of it, down to its feet. */
const WHOLE = 40;
const FLOOR = 51;
/** A calendar page: what the season asks for. */
const SEASON = "M4 6.5h16v13H4zM4 10.5h16M8 4v4M16 4v4";

/** Portraits that have yet to be drawn. */
const due: (() => void)[] = [];
/**
 * One after another, each when the page has had a moment: what a portrait shows is cast as it is drawn, and all of
 * them in one go would hold the page up.
 */
function inTurn(draw: () => void): void {
  due.push(draw);
  if (due.length > 1) return;
  const next = () => {
    due[0]?.();
    due.shift();
    if (due.length) setTimeout(next, 0);
  };
  setTimeout(next, 0);
}

function portrait(theme: MascotTheme, outfit: Outfit | null, garment: Garment | null, whole: boolean): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = h("canvas", { width: Math.round(PORTRAIT * dpr), height: Math.round(PORTRAIT * dpr), "aria-hidden": "true" });
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const [wide, low] = whole ? [WHOLE, FLOOR] : [BODY, LOW];
  inTurn(() => {
    // Gone before its turn came: another mascot was chosen, or another page.
    if (!canvas.isConnected) return;
    const engine = new OwlEngine(7);
    engine.once = true;
    engine.setSkin(theme);
    engine.setOutfit(outfit);
    engine.setGarment(garment);
    // Let the springs settle before the one drawing.
    for (let i = 0; i < 90; i++) engine.update(1 / 60);
    still(engine, () => safely(canvas, () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, PORTRAIT, PORTRAIT);
      // Down to the chest: a head by itself wears nothing, and the feet are the same in every one. What is worn lower is shown on all of it.
      ctx.translate(PORTRAIT / 2 - wide / 2, 0);
      engine.draw(ctx, wide, low);
    }));
  });
  return canvas;
}

/** What a piece is called; of the season, what it comes to today. */
function nameOf(pref: OutfitPref | GarmentPref): string {
  if (pref !== "season") return t(`outfit.${pref}`);
  const now = wornNow(pref);
  return now ? t("outfit.seasonNow", { piece: t(`outfit.${now}`) }) : t("outfit.seasonNone");
}

/** Both of them in a line: what is on its head, and after it what is on its body, if anything is: the season may bring that along. */
function named(pref: OutfitPref, also: GarmentPref): string {
  const on = alsoNow(pref, also);
  return on ? `${nameOf(pref)} · ${t(`outfit.${on}`)}` : nameOf(pref);
}

export interface OutfitPickerOptions {
  /** The pointer is on a piece (the chosen one once it leaves), or it was chosen: what the mascot would have on then. */
  onPreview(outfit: Outfit | null, garment: Garment | null): void;
  onChoose(): void;
}

export function outfitPicker(theme: MascotTheme, opts: OutfitPickerOptions): HTMLElement {
  const title = h("h3", { class: "mascot-kind-name", id: "outfit-title", text: t("outfit.title") });
  const said = h("span", { class: "outfit-name", text: named(settings().mascotOutfit, settings().mascotGarment) });
  const show = (pref: OutfitPref, also: GarmentPref) => {
    said.textContent = named(pref, also);
    opts.onPreview(wornNow(pref), alsoNow(pref, also));
  };
  const shown = () => show(settings().mascotOutfit, settings().mascotGarment);

  /** One group: its pieces, which of them is on, what a piece would look like with the other group's, and what choosing one does. */
  function group<P extends string>(all: readonly P[], label: string, key: "outfit" | "garment", chosen: () => P, picture: (pref: P) => HTMLCanvasElement, tries: (pref: P) => void, takes: (pref: P) => boolean): HTMLElement {
    const row = h("div", { class: `mascot-row outfit-row outfit-${key}`, role: "radiogroup", "aria-label": `${t("outfit.title")}: ${label}` });
    const choices: HTMLButtonElement[] = [];
    const choose = (pref: P) => {
      const changed = takes(pref);
      for (const c of choices) {
        const on = c.dataset[key] === pref;
        c.setAttribute("aria-checked", String(on));
        c.classList.toggle("on", on);
        c.tabIndex = on ? 0 : -1;
      }
      shown();
      if (changed) opts.onChoose();
    };
    for (const pref of all) {
      const on = pref === chosen();
      const name = nameOf(pref as OutfitPref | GarmentPref);
      const b = h(
        "button",
        {
          type: "button",
          class: `mascot-choice${on ? " on" : ""}`,
          role: "radio",
          "aria-checked": String(on),
          "aria-label": name,
          title: name,
          tabindex: on ? "0" : "-1",
          [`data-${key}`]: pref,
          "data-fk": `${key}-${pref}`,
        },
        picture(pref),
        pref === "season" ? h("span", { class: "outfit-season", "aria-hidden": "true" }, line(SEASON, 13)) : null,
      );
      b.addEventListener("click", () => choose(pref));
      // Pointing at a piece has the big one try it on.
      b.addEventListener("pointerenter", () => tries(pref));
      b.addEventListener("pointerleave", shown);
      b.addEventListener("focus", () => tries(pref));
      choices.push(b);
      row.append(b);
    }
    rovingKeys(row, ".mascot-choice", (b) => choose(b.dataset[key] as P));
    return row;
  }

  const heads = group<OutfitPref>(
    HEAD_PREFS, t("outfit.onHead"), "outfit", () => settings().mascotOutfit,
    (pref) => portrait(theme, wornNow(pref), null, false),
    (pref) => show(pref, settings().mascotGarment),
    (pref) => {
      const changed = settings().mascotOutfit !== pref;
      // The hat it knitted today comes off for what is chosen by hand, though that was chosen before.
      if (changed || settings().knitted.day)
        update((x) => {
          x.mascotOutfit = pref;
          x.knitted.day = 0;
        });
      return changed;
    },
  );
  const bodies = group<GarmentPref>(
    GARMENT_PREFS, t("outfit.onBody"), "garment", () => settings().mascotGarment,
    (pref) => portrait(theme, null, pref === "none" ? null : pref, true),
    (pref) => show(settings().mascotOutfit, pref),
    (pref) => {
      const changed = settings().mascotGarment !== pref;
      if (changed) update((x) => void (x.mascotGarment = pref));
      return changed;
    },
  );
  return h("div", { class: "mascot-kind outfit-kind" }, h("div", { class: "outfit-head" }, title, said), h("div", { class: "outfit-strips" }, heads, bodies));
}
