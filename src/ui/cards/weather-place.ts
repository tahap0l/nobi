// Which place: the first offer, one press, and looking for another by its name. A name goes to Open-Meteo
// when the user asks for it, never as they type.

import { Bridge, type FoundPlace } from "../../core/bridge";
import { cityName, OWN_PLACE, WEATHER_CITIES, type WeatherPlace } from "../../core/island-widgets";
import { State } from "../../core/state";
import { t } from "../../i18n/island";
import { h } from "../dom";

/** The city a time zone is called by, "Istanbul" of "Europe/Istanbul"; "" for one that names none. */
export function cityOf(zone: string): string {
  const parts = zone.split("/");
  return parts.length < 2 || parts[0] === "Etc" ? "" : parts[parts.length - 1].replace(/_/g, " ");
}

const placeOf = ({ name, latitude, longitude }: FoundPlace): WeatherPlace => ({ name, latitude, longitude });

function choose(place: WeatherPlace) {
  State.settings.islandWeatherCity = OWN_PLACE;
  State.settings.islandWeatherPlace = place;
  void Bridge.weatherKeep({ place });
  State.notify();
}

/**
 * The city of the computer's own time zone, which nobody has to be asked about: a button that chooses it, or
 * null where there is none. `failed`: it couldn't be looked up.
 */
export function firstOffer(cls: string, { chosen, failed }: { chosen?: () => void; failed: () => void }): HTMLButtonElement | null {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const name = cityOf(zone);
  if (!name) return null;
  const id = name.toLowerCase().replace(/ /g, "-");
  const known = Object.prototype.hasOwnProperty.call(WEATHER_CITIES, id);
  const button = h("button", { type: "button", class: cls, text: known ? cityName(id) : name, onclick: async () => {
    if (known) {
      State.settings.islandWeatherCity = id;
      void Bridge.weatherKeep({ city: id });
      State.notify();
      chosen?.();
      return;
    }
    button.disabled = true;
    const found = await Bridge.weatherFind(name);
    button.disabled = false;
    const there = found?.find((p) => p.timezone === zone) ?? found?.[0];
    if (!there) return failed();
    choose(placeOf(there));
    chosen?.();
  } });
  return button;
}

/** A field for a name, and the places that have it. `done`: one was chosen, or null: never mind. */
export function placeFinder(done: (place: WeatherPlace | null) => void) {
  const field = h("input", { type: "text", class: "wx-name", maxlength: 80, "data-typing": "", placeholder: t("w.wx.placeName"), "aria-label": t("w.wx.placeName"), autocomplete: "off", spellcheck: "false" });
  const find = h("button", { type: "button", class: "dash-btn", text: t("w.wx.find"), onclick: () => void look() });
  const found = h("div", { class: "wx-found", role: "group", "aria-live": "polite" });
  let asked = 0;
  async function look() {
    const name = field.value.trim();
    if (name.length < 2) return;
    const mine = ++asked;
    find.disabled = true;
    found.replaceChildren(h("span", { class: "wx-line", text: t("w.wx.loading") }));
    const all = await Bridge.weatherFind(name);
    if (mine !== asked) return;
    find.disabled = false;
    if (!all?.length) {
      found.replaceChildren(h("span", { class: "wx-line", text: all ? t("w.wx.notFound", { name }) : t("w.wx.failed") }));
      return;
    }
    found.replaceChildren(...all.map((p) => h("button", { type: "button", class: "wx-place", onclick: () => done(placeOf(p)) },
      h("strong", { text: p.name }), h("span", { text: [p.admin1, p.country].filter((part) => part && part !== p.name).join(", ") }))));
  }
  field.addEventListener("input", () => { asked++; find.disabled = false; });
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) void look();
    else if (e.key === "Escape" && !e.isComposing) done(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  return { el: h("div", {}, h("div", { class: "wx-row" }, field, find), found), focus: () => field.focus() };
}
