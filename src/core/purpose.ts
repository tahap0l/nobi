// What somebody uses Nobi for. One choice sets, once, what is seen of Nobi (the desktop mascot, the island's cards) and
// which pages the menu in Settings has at first; each of these can be set otherwise afterwards. It never touches who may
// do what: nothing that guards, nothing that reaches a service, another program or the network. A test holds it to that.

import type { Settings } from "./settings-model";

/** (settings.rs PURPOSES); "" until it is chosen: then everything is there, as it always was. */
export const PURPOSES = ["minimal", "personal", "developer"] as const;
export type Purpose = (typeof PURPOSES)[number];

type Seen = Pick<Settings, "buddy" | "islandHidden" | "editTicker" | "saysMorning" | "saysBack" | "saysRain">;

const SETS: Record<Purpose, Seen> = {
  // A small island that comes for a request or for what matters.
  minimal: { buddy: false, islandHidden: ["day", "focus", "media", "system", "weather"], editTicker: false, saysMorning: "off", saysBack: false, saysRain: false },
  // The mascot, the user's day, what plays.
  personal: { buddy: true, islandHidden: ["system"], editTicker: false, saysMorning: "ask", saysBack: true, saysRain: true },
  // The agents and the computer they work on.
  developer: { buddy: true, islandHidden: ["media", "weather"], editTicker: true, saysMorning: "off", saysBack: true, saysRain: false },
};

/** Settings (settings/nav.ts) that the menu leaves to "All pages" at first. */
const FOLDED: Record<Purpose, readonly string[]> = {
  minimal: ["maskot", "yapayzeka", "sesli", "kartlar", "kisayollar", "kurallar", "gecmis", "prompts"],
  personal: ["ajanlar", "guvenlik", "kurallar", "gecmis", "prompts"],
  developer: ["yapayzeka", "sesli"],
};

export const foldedPages = (purpose: Settings["purpose"]): readonly string[] => (purpose ? FOLDED[purpose] : []);

export function choosePurpose(s: Settings, purpose: Purpose): void {
  s.purpose = purpose;
  Object.assign(s, JSON.parse(JSON.stringify(SETS[purpose])));
}
