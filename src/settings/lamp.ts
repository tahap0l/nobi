// The settings window's face: the mascot stands on the page's first card with its lantern, and its light falls on the
// page's name, as it falls on what matters on the island. Turning to another page it turns the light with it, and does
// for a moment what the page is about; then it looks at whoever is there. Where a page has the mascot itself, this one
// is away.

import { mountMascot, type EmbeddedMascot } from "../baykus/embed";
import { cone } from "../baykus/lantern";
import type { Activity, OwlMood } from "../baykus/owl";
import { prefersReducedMotion } from "../core/motion";
import { wornNow } from "../core/outfit";
import { D, EASE_OUT } from "../core/tempo";
import { h } from "../ui/dom";
import type { TabId } from "./nav";
import { settings } from "./store";

/** What it does on a page, in the mascot's own ways. A page without a word here has it look on. */
const DOES: Partial<Record<TabId, Activity | OwlMood>> = {
  yapayzeka: "thinking",
  sesli: "listening",
  kisayollar: "write",
  ajanlar: "agents",
  guvenlik: "search",
  kurallar: "write",
  gecmis: "read",
  prompts: "thinking",
  hakkinda: "finished",
};
/** So long it does that. Then it rests: nothing on a page that is being read should keep moving. */
const DOES_MS = 4_200;
/** From straight up to the page's name, which is to the left of it and a little above its lantern. */
const AIM = 266;

const isActivity = (what: Activity | OwlMood): what is Activity => ["read", "write", "run", "search", "web", "agents"].includes(what);

export interface Lamp {
  el: HTMLElement;
  /** The page that is open, and whether Nobi keeps quiet: then it sleeps, whatever the page. */
  shows(page: TabId, quiet: boolean): void;
  /** Its settings, or the tone, may be others now. */
  dress(): void;
}

export function buildLamp(): Lamp {
  const beam = h("canvas", { class: "head-beam" });
  const place = h("div", { class: "head-mascot" });
  const el = h("div", { class: "head-lamp", "aria-hidden": "true" }, beam, place);
  let mascot: EmbeddedMascot | null = null;
  let page: TabId | null = null;
  let sleeps = false;
  let lit = "";
  let timer: number | undefined;
  place.addEventListener("click", () => mascot?.poke());

  const rests = () => {
    mascot?.setActivity(null);
    mascot?.setMood(sleeps ? "sleeping" : "idle");
  };

  const light = () => {
    const style = getComputedStyle(document.documentElement);
    const [rgb, day] = [style.getPropertyValue("--accent-rgb").trim(), document.documentElement.dataset.tone === "day"];
    if (`${rgb}|${day}` === lit) return;
    lit = `${rgb}|${day}`;
    cone(beam, rgb, day);
  };

  const dress = () => {
    if (el.hidden) return;
    try {
      mascot ??= mountMascot(place, settings().mascotTheme);
    } catch {
      return; // No canvas (a very old webview): the page does without it.
    }
    mascot.setTheme(settings().mascotTheme);
    mascot.setOutfit(wornNow(settings().mascotOutfit));
    light();
  };

  return {
    el,
    dress,
    shows(next, quiet) {
      const [turns, woken] = [next !== page, sleeps && !quiet];
      const before = page;
      [page, sleeps] = [next, quiet];
      // On these two the same mascot is on the page already.
      el.hidden = next === "genel" || next === "maskot";
      el.parentElement?.classList.toggle("lamp-away", el.hidden);
      dress();
      if (el.hidden || !mascot) return;
      if (!turns) {
        if (quiet || woken) rests();
        return;
      }
      window.clearTimeout(timer);
      rests();
      const does = DOES[next];
      if (does && !quiet && !prefersReducedMotion()) {
        if (isActivity(does)) {
          mascot.setMood("working");
          mascot.setActivity(does);
        } else mascot.setMood(does);
        timer = window.setTimeout(rests, DOES_MS);
      }
      const at = `rotate(${AIM}deg)`;
      beam.style.transform = at;
      if (before && !prefersReducedMotion()) {
        beam.animate?.([{ transform: `rotate(${AIM + 24}deg)`, opacity: 0 }, { transform: at }], { duration: D.light, easing: EASE_OUT });
      }
    },
  };
}
