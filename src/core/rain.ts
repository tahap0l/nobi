// Whether it rains where the user lives: the mascot's umbrella goes by it.

import { fallsNow } from "./forecast";
import { Weather } from "./readings";
import { State } from "./state";

/** It is asked again after an hour; the card and the pill's line ask more often while they show it. */
const ASK_MS = 60 * 60_000;
const LOOK_MS = 10 * 60_000;

/** With its card put away the weather is nobody's business. */
const wanted = () => !!Weather.city && !State.settings.islandHidden.includes("weather");

export function rains(): boolean {
  const falls = fallsNow(wanted() ? Weather.now() : null);
  return falls === "rain" || falls === "storm";
}

/** Keeps an eye on it while there is a mascot in sight; `turns`: it may have begun, or be over. What it returns looks at once. */
export function watchRain(inSight: () => boolean, turns: () => void): () => void {
  let asked = 0;
  const look = () => {
    // Nothing is known of another place, or without a network: that doesn't wait for an hour.
    if (wanted() && inSight() && (!Weather.now() || Date.now() - asked >= ASK_MS)) {
      asked = Date.now();
      Weather.want();
    }
    turns();
  };
  window.setInterval(look, LOOK_MS);
  return look;
}
