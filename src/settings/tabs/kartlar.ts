// Kartlar: the cards under the sessions, which of them are there, and what each of them needs to know.

import type { FoundPlace } from "../../core/bridge";
import { cityName, OWN_PLACE, WEATHER_CITIES } from "../../core/island-widgets";
import { ISLAND_PAGES, type Settings } from "../../core/settings-model";
import { t as islandText } from "../../i18n/island";
import { h } from "../../ui/dom";
import { api } from "../api";
import { calendarsCard, loadCalendars } from "../calendars";
import { t } from "../i18n";
import { icon } from "../icons";
import { rerender, type Tab } from "../nav";
import { settings, update } from "../store";
import { card, fmtMinutes, row, segmented, select, slider, toggle } from "../ui";

/** Looks for a place of the user's own: the word goes to Open-Meteo when they ask for it, not as they type. */
let looking: { for: string; found: FoundPlace[] | null; state: "asked" | "answered" } | null = null;
/** The field is open though a city of the list, or none, is chosen. */
let elsewhere = false;

function placeRow(s: Settings): HTMLElement | null {
  if (!elsewhere) return null;
  const field = h("input", {
    type: "text",
    class: "input",
    maxlength: 80,
    placeholder: t("ada.placeAsk"),
    "aria-label": t("ada.placeAsk"),
    "data-fk": "weatherPlace",
    value: looking?.for ?? s.islandWeatherPlace?.name ?? "",
  });
  const find = async () => {
    const name = field.value.trim();
    if (name.length < 2) return;
    const mine = (looking = { for: name, found: null, state: "asked" as const });
    rerender("kartlar");
    const found = await api.weatherFind(name);
    if (looking !== mine) return;
    looking = { for: name, found, state: "answered" };
    rerender("kartlar");
  };
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter") void find();
  });
  const choose = (p: FoundPlace) => {
    update((x) => {
      x.islandWeatherCity = OWN_PLACE;
      x.islandWeatherPlace = { name: p.name, latitude: p.latitude, longitude: p.longitude };
    });
    looking = null;
    elsewhere = false;
    rerender("kartlar");
  };
  const asked = looking?.state === "asked";
  const said = !looking || asked ? null : looking.found == null ? t("ada.placeNoAnswer") : looking.found.length ? null : t("ada.placeNone", { name: looking.for });
  return h(
    "div",
    { class: "row row-stack" },
    h("div", { class: "row-text" }, h("div", { class: "row-hint", text: t("ada.placeHint") })),
    h(
      "div",
      { class: "field-row" },
      field,
      h("button", { type: "button", class: "btn", disabled: asked, onclick: () => void find() }, t(asked ? "ada.placeLooking" : "ada.placeFind")),
    ),
    said ? h("div", { class: "row-hint", role: "status", text: said }) : null,
    looking?.found?.length
      ? h(
          "div",
          { class: "place-list", role: "group", "aria-label": t("ada.placeWhich") },
          ...looking.found.map((p) =>
            h(
              "button",
              { type: "button", class: "place", onclick: () => choose(p) },
              h("span", { class: "place-name", text: p.name }),
              h("span", { class: "place-in", text: [p.admin1, p.country].filter((part) => part && part !== p.name).join(", ") }),
            ),
          ),
        )
      : null,
  );
}

/** The island's cards: each there to be opened, or not. */
function pagesRow(s: Settings): HTMLElement {
  const label = t("ada.pages");
  return h(
    "div",
    { class: "row row-stack" },
    h("div", { class: "row-text" }, h("div", { class: "row-label", text: label }), h("div", { class: "row-hint", text: t("ada.pagesHint") })),
    h(
      "div",
      { class: "pick-row", role: "group", "aria-label": label },
      ...ISLAND_PAGES.map((page) => {
        const on = !s.islandHidden.includes(page);
        return h(
          "button",
          {
            type: "button",
            class: `pick${on ? " on" : ""}`,
            role: "switch",
            "aria-checked": String(on),
            "data-fk": `page:${page}`,
            onclick: () => {
              update((x) => (x.islandHidden = on ? [...x.islandHidden, page] : x.islandHidden.filter((p) => p !== page)));
              rerender("kartlar");
            },
          },
          h("span", { class: "pick-mark" }, icon("check", 13)),
          islandText(`w.tab.${page}`),
        );
      }),
    ),
  );
}

/** Among the cities: the one that isn't. */
const ELSEWHERE = "?";

function render(): HTMLElement {
  const s = settings();
  const weather = select<string>(
    [
      ["", t("genel.widgets.off")],
      ...(s.islandWeatherPlace ? [[OWN_PLACE, s.islandWeatherPlace.name] as [string, string]] : []),
      ...Object.keys(WEATHER_CITIES).map((id): [string, string] => [id, cityName(id)]),
      [ELSEWHERE, t("ada.placeOther")],
    ],
    elsewhere ? ELSEWHERE : s.islandWeatherCity,
    (v) => {
      elsewhere = v === ELSEWHERE;
      looking = null;
      if (!elsewhere) update((x) => (x.islandWeatherCity = v));
      rerender("kartlar");
    },
    { label: t("genel.widgets.weather"), fk: "islandWeatherCity", cls: "select-weather" },
  );

  return h(
    "div",
    { class: "tab-body" },
    card({ title: t("genel.widgets.title"), icon: "widgets" }, pagesRow(s)),
    calendarsCard(),
    card(
      { title: t("cards.media"), icon: "music" },
      row(
        t("genel.widgets.media"),
        t("genel.widgets.mediaHint"),
        toggle(s.islandMedia, (v) => update((x) => (x.islandMedia = v)), {
          label: t("genel.widgets.media"),
          fk: "islandMedia",
        }),
      ),
    ),
    card(
      { title: t("cards.weather"), icon: "sun" },
      row(t("genel.widgets.weather"), t("genel.widgets.weatherHint"), weather),
      placeRow(s),
      row(
        t("ada.units"),
        t("ada.unitsHint"),
        segmented(
          [
            ["auto", t("ada.units.auto")],
            ["metric", "°C"],
            ["imperial", "°F"],
          ] as const,
          s.weatherUnits,
          (v) => update((x) => (x.weatherUnits = v)),
          { fk: "weatherUnits", label: t("ada.units") },
        ),
      ),
    ),
    card(
      { title: t("cards.focus"), icon: "timer" },
      row(
        t("genel.widgets.focus"),
        t("genel.widgets.focusHint"),
        slider({
          value: s.focusMinutes,
          // The island's − / + go up to 180 and Rust keeps 5–180: the same range here.
          min: 5,
          max: 180,
          step: 5,
          format: (v) => fmtMinutes(v),
          onChange: (v) => update((x) => (x.focusMinutes = v)),
          fk: "focusMinutes",
          label: t("genel.widgets.focus"),
          ends: true,
        }),
      ),
      row(
        t("ada.focusHush"),
        t("ada.focusHushHint"),
        toggle(s.focusHush, (v) => update((x) => (x.focusHush = v)), { label: t("ada.focusHush"), fk: "focusHush" }),
      ),
    ),
  );
}

export const kartlarTab: Tab = {
  id: "kartlar",
  title: () => t("cards.title"),
  subtitle: () => t("cards.subtitle"),
  icon: "widgets",
  render,
  onShow: () => void loadCalendars(),
};
